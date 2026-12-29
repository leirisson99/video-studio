import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { CATEGORIAS, MAX_REGRA } from "./memoria-meta.js";
import { adicionarRegra, adicionarSugestao, aceitarSugestao, aprenderDoEpisodio, editarRegra, lerMemoria } from "./memoria.js";
import { pedirJson } from "./motor.js";
import { AjustesSchema, type Ajustes } from "./tipografia-meta.js";
import { lerEpisodio, workspacePaths } from "./workspace.js";

/**
 * O editor aprende a cada episódio. Três fontes: o que a pessoa escreve de feedback, o que ela muda no plano
 * e os problemas que o próprio render detecta. Regras em texto vão para a Memória (a pessoa vê, edita e desliga);
 * o que é do render (contorno, tamanho, posição) vira ajuste numérico, porque uma frase não muda o render.
 */

const pasta = (raiz: string) => join(workspacePaths(raiz).raiz, "memoria");
const arqAjustes = (raiz: string) => join(pasta(raiz), "tipografia-ajustes.json");

/** Só o que a pessoa pediu (sem os padrões), para saber o que vence a receita de uma referência. */
function pedidosDaPessoa(raiz: string): Partial<Ajustes> {
  try {
    return AjustesSchema.partial().parse(JSON.parse(readFileSync(arqAjustes(raiz), "utf8")));
  } catch {
    return {};
  }
}

/** Padrões, por cima deles a receita aprendida da referência, por cima o que a pessoa pediu. */
export function lerAjustes(raiz = process.cwd(), receita: Partial<Ajustes> = {}): Ajustes {
  return AjustesSchema.parse({ ...receita, ...pedidosDaPessoa(raiz) });
}

export function salvarAjustes(mudanca: Partial<Ajustes>, raiz = process.cwd()): Ajustes {
  const pedidos = { ...pedidosDaPessoa(raiz), ...mudanca };
  const a = AjustesSchema.parse(pedidos);
  mkdirSync(pasta(raiz), { recursive: true });
  writeFileSync(arqAjustes(raiz), JSON.stringify(pedidos, null, 2) + "\n");
  return a;
}

/** Diário do que foi aprendido, e de onde. */
function anotar(raiz: string, entrada: Record<string, unknown>) {
  mkdirSync(pasta(raiz), { recursive: true });
  appendFileSync(join(pasta(raiz), "aprendizado.jsonl"), JSON.stringify({ em: new Date().toISOString(), ...entrada }) + "\n");
}

/** Grava uma regra aprendida já ligada. Devolve false se ela já existia. */
function aprender(texto: string, categoria: string, episodio: string, evidencia: string, raiz: string): boolean {
  const s = adicionarSugestao({ texto, categoria, episodio, evidencia }, raiz);
  if (!s) return false;
  aceitarSugestao(s.id, undefined, raiz);
  return true;
}

const RespostaSchema = z.object({
  regras: z.array(z.object({ texto: z.string().describe("frase curta, no imperativo, em português"), categoria: z.enum(CATEGORIAS) })).max(5),
  desativar: z.array(z.string()).describe("ids de regras que este feedback contradiz"),
  ajustes: z.object({
    contorno: z.number().min(0).max(15).nullable(),
    escala: z.number().min(0.7).max(1.3).nullable(),
    posicao: z.enum(["auto", "acima", "baixo"]).nullable(),
    escurecer: z.number().min(0).max(1).nullable(),
  }),
  naoAtendido: z.string().describe("parte do pedido que nem regra nem ajuste resolvem; vazio se nada"),
});

export interface Aprendido { regras: string[]; desativadas: string[]; ajustes: Partial<Ajustes>; naoAtendido: string }

export async function registrarFeedback(slug: string, texto: string, raiz = process.cwd(), opts: { modelo?: string } = {}): Promise<Aprendido> {
  lerEpisodio(slug, raiz);
  const feedback = texto.trim().slice(0, 2000);
  if (!feedback) throw new Error("Escreva o que melhorar.");
  const memoria = lerMemoria(raiz);
  const atuais = lerAjustes(raiz);
  const prompt = `Uma pessoa avaliou um vídeo editado por um assistente. Transforme o feedback em aprendizado para os PRÓXIMOS vídeos.

## Feedback
${feedback}

## Ajustes atuais do render (devolva só os que o feedback pede para mudar; os outros null)
- contorno: ${atuais.contorno} (pixels que a borda do recorte da pessoa encolhe; maior = menos contorno claro do fundo antigo; demais come cabelo e dedos)
- escala: ${atuais.escala} (tamanho dos textos)
- posicao: ${atuais.posicao} ("acima" = textos sempre acima da cabeça; "baixo" = abaixo do queixo; "auto" = o editor decide)
- escurecer: ${atuais.escurecer} (escurecimento da base da imagem)

## Regras que já existem
${memoria.regras.filter((r) => r.ativa).map((r) => `- [${r.id}] ${r.texto}`).join("\n") || "nenhuma"}

Regras valem para o que o Claude decide (cortes, divisão dos textos, palavras-chave). Só crie regra com base no feedback, sem repetir as existentes e sem copiar falas do vídeo. Responda só o JSON.`;
  const { dados } = await pedirJson(prompt, RespostaSchema, { modelo: opts.modelo, timeoutMs: 180_000 });

  const regras = dados.regras.filter((r) => r.texto.trim() && r.texto.length <= MAX_REGRA && aprender(r.texto, r.categoria, slug, feedback, raiz)).map((r) => r.texto);
  const desativadas = memoria.regras.filter((r) => r.ativa && dados.desativar.includes(r.id)).map((r) => (editarRegra(r.id, { ativa: false }, raiz), r.texto));
  const ajustes = Object.fromEntries(Object.entries(dados.ajustes).filter(([, v]) => v !== null)) as Partial<Ajustes>;
  if (Object.keys(ajustes).length) salvarAjustes(ajustes, raiz);
  anotar(raiz, { episodio: slug, origem: "feedback", feedback, regras, desativadas, ajustes, naoAtendido: dados.naoAtendido });
  return { regras, desativadas, ajustes, naoAtendido: dados.naoAtendido };
}

/** Lições tiradas de um vídeo de referência entram na memória marcadas com a origem (`ref:<estilo>`). */
export function aprenderDaReferencia(estiloId: string, licoes: { texto: string; categoria: string }[], nome: string, raiz = process.cwd()): string[] {
  const novas = licoes.filter((l) => l.texto.trim() && l.texto.length <= MAX_REGRA && aprender(l.texto, l.categoria, `ref:${estiloId}`, `referência "${nome}"`, raiz)).map((l) => l.texto);
  anotar(raiz, { origem: "referencia", estilo: estiloId, regras: novas });
  return novas;
}

/** Trechos de 4 ou mais palavras ditos duas vezes perto um do outro (função pura). */
export function frasesRepetidas(texto: string, n = 4, janela = 40): string[] {
  const p = texto.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
  const achadas: string[] = [];
  const visto = new Map<string, number>();
  for (let i = 0; i + n <= p.length; i++) {
    const trecho = p.slice(i, i + n).join(" ");
    const antes = visto.get(trecho);
    if (antes !== undefined && i - antes >= n && i - antes <= janela) {
      achadas.push(trecho);
      i += n - 1;
      continue;
    }
    visto.set(trecho, i);
  }
  return achadas;
}

/** Roda depois do render final: aprende com os cortes ajustados e com os problemas detectados. */
export async function aprenderAposEpisodio(slug: string, raiz = process.cwd()): Promise<string[]> {
  const novas: string[] = [];
  try {
    const r = await aprenderDoEpisodio(slug, { raiz });
    for (const s of r.sugestoes) {
      aceitarSugestao(s.id, undefined, raiz);
      novas.push(s.texto);
    }
  } catch (e) {
    anotar(raiz, { episodio: slug, origem: "erro-do-aprendizado", mensagem: e instanceof Error ? e.message : String(e) });
  }
  const conferencia = join(workspacePaths(raiz).episodio(slug), "conferencia.txt");
  const repetidas = existsSync(conferencia) ? frasesRepetidas(readFileSync(conferencia, "utf8")) : [];
  if (repetidas.length) {
    const texto = "Antes de fechar os cortes, procure frases ditas duas vezes (mesmo em takes diferentes) e mantenha só uma.";
    if (aprender(texto, "cortes", slug, `repetido no vídeo final: ${repetidas.slice(0, 3).join(" / ")}`, raiz)) novas.push(texto);
  }
  anotar(raiz, { episodio: slug, origem: "fim-do-episodio", regras: novas, repetidas });
  return novas;
}
