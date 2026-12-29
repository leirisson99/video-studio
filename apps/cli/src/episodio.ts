import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import {
  aprovarPlano,
  avisosDoPlano,
  criarEpisodio,
  criarWorkspace,
  ETAPAS,
  type Etapa,
  etapaStatus,
  hashRoteiro,
  invalidarAPartirDe,
  lerEpisodio,
  lerPerfil,
  parseRoteiro,
  planoAprovado,
  prepararEstiloDoEpisodio,
  planoParaMarkdown,
  rodarDoctor,
  salvarEpisodio,
  slugDoRoteiro,
  sistema,
  visuaisDeBroll,
  lerFormato,
  sugerirFormato,
  FORMATOS_DE_SAIDA,
  workspacePaths,
} from "@videos-studio/core";
import { analisar, capa, legendas, planejar, projeto, relatorio, renderizar, transcrever } from "./etapas.js";

export interface OpcoesEpisodio {
  slug?: string;
  refazer?: string;
  aprovar: boolean;
  modelo: string;
  modeloClaude?: string;
  /** id do estilo de referência; "nenhum" desliga. Sem isso, vale o estilo ativo (se houver) e nada é fixado no episódio. */
  estilo?: string;
  vocabulario?: string;
}

function titulo(t: string) {
  console.log(`\n━━ ${t} ${"━".repeat(Math.max(0, 60 - t.length))}`);
}

/** Roda uma etapa só se ainda não estiver concluída (retomada). */
async function etapa(ep: () => ReturnType<typeof lerEpisodio>, nome: Etapa, rotulo: string, fn: () => void | Promise<void>) {
  if (etapaStatus(ep(), nome) === "concluida") return console.log(`✔ ${rotulo} (já feito)`);
  titulo(rotulo);
  await fn();
}

export async function episodio(roteiroArg: string, brutoArg: string, opts: OpcoesEpisodio) {
  // 1. pré-requisitos
  if (!lerPerfil()) throw new Error("Rode `videos setup` primeiro.");
  // chrome é opcional: o hyperframes baixa o próprio; o whisper é opcional no doctor, mas o episodio precisa dele
  const faltas = rodarDoctor().filter((c) => (c.obrigatoria || c.nome === "whisper") && !c.ok);
  if (faltas.length) {
    throw new Error("Faltam dependências:\n" + faltas.map((c) => `  ✖ ${c.nome} — ${c.instalar[sistema()] ?? "ver documentação"}`).join("\n") + "\nRode `videos doctor`.");
  }
  const roteiro = resolve(roteiroArg);
  const bruto = resolve(brutoArg);
  if (!existsSync(roteiro)) throw new Error(`Roteiro não encontrado: ${roteiro}`);
  if (!existsSync(bruto)) throw new Error(`Bruto não encontrado: ${bruto}`);
  criarWorkspace();

  // 2. episódio (novo ou retomado)
  const textoRoteiro = readFileSync(roteiro, "utf8");
  const parsed = parseRoteiro(textoRoteiro);
  const slug = opts.slug ?? slugDoRoteiro(basename(roteiro), parsed.titulo, basename(dirname(roteiro)));
  const existe = existsSync(workspacePaths().manifesto(slug));
  if (!existe) criarEpisodio(slug, { roteiro, bruto, titulo: parsed.titulo });
  let ep = lerEpisodio(slug);
  console.log(`Episódio: ${slug}${existe ? " (retomando)" : ""}`);

  if (existe && (ep.roteiro !== roteiro || ep.bruto !== bruto)) {
    ep.roteiro = roteiro;
    ep.bruto = bruto;
    salvarEpisodio(ep);
  }
  if (opts.refazer) {
    if (!(ETAPAS as readonly string[]).includes(opts.refazer)) throw new Error(`--refazer: etapa desconhecida "${opts.refazer}". Use: ${ETAPAS.join(", ")}.`);
    ep = invalidarAPartirDe(ep, opts.refazer as Etapa);
    if (opts.refazer === "plano") ep.etapas.alinhamento = "pendente";
    salvarEpisodio(ep);
    console.log(`Refazendo a partir de "${opts.refazer}".`);
  }
  const hashAtual = hashRoteiro(textoRoteiro);
  const hashPlano = ep.execucao.plano?.roteiroHash;
  if (existe && ep.etapas.plano === "concluida" && hashPlano && hashPlano !== hashAtual) {
    console.warn("⚠ O roteiro mudou desde que o plano foi feito. Para replanejar: `videos episodio … --refazer plano`.");
  }

  if (opts.estilo) {
    const fixo = await prepararEstiloDoEpisodio(slug, opts.estilo === "nenhum" ? null : opts.estilo);
    console.log(fixo ? `Estilo "${fixo.nome}" fixado neste episódio (ritmo e visual).` : "Sem estilo de referência neste episódio.");
  }
  const atual = () => lerEpisodio(slug);
  const planoJaExistia = ep.etapas.plano === "concluida";

  // 3. da transcrição à prévia
  await etapa(atual, "transcricao", "Transcrição (Whisper local)", () => transcrever(slug, { modelo: opts.modelo, vocabulario: opts.vocabulario }));
  if (atual().etapas.plano !== "concluida") await analisar(slug, { modelo: opts.modeloClaude });
  await etapa(atual, "plano", "Alinhamento e plano de cortes (Claude)", () => planejar(slug, { modelo: opts.modeloClaude }));
  // sugestão de formato (não muda nada sozinha: o vídeo só sai em paisagem se você escolher)
  try {
    if (!lerFormato(slug)) {
      const g = await sugerirFormato(slug);
      console.log(`Formato: o vídeo sai em retrato. Sugestão ${g.origem === "claude" ? "do Claude" : "por regras"}: ${FORMATOS_DE_SAIDA[g.sugestao.formato].rotulo}. ${g.sugestao.motivo}`);
      if (g.sugestao.formato !== "retrato") console.log(`  Para usar a sugestão: pnpm videos formato ${slug} --escolher aceitar, e refaça o projeto.`);
    }
  } catch { /* a sugestão é opcional */ }
  await etapa(atual, "legendas", "Legendas", () => legendas(slug));
  await etapa(atual, "projeto", "Cortes, áudio e projeto hyperframes", () => projeto(slug));
  await etapa(atual, "capa", "Capa", () => capa(slug, {}));
  await etapa(atual, "previa", "Prévia em baixa qualidade", () => renderizar(slug, { rascunho: true }));
  relatorio(slug);

  // 4. ⛔ checkpoint
  ep = atual();
  titulo("CHECKPOINT — revise antes do render final");
  console.log(planoParaMarkdown(ep.plano));
  const avisos = avisosDoPlano(ep.plano);
  if (avisos.length) console.log("Atenção:\n" + avisos.map((a) => `  ⚠ ${a}`).join("\n") + "\n");
  const brolls = visuaisDeBroll(parsed);
  console.log("Ferramentas: Whisper local (transcrição), Claude (alinhamento/capa), hyperframes (edição e render), ffmpeg (cortes e áudio).");
  console.log(
    brolls.length
      ? `B-roll: nenhum gerado nesta versão. Blocos com Visual: ${brolls.map((b) => b.bloco).join(", ")}.`
      : "B-roll: nenhum bloco pede B-roll.",
  );
  const dir = workspacePaths().episodio(slug);
  console.log(`\nPrévia:   ${join(dir, `${slug}-previa.mp4`)}`);
  console.log(`Projeto:  npx hyperframes@0.10.80 preview ${join(dir, "projeto")}`);
  console.log(`Capa:     ${join(dir, `${slug}-capa.png`)}`);

  if (!planoAprovado(ep)) {
    let sim = false;
    if (opts.aprovar) {
      // --aprovar só vale para um plano que o usuário já teve a chance de ler (de uma execução anterior)
      if (!planoJaExistia) {
        console.log("\n⏸ --aprovar ignorado: o plano acabou de ser gerado. Leia o plano e rode de novo com --aprovar.");
      } else {
        sim = true;
      }
    } else if (process.stdin.isTTY) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const r = (await rl.question("\nAprovar este plano para o render final? [s/N] ")).trim().toLowerCase();
      rl.close();
      sim = r === "s" || r === "sim";
    }
    if (!sim) {
      console.log(`\n⏸ Parei no checkpoint. Para continuar depois de revisar:\n  pnpm videos episodio ${roteiroArg} ${brutoArg} --aprovar`);
      return;
    }
    ep = aprovarPlano(atual());
    salvarEpisodio(ep);
    console.log(`Plano aprovado em ${ep.aprovadoEm}.`);
  }

  // 5. depois da aprovação
  await etapa(atual, "render", "Render final", () => renderizar(slug, { rascunho: false }));
  relatorio(slug);
  titulo("Pronto");
  for (const nome of [`${slug}-final.mp4`, `${slug}-capa.png`, `${slug}-legendas.srt`, `${slug}-relatorio.md`, "projeto/"]) {
    console.log(`  ${existsSync(join(dir, nome)) ? "✔" : "✖"} ${join(dir, nome)}`);
  }
}
