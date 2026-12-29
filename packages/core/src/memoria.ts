import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { planoAprovado } from "./aprovacao.js";
import { lerHistorico } from "./historico.js";
import { CATEGORIAS, MAX_REGRA, MemoriaSchema, RegraSchema, type Categoria, type Memoria, type Regra, type Sugestao } from "./memoria-meta.js";
import { pedirJson } from "./motor.js";
import { BlocoPlanoSchema, type BlocoPlano } from "./schemas.js";
import { TranscricaoSchema, type Transcricao } from "./transcricao.js";
import { lerEpisodio, workspacePaths } from "./workspace.js";

/**
 * Memória do editor: regras sobre o jeito da pessoa editar, que ela lê, edita e liga/desliga.
 * Nada entra sozinho: o Claude só SUGERE regras comparando o plano dele com o que a pessoa aprovou.
 */

const arquivo = (raiz: string) => join(workspacePaths(raiz).raiz, "memoria", "memoria.json");

export function lerMemoria(raiz = process.cwd()): Memoria {
  const f = arquivo(raiz);
  if (!existsSync(f)) return MemoriaSchema.parse({});
  try {
    return MemoriaSchema.parse(JSON.parse(readFileSync(f, "utf8")));
  } catch {
    return MemoriaSchema.parse({});
  }
}
function salvar(m: Memoria, raiz: string) {
  mkdirSync(join(workspacePaths(raiz).raiz, "memoria"), { recursive: true });
  writeFileSync(arquivo(raiz), JSON.stringify(m, null, 2) + "\n");
}

const limparTexto = (t: string) => {
  const s = t.replace(/\s+/g, " ").trim();
  if (!s) throw new Error("Escreva a regra.");
  if (s.length > MAX_REGRA) throw new Error(`A regra é longa demais (máximo ${MAX_REGRA} caracteres).`);
  return s;
};
const categoriaValida = (c?: string): Categoria => ((CATEGORIAS as readonly string[]).includes(c ?? "") ? (c as Categoria) : "outro");

export function adicionarRegra(e: { texto: string; categoria?: string }, raiz = process.cwd()): Regra {
  const m = lerMemoria(raiz);
  const texto = limparTexto(e.texto);
  if (m.regras.some((r) => r.texto.toLowerCase() === texto.toLowerCase())) throw new Error("Essa regra já existe.");
  const r = RegraSchema.parse({ id: randomUUID().slice(0, 8), texto, categoria: categoriaValida(e.categoria), ativa: true, origem: "manual", criadaEm: new Date().toISOString() });
  salvar({ ...m, regras: [...m.regras, r] }, raiz);
  return r;
}

export function editarRegra(id: string, mud: { texto?: string; categoria?: string; ativa?: boolean }, raiz = process.cwd()): Regra {
  const m = lerMemoria(raiz);
  const r = m.regras.find((x) => x.id === id);
  if (!r) throw new Error("Regra não encontrada.");
  if (mud.texto !== undefined) r.texto = limparTexto(mud.texto);
  if (mud.categoria !== undefined) r.categoria = categoriaValida(mud.categoria);
  if (mud.ativa !== undefined) r.ativa = mud.ativa;
  salvar(m, raiz);
  return r;
}

export function excluirRegra(id: string, raiz = process.cwd()) {
  const m = lerMemoria(raiz);
  if (!m.regras.some((x) => x.id === id)) throw new Error("Regra não encontrada.");
  salvar({ ...m, regras: m.regras.filter((x) => x.id !== id) }, raiz);
}

/** Aceita uma sugestão (opcionalmente com o texto ajustado): ela vira regra aprendida, ligada. */
export function aceitarSugestao(id: string, textoEditado: string | undefined, raiz = process.cwd()): Regra {
  const m = lerMemoria(raiz);
  const s = m.sugestoes.find((x) => x.id === id);
  if (!s) throw new Error("Sugestão não encontrada.");
  const texto = limparTexto(textoEditado ?? s.texto);
  const r = RegraSchema.parse({ id: randomUUID().slice(0, 8), texto, categoria: s.categoria, ativa: true, origem: "aprendida", episodio: s.episodio, evidencia: s.evidencia, criadaEm: new Date().toISOString() });
  const jaTem = m.regras.some((x) => x.texto.toLowerCase() === texto.toLowerCase());
  salvar({ ...m, regras: jaTem ? m.regras : [...m.regras, r], sugestoes: m.sugestoes.filter((x) => x.id !== id) }, raiz);
  return r;
}

/** Guarda uma sugestão de regra (a pessoa decide se vira regra). Ignora se já existe como regra ou como sugestão do mesmo episódio. */
export function adicionarSugestao(e: { texto: string; categoria?: string; episodio: string; evidencia: string }, raiz = process.cwd()): Sugestao | null {
  const m = lerMemoria(raiz);
  const texto = limparTexto(e.texto);
  const igual = (t: string) => t.toLowerCase() === texto.toLowerCase();
  if (m.regras.some((r) => igual(r.texto)) || m.sugestoes.some((x) => igual(x.texto) && x.episodio === e.episodio)) return null;
  const s: Sugestao = { id: randomUUID().slice(0, 8), texto, categoria: categoriaValida(e.categoria), episodio: e.episodio, evidencia: e.evidencia.slice(0, 400), criadaEm: new Date().toISOString() };
  salvar({ ...m, sugestoes: [...m.sugestoes, s] }, raiz);
  return s;
}

export function recusarSugestao(id: string, raiz = process.cwd()) {
  const m = lerMemoria(raiz);
  if (!m.sugestoes.some((x) => x.id === id)) throw new Error("Sugestão não encontrada.");
  salvar({ ...m, sugestoes: m.sugestoes.filter((x) => x.id !== id) }, raiz);
}

/** Exporta a memória (só regras) como JSON para levar a outro computador. */
export function exportarMemoria(raiz = process.cwd()): string {
  return JSON.stringify({ regras: lerMemoria(raiz).regras }, null, 2);
}
/** Importa regras de um JSON exportado; ignora as que já existem. */
export function importarMemoria(json: string, raiz = process.cwd()): number {
  let dados: unknown;
  try {
    dados = JSON.parse(json);
  } catch {
    throw new Error("Esse arquivo não é um JSON válido.");
  }
  const novas = z.object({ regras: z.array(RegraSchema) }).parse(dados).regras;
  const m = lerMemoria(raiz);
  const existentes = new Set(m.regras.map((r) => r.texto.toLowerCase()));
  const aceitas = novas.filter((r) => !existentes.has(r.texto.toLowerCase())).map((r) => ({ ...r, id: randomUUID().slice(0, 8) }));
  salvar({ ...m, regras: [...m.regras, ...aceitas] }, raiz);
  return aceitas.length;
}

const POR_ETAPA: Record<"plano" | "capa" | "carrossel", Categoria[]> = {
  plano: ["ritmo", "gancho", "cortes", "texto", "legendas", "outro"],
  carrossel: ["texto", "outro"],
  capa: ["outro"],
};

/** Texto das regras ligadas para a etapa, antes do prompt do Claude. Vazio se não há regra aplicável. */
export function instrucoesDeMemoria(etapa: "plano" | "capa" | "carrossel", raiz = process.cwd()): string {
  const regras = lerMemoria(raiz).regras.filter((r) => r.ativa && POR_ETAPA[etapa].includes(r.categoria)).slice(-40); // as mais recentes
  if (!regras.length) return "";
  const lista = (rs: Regra[]) => rs.map((r) => `- (${r.categoria}) ${r.texto}`).join("\n");
  const daReferencia = regras.filter((r) => r.episodio?.startsWith("ref:"));
  const daPessoa = regras.filter((r) => !r.episodio?.startsWith("ref:"));
  return `## Memória do editor
Siga quando o roteiro e a fala permitirem. As regras da tarefa vencem em caso de conflito, e nunca invente falas, textos ou dados.
${daPessoa.length ? `\n### Preferências desta pessoa (vencem as referências)\n${lista(daPessoa)}\n` : ""}${daReferencia.length ? `\n### Aprendido com vídeos de referência\n${lista(daReferencia)}\n` : ""}
---

`;
}

/* ───────── aprender com as edições ───────── */

export interface Evento {
  tipo: "removido" | "aparado_inicio" | "aparado_fim" | "miolo_removido" | "estendido_inicio" | "estendido_fim" | "adicionado";
  segundos: number;
  texto: string;
}
export interface ResumoDoBloco {
  nome: string;
  duracaoAntes: number;
  duracaoDepois: number;
  cortesAntes: number;
  cortesDepois: number;
  eventos: Evento[];
}
export interface ResumoDeEdicoes {
  blocos: ResumoDoBloco[];
  totalEventos: number;
}
type Palavras = (arquivo: string, de: number, ate: number) => string;

const MIN_EVENTO = 0.08;
const r2 = (n: number) => Math.round(n * 100) / 100;
const dur = (cs: { inicio: number; fim: number }[]) => cs.reduce((s, c) => s + (c.fim - c.inicio), 0);
const mesmoArquivo = (a?: string, b?: string) => basename(a ?? "") === basename(b ?? "");

/** Compara o plano proposto com o final e lista, por bloco, o que a pessoa tirou, aparou ou acrescentou. Função pura. */
export function resumirEdicoes(original: BlocoPlano[], final: BlocoPlano[], palavras: Palavras): ResumoDeEdicoes {
  const blocos: ResumoDoBloco[] = [];
  for (const f of final.filter((b) => !b.pulado)) {
    const o = original.find((b) => b.nome === f.nome && !b.pulado);
    if (!o) continue;
    const eventos: Evento[] = [];
    const evento = (tipo: Evento["tipo"], arquivo: string | undefined, de: number, ate: number) => {
      const segundos = r2(ate - de);
      if (segundos >= MIN_EVENTO) eventos.push({ tipo, segundos, texto: palavras(arquivo ?? "", de, ate).slice(0, 140) });
    };
    for (const co of o.cortes) {
      const cobre = f.cortes.filter((cf) => mesmoArquivo(cf.arquivo, co.arquivo) && cf.fim > co.inicio && cf.inicio < co.fim).sort((a, b) => a.inicio - b.inicio);
      if (!cobre.length) {
        evento("removido", co.arquivo, co.inicio, co.fim);
        continue;
      }
      const primeiro = cobre[0];
      const ultimo = cobre[cobre.length - 1];
      if (primeiro.inicio > co.inicio) evento("aparado_inicio", co.arquivo, co.inicio, primeiro.inicio);
      else if (primeiro.inicio < co.inicio) evento("estendido_inicio", co.arquivo, primeiro.inicio, co.inicio);
      if (ultimo.fim < co.fim) evento("aparado_fim", co.arquivo, ultimo.fim, co.fim);
      else if (ultimo.fim > co.fim) evento("estendido_fim", co.arquivo, co.fim, ultimo.fim);
      for (let i = 0; i < cobre.length - 1; i++) evento("miolo_removido", co.arquivo, cobre[i].fim, cobre[i + 1].inicio);
    }
    for (const cf of f.cortes) {
      if (!o.cortes.some((co) => mesmoArquivo(cf.arquivo, co.arquivo) && cf.fim > co.inicio && cf.inicio < co.fim)) evento("adicionado", cf.arquivo, cf.inicio, cf.fim);
    }
    blocos.push({ nome: f.nome, duracaoAntes: r2(dur(o.cortes)), duracaoDepois: r2(dur(f.cortes)), cortesAntes: o.cortes.length, cortesDepois: f.cortes.length, eventos });
  }
  return { blocos, totalEventos: blocos.reduce((n, b) => n + b.eventos.length, 0) };
}

/** O plano como o Claude propôs: arquivo salvo na hora do plano ou, nos episódios antigos, o início do histórico de edições. */
export function planoOriginal(slug: string, raiz = process.cwd()): BlocoPlano[] | null {
  const f = join(workspacePaths(raiz).episodio(slug), "plano-original.json");
  if (existsSync(f)) {
    try {
      return z.array(BlocoPlanoSchema).parse(JSON.parse(readFileSync(f, "utf8")));
    } catch {
      /* cai para o histórico */
    }
  }
  const h = lerHistorico(lerEpisodio(slug, raiz), raiz);
  return h.desfazer[0]?.plano ?? null;
}

export function guardarPlanoOriginal(slug: string, plano: BlocoPlano[], raiz = process.cwd()) {
  writeFileSync(join(workspacePaths(raiz).episodio(slug), "plano-original.json"), JSON.stringify(plano, null, 2) + "\n");
}

function palavrasDoEpisodio(slug: string, raiz: string): Palavras {
  const f = join(workspacePaths(raiz).episodio(slug), "transcricao.json");
  let ts: Transcricao[] = [];
  try {
    ts = TranscricaoSchema.array().parse(JSON.parse(readFileSync(f, "utf8")));
  } catch {
    /* sem transcrição: os eventos ficam sem texto */
  }
  return (arquivo, de, ate) => {
    const t = ts.find((x) => mesmoArquivo(x.arquivo, arquivo));
    return (t?.palavras ?? [])
      .filter((w) => (w.inicio + w.fim) / 2 >= de && (w.inicio + w.fim) / 2 <= ate)
      .map((w) => w.palavra.trim())
      .join(" ");
  };
}

const SugestoesLLMSchema = z.object({
  regras: z
    .array(z.object({ texto: z.string().describe("a regra em uma frase curta, no imperativo, em português"), categoria: z.enum(CATEGORIAS), evidencia: z.string().describe("o que nas edições sustenta a regra") }))
    .max(5),
});

export function promptDeAprendizado(slug: string, resumo: ResumoDeEdicoes, existentes: string[]): string {
  return `Uma pessoa edita vídeos curtos com um assistente. O assistente propôs um plano de cortes e a pessoa AJUSTOU antes de aprovar. Abaixo, o que ela mudou no episódio "${slug}", por bloco (tempos em segundos; "texto" é a fala do trecho afetado).

${JSON.stringify(resumo, null, 1)}

Tarefa: proponha de 0 a 5 regras GERAIS sobre o jeito de editar dessa pessoa, que o assistente deve seguir nos próximos vídeos.
- Só proponha uma regra se houver evidência clara nas edições acima (de preferência um padrão repetido). Com pouca evidência, devolva poucas regras ou nenhuma.
- Cada regra: uma frase curta, no imperativo, em português, útil para planejar cortes ("Corte pausas acima de 0,3 s", "Deixe o gancho com no máximo 3 s").
- Não invente preferências sem base e não copie falas do vídeo como regra.
- Não repita estas regras que já existem:
${existentes.length ? existentes.map((e) => `  - ${e}`).join("\n") : "  (nenhuma)"}
Responda só com o JSON.`;
}

export interface ResultadoAprendizado {
  sugestoes: Sugestao[];
  motivo?: string;
  custoUsd?: number;
}

/** Compara o plano original com o final do episódio e guarda sugestões de regras (a pessoa decide). */
export async function aprenderDoEpisodio(slug: string, opts: { raiz?: string; forcar?: boolean; modelo?: string } = {}): Promise<ResultadoAprendizado> {
  const raiz = opts.raiz ?? process.cwd();
  const ep = lerEpisodio(slug, raiz);
  if (!opts.forcar && !planoAprovado(ep)) throw new Error("Aprenda depois de aprovar o episódio: o plano aprovado é o que mostra o seu jeito. (Use --forcar para aprender do plano atual mesmo assim.)");
  const original = planoOriginal(slug, raiz);
  if (!original) return { sugestoes: [], motivo: "Não há o plano original deste episódio para comparar (ele só é guardado em episódios planejados depois desta função)." };
  const resumo = resumirEdicoes(original, ep.plano, palavrasDoEpisodio(slug, raiz));
  if (resumo.totalEventos === 0) return { sugestoes: [], motivo: "Você não ajustou o plano deste episódio, então não há o que aprender." };

  const m = lerMemoria(raiz);
  const r = await pedirJson(promptDeAprendizado(slug, resumo, m.regras.map((x) => x.texto)), SugestoesLLMSchema, { modelo: opts.modelo, timeoutMs: 180_000 });
  const ja = new Set(m.regras.map((x) => x.texto.toLowerCase()));
  const novas: Sugestao[] = r.dados.regras
    .filter((x) => x.texto.trim() && x.texto.length <= MAX_REGRA && !ja.has(x.texto.toLowerCase()))
    .map((x) => ({ id: randomUUID().slice(0, 8), texto: x.texto.trim(), categoria: x.categoria, episodio: slug, evidencia: x.evidencia.slice(0, 400), criadaEm: new Date().toISOString() }));
  salvar({ ...m, sugestoes: [...m.sugestoes.filter((s) => s.episodio !== slug), ...novas], aprendidos: [...new Set([...m.aprendidos, slug])] }, raiz);
  return { sugestoes: novas, custoUsd: r.custoUsd, motivo: novas.length ? undefined : "O Claude não viu um padrão claro nas suas edições." };
}
