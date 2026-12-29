import { basename } from "node:path";
import { z } from "zod";
import { detectorDeFala } from "./energia.js";
import { pedirJson } from "./motor.js";
import type { BlocoPlano, Corte } from "./schemas.js";
import type { Roteiro } from "./roteiro.js";
import type { Energia, Palavra, Transcricao } from "./transcricao.js";

/* ───────────── Contrato com o Claude: só índices, nunca texto livre ───────────── */

const Idx = z.number().int().min(0);

export const AlinhamentoLLMSchema = z.object({
  blocos: z.array(
    z.object({
      nome: z.string().describe("Nome do bloco, exatamente como no roteiro"),
      gravado: z.boolean().describe("false se o bloco não aparece na gravação"),
      trechos: z
        .array(
          z.object({
            arquivo: Idx.describe("Índice do arquivo (take)"),
            palavraInicio: Idx.describe("Primeira palavra do trecho, inclusive"),
            palavraFim: Idx.describe("Última palavra do trecho, inclusive"),
          }),
        )
        .describe("Faixas contínuas que compõem o bloco, na ordem em que devem ser montadas. Vazio se gravado=false"),
      descartar: z
        .array(z.object({ arquivo: Idx, de: Idx, ate: Idx, motivo: z.string() }))
        .describe("Faixas de palavras (inclusive) dentro dos trechos a remover: tropeços, falas repetidas, recomeços"),
      tela: z
        .array(
          z.object({
            item: Idx.describe("Posição (começando em 0) na lista de Tela do bloco"),
            arquivo: Idx,
            palavra: Idx.describe("Índice da palavra em que o texto deve entrar"),
          }),
        )
        .describe("Em que palavra cada texto da tela entra"),
      motivoTake: z.string().describe("Por que estes takes/trechos (e, havendo vários, por que foram os melhores)"),
    }),
  ),
});
export type AlinhamentoLLM = z.infer<typeof AlinhamentoLLMSchema>;

/* ───────────── Prompt ───────────── */

export function montarPrompt(roteiro: Roteiro, transcricoes: Transcricao[]): string {
  const blocos = roteiro.blocos
    .filter((b) => !b.incompleto)
    .map((b) => {
      const falas = b.falas.map((f, i) => `    fala ${i + 1}: ${f}`).join("\n");
      const tela = b.tela.map((t, i) => `    tela[${i}]: ${t}`).join("\n");
      return `- ${b.nome} (alvo ${b.inicio}–${b.fim}s)\n${falas}${tela ? "\n" + tela : ""}`;
    })
    .join("\n");

  const arquivos = transcricoes
    .map((t, i) => {
      const texto = t.palavras.map((p, j) => `[${j}]${p.palavra}`).join(" ");
      return `### Arquivo ${i} — ${basename(t.arquivo)} (${t.duracao.toFixed(1)}s, ${t.palavras.length} palavras)\n${texto}`;
    })
    .join("\n\n");

  return `Você alinha a transcrição de gravações de um vídeo curto ao roteiro. Responda só com o JSON do schema.

## Roteiro (blocos já gravados no formato fala/tela)
${blocos}

## Transcrição (cada palavra tem um índice entre colchetes; a transcrição automática pode ter erros de reconhecimento)
${arquivos}

## Tarefa
Para CADA bloco do roteiro acima, na mesma ordem, diga onde ele está na gravação.

Regras:
1. Um bloco é montado com um ou mais "trechos" (arquivo + palavraInicio..palavraFim, inclusive), na ordem de fala do roteiro. Um mesmo bloco pode estar dividido em arquivos diferentes (ex.: a frase de abertura gravada à parte): inclua todos os trechos necessários, sem deixar parte do bloco de fora.
2. Se o bloco foi gravado mais de uma vez, escolha o melhor take: o mais completo e fluido, sem tropeços, e explique em motivoTake. Se só há um, diga isso.
3. Dentro da faixa, use "descartar" para tropeços, falas erradas, repetições e recomeços que ficaram no meio. Não descarte pausas nem hesitações curtas ("éé", "hum"): isso é tratado depois, automaticamente.
4. A fala gravada pode diferir do roteiro (ela é a verdade; o roteiro é só guia). Não reescreva nada: você só devolve índices.
5. Se um bloco não aparece na gravação, gravado=false e listas vazias. Só marque gravado=true se a fala realmente está nos takes. Não invente.
6. "tela": para cada texto da lista "tela[...]" do bloco, indique o índice da palavra em que ele deve entrar — quando a pessoa começa a falar aquele ponto. Itens "um por vez" entram separados, cada um na sua fala. Se o bloco não tem tela, devolva lista vazia.
7. Faixas de blocos diferentes no mesmo arquivo não podem se sobrepor. Descartes e entradas de tela devem estar dentro dos trechos do bloco.`;
}

/* ───────────── Validação ───────────── */

export function validarAlinhamento(llm: AlinhamentoLLM, roteiro: Roteiro, transcricoes: Transcricao[]): string[] {
  const erros: string[] = [];
  const esperados = roteiro.blocos.filter((b) => !b.incompleto);
  const usados: { arquivo: number; ini: number; fim: number; nome: string }[] = [];

  for (const e of esperados) {
    const b = llm.blocos.find((x) => normalizar(x.nome) === normalizar(e.nome));
    if (!b) {
      erros.push(`Bloco "${e.nome}" ausente na resposta.`);
      continue;
    }
    if (!b.gravado) continue;
    if (!b.trechos.length) {
      erros.push(`${e.nome}: gravado=true mas sem trechos.`);
      continue;
    }
    let trechosOk = true;
    for (const tr of b.trechos) {
      const t = transcricoes[tr.arquivo];
      if (!t) {
        erros.push(`${e.nome}: arquivo ${tr.arquivo} não existe (há ${transcricoes.length}).`);
        trechosOk = false;
      } else if (tr.palavraInicio > tr.palavraFim || tr.palavraFim >= t.palavras.length) {
        erros.push(`${e.nome}: faixa ${tr.palavraInicio}..${tr.palavraFim} inválida no arquivo ${tr.arquivo} (0..${t.palavras.length - 1}).`);
        trechosOk = false;
      } else {
        for (const u of usados.filter((u) => u.arquivo === tr.arquivo)) {
          if (tr.palavraInicio <= u.fim && u.ini <= tr.palavraFim) erros.push(`${e.nome} se sobrepõe a ${u.nome} no arquivo ${tr.arquivo}.`);
        }
      }
    }
    if (!trechosOk) continue;
    for (const tr of b.trechos) usados.push({ arquivo: tr.arquivo, ini: tr.palavraInicio, fim: tr.palavraFim, nome: e.nome });

    const dentro = (arquivo: number, i: number) => b.trechos.some((tr) => tr.arquivo === arquivo && i >= tr.palavraInicio && i <= tr.palavraFim);
    for (const d of b.descartar) {
      if (d.de > d.ate || !dentro(d.arquivo, d.de) || !dentro(d.arquivo, d.ate)) erros.push(`${e.nome}: descarte ${d.arquivo}:${d.de}..${d.ate} fora dos trechos do bloco.`);
    }
    for (const x of b.tela) {
      if (x.item >= e.tela.length) erros.push(`${e.nome}: tela[${x.item}] não existe.`);
      if (!dentro(x.arquivo, x.palavra)) erros.push(`${e.nome}: tela[${x.item}] entra em ${x.arquivo}:${x.palavra}, fora dos trechos do bloco.`);
    }
  }
  return erros;
}

const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/* ───────────── Cortes (determinístico) ───────────── */

/** "éé", "hum", "ahn"… Um "é" sozinho é palavra de verdade e não entra. */
const ENCHIMENTO = /^(é{2,}|ée+|ã+h*n*|ahn+|hum+|hm+|uhm+|eh+n*|ér+)$/i;
export const ehEnchimento = (palavra: string) => ENCHIMENTO.test(palavra.replace(/[.,!?…;:]/g, "").trim());

export interface OpcoesCorte {
  /** Pausa máxima mantida entre palavras, em segundos. */
  pausaMax?: number;
  /** Folga antes da primeira palavra e depois da última de cada trecho. */
  padPre?: number;
  padPos?: number;
}

export function gerarCortes(
  palavras: Palavra[],
  ini: number,
  fim: number,
  descartes: { de: number; ate: number }[],
  duracao: number,
  { pausaMax = 0.4, padPre = 0.08, padPos = 0.12 }: OpcoesCorte = {},
): Corte[] {
  const fora = new Set<number>();
  for (const d of descartes) for (let i = d.de; i <= d.ate; i++) fora.add(i);
  for (let i = ini; i <= fim; i++) if (ehEnchimento(palavras[i].palavra)) fora.add(i);

  // agrupa palavras mantidas; quebra em pausas longas ou onde algo foi removido
  const grupos: [number, number][] = [];
  let ultimo = -1;
  for (let i = ini; i <= fim; i++) {
    if (fora.has(i)) continue;
    const quebra = ultimo < 0 || i - ultimo > 1 || palavras[i].inicio - palavras[ultimo].fim > pausaMax;
    if (quebra) grupos.push([i, i]);
    else grupos[grupos.length - 1][1] = i;
    ultimo = i;
  }

  const arred = (x: number) => Math.round(x * 1000) / 1000;
  return grupos.map(([a, b]) => {
    const antes = a > 0 ? Math.max(0, palavras[a].inicio - palavras[a - 1].fim) : palavras[a].inicio;
    const depois = b < palavras.length - 1 ? Math.max(0, palavras[b + 1].inicio - palavras[b].fim) : Math.max(0, duracao - palavras[b].fim);
    // com vizinho, divide a folga ao meio para dois trechos nunca se sobreporem
    const pre = Math.min(padPre, a > 0 ? antes / 2 : antes);
    const pos = Math.min(padPos, b < palavras.length - 1 ? depois / 2 : depois);
    return { inicio: arred(Math.max(0, palavras[a].inicio - pre)), fim: arred(Math.min(duracao, palavras[b].fim + pos)) };
  });
}

/**
 * O início/fim de palavra do Whisper erra por até ~0,5s (sobretudo na primeira palavra).
 * Quando a borda do corte cai num trecho sem fala, aproxima-a do som real. Só anda para
 * dentro, nunca passa de 1s e nunca invade o corpo do trecho.
 */
export function ajustarBordas(c: Corte, energia: Energia, { padPre = 0.1, padPos = 0.12, janela = 1, margemDb = 15 } = {}): Corte {
  const { passo, db } = energia;
  if (db.length < 10) return c;
  const f = detectorDeFala(energia, margemDb);
  const falandoDesde = f.desde;
  const falandoAte = f.ate;
  const arred = (x: number) => Math.round(x * 1000) / 1000;
  const minLen = 0.15;

  let inicio = c.inicio;
  const iMax = Math.floor(Math.min(c.fim - minLen, c.inicio + janela) / passo);
  for (let i = Math.floor(c.inicio / passo); i <= iMax; i++) {
    if (falandoDesde(i)) {
      inicio = Math.max(c.inicio, i * passo - padPre);
      break;
    }
  }

  let fim = c.fim;
  const jMin = Math.floor(Math.max(inicio + minLen, c.fim - janela) / passo);
  for (let j = Math.min(db.length - 1, Math.floor(c.fim / passo)); j >= jMin; j--) {
    if (falandoAte(j)) {
      fim = Math.min(c.fim, (j + 1) * passo + padPos);
      break;
    }
  }
  return fim - inicio >= minLen ? { ...c, inicio: arred(inicio), fim: arred(fim) } : c;
}

/* ───────────── Plano ───────────── */

export function montarPlano(roteiro: Roteiro, llm: AlinhamentoLLM, transcricoes: Transcricao[], opcoes?: OpcoesCorte): BlocoPlano[] {
  const pulado = (nome: string, motivo: string, alvo: { inicio: number; fim: number }): BlocoPlano => ({
    nome, pulado: true, motivoPulo: motivo, cortes: [], tela: [], descartes: [], duracao: 0, alvo,
  });

  return roteiro.blocos.map((e): BlocoPlano => {
    const alvo = { inicio: e.inicio, fim: e.fim };
    if (e.incompleto) return pulado(e.nome, "roteiro com [colchetes] ainda não preenchidos", alvo);
    const b = llm.blocos.find((x) => normalizar(x.nome) === normalizar(e.nome));
    if (!b || !b.gravado) return pulado(e.nome, "não encontrado na gravação", alvo);

    const nomeDe = (i: number) => basename(transcricoes[i].arquivo);
    const cortes: Corte[] = b.trechos.flatMap((tr) => {
      const t = transcricoes[tr.arquivo];
      const dsc = b.descartar.filter((d) => d.arquivo === tr.arquivo);
      return gerarCortes(t.palavras, tr.palavraInicio, tr.palavraFim, dsc, t.duracao, opcoes).map((c) => ({
        ...(t.energia ? ajustarBordas(c, t.energia) : c),
        arquivo: nomeDe(tr.arquivo),
      }));
    });
    const trecho = (arq: number, de: number, ate: number) => transcricoes[arq].palavras.slice(de, ate + 1).map((p) => p.palavra).join(" ");

    return {
      nome: e.nome,
      pulado: false,
      take: [...new Set(b.trechos.map((tr) => nomeDe(tr.arquivo)))].join(" + "),
      motivoTake: b.motivoTake,
      cortes,
      tela: [...b.tela].sort((x, y) => x.item - y.item).map((x) => ({ texto: e.tela[x.item], arquivo: nomeDe(x.arquivo), entraEm: transcricoes[x.arquivo].palavras[x.palavra].inicio })),
      descartes: b.descartar.map((d) => ({ texto: trecho(d.arquivo, d.de, d.ate), motivo: d.motivo })),
      duracao: Math.round(cortes.reduce((s, c) => s + (c.fim - c.inicio), 0) * 100) / 100,
      alvo,
    };
  });
}

/** Plano legível para o checkpoint. */
export function planoParaMarkdown(plano: BlocoPlano[]): string {
  const total = plano.reduce((s, b) => s + b.duracao, 0);
  const alvoTotal = Math.max(0, ...plano.map((b) => b.alvo?.fim ?? 0));
  const f = (n: number) => n.toFixed(2).replace(/\.?0+$/, "") + "s";
  const linhas = [`# Plano de cortes`, ``, `Duração estimada: **${f(total)}** (roteiro: ${alvoTotal}s ±10s)`, ``];
  const pulados = plano.filter((b) => b.pulado).map((b) => b.nome);
  if (alvoTotal && Math.abs(total - alvoTotal) > 10) {
    linhas.push(`⚠ Fora do alvo de ${alvoTotal}s ±10s${pulados.length ? ` — blocos pulados: ${pulados.join(", ")}` : ""}.`, ``);
  }
  for (const b of plano) {
    linhas.push(`## ${b.nome}${b.alvo ? ` (alvo ${b.alvo.inicio}–${b.alvo.fim}s)` : ""}`);
    if (b.pulado) {
      linhas.push(`⚠ **PULADO** — ${b.motivoPulo}`, ``);
      continue;
    }
    linhas.push(`- Take: \`${b.take}\` — ${b.motivoTake}`);
    linhas.push(`- Duração: ${f(b.duracao)} em ${b.cortes.length} trecho(s): ${b.cortes.map((c) => `${c.arquivo ? c.arquivo.replace(/\.[^.]+$/, "") + " " : ""}${f(c.inicio)}–${f(c.fim)}`).join(", ")}`);
    for (const t of b.tela) linhas.push(`- Tela (entra em ${f(t.entraEm)}): ${t.texto}`);
    for (const d of b.descartes) linhas.push(`- Descartado: "${d.texto}" — ${d.motivo}`);
    linhas.push(``);
  }
  return linhas.join("\n");
}

/* ───────────── Orquestração ───────────── */

/** Pede o alinhamento ao Claude; se os índices vierem inválidos, tenta mais uma vez informando os erros. */
export async function alinhar(
  roteiro: Roteiro,
  transcricoes: Transcricao[],
  opts: { modelo?: string; instrucoes?: string } = {},
): Promise<{ llm: AlinhamentoLLM; custoUsd: number }> {
  const base = montarPrompt(roteiro, transcricoes);
  let custoUsd = 0;
  let erros: string[] = [];
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const prompt = erros.length ? `${base}\n\n## Sua resposta anterior tinha erros. Corrija:\n${erros.map((e) => `- ${e}`).join("\n")}` : base;
    const r = await pedirJson(prompt, AlinhamentoLLMSchema, { ...opts, etapa: "plano" });
    custoUsd += r.custoUsd ?? 0;
    erros = validarAlinhamento(r.dados, roteiro, transcricoes);
    if (!erros.length) return { llm: r.dados, custoUsd };
  }
  throw new Error(`O alinhamento continuou inválido após nova tentativa:\n${erros.map((e) => `- ${e}`).join("\n")}`);
}
