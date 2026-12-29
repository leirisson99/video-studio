import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { arquivosDeBroll } from "./broll.js";
import { sondar } from "./corte.js";
import { SugestaoFormatoSchema, layoutPermitido, quadroDe, orientacaoDe, sanearSugestao, sugestaoInicial, type LayoutDeVideo, type PistasDoVideo, type Quadro, type SugestaoFormato } from "./formato-meta.js";
import { adicionarSugestao, instrucoesDeMemoria } from "./memoria.js";
import { instrucoesDeEstilo } from "./referencia-estilo.js";
import { pedirJson } from "./motor.js";
import { parseRoteiro } from "./roteiro.js";
import { lerEpisodio, workspacePaths } from "./workspace.js";
import { listarBrutos } from "./transcricao.js";
import { telasDoBruto } from "./tela.js";

export * from "./formato-meta.js";

const arquivo = (slug: string, raiz: string) => join(workspacePaths(raiz).episodio(slug), "formato.json");
const GuardadoSchema = z.object({ sugestao: SugestaoFormatoSchema, origem: z.enum(["claude", "regras"]), escolhido: z.enum(["retrato", "paisagem"]).nullable().default(null), geradoEm: z.string() });
export type FormatoDoEpisodio = z.infer<typeof GuardadoSchema>;

export function lerFormato(slug: string, raiz = process.cwd()): FormatoDoEpisodio | null {
  const f = arquivo(slug, raiz);
  if (!existsSync(f)) return null;
  try { return GuardadoSchema.parse(JSON.parse(readFileSync(f, "utf8"))); } catch { return null; }
}

/** A pessoa escolheu o formato (ou voltou ao padrão, retrato, com `null`). */
export function escolherFormato(slug: string, escolhido: "retrato" | "paisagem" | null, raiz = process.cwd()): FormatoDoEpisodio {
  const atual = lerFormato(slug, raiz);
  if (!atual) throw new Error("Peça a sugestão de formato antes.");
  const novo = { ...atual, escolhido };
  writeFileSync(arquivo(slug, raiz), JSON.stringify(novo, null, 2) + "\n");
  registrarEscolhaDeFormato(slug, atual.sugestao, escolhido, raiz);
  return novo;
}

/** Fluxo simples: o vídeo sai no formato da gravação (deitada: 1920x1080; em pé: 1080x1920). Não vira regra na Memória. */
export async function formatoDaGravacao(slug: string, raiz = process.cwd()): Promise<"retrato" | "paisagem"> {
  const atual = await sugerirFormato(slug, raiz, { semClaude: true });
  const escolhido = atual.escolhido ?? (pistasDoEpisodio(slug, raiz).bruto === "paisagem" ? "paisagem" : "retrato");
  writeFileSync(arquivo(slug, raiz), JSON.stringify({ ...atual, escolhido }, null, 2) + "\n");
  return escolhido;
}

/**
 * O formato que vale: só o que a pessoa escolheu; sem escolha, retrato (o padrão de sempre).
 * A sugestão do Claude não muda o vídeo sozinha: ela fica à vista até a pessoa aceitar (`escolherFormato`).
 */
export const formatoEfetivo = (slug: string, raiz = process.cwd()): "retrato" | "paisagem" => lerFormato(slug, raiz)?.escolhido ?? "retrato";

/** O tamanho do quadro do episódio. */
export const quadroDoEpisodio = (slug: string, raiz = process.cwd()): Quadro => quadroDe(formatoEfetivo(slug, raiz));

export function pistasDoEpisodio(slug: string, raiz = process.cwd()): PistasDoVideo {
  const ep = lerEpisodio(slug, raiz);
  let bruto: PistasDoVideo["bruto"] = "retrato";
  try {
    const primeiro = ep.bruto ? listarBrutos(ep.bruto)[0] : undefined;
    if (primeiro) { const i = sondar(primeiro); bruto = orientacaoDe(i.largura, i.altura); }
  } catch { /* sem sondagem: assume retrato */ }
  const conteudo = arquivosDeBroll(slug, raiz);
  let temConteudoEmPaisagem = false;
  let temTela = false;
  try { temTela = !!ep.bruto && telasDoBruto(ep.bruto, listarBrutos(ep.bruto)).size > 0; } catch { /* sem pasta de bruto */ }
  if (temTela) temConteudoEmPaisagem = true;
  for (const a of conteudo.slice(0, 20)) {
    try { const i = sondar(join(workspacePaths(raiz).raiz, "broll", a)); if (orientacaoDe(i.largura, i.altura) === "paisagem") temConteudoEmPaisagem = true; } catch { /* ignora */ }
  }
  const roteiro = ep.roteiro && existsSync(ep.roteiro) ? parseRoteiro(readFileSync(ep.roteiro, "utf8")) : { blocos: [] };
  return { bruto, temConteudo: conteudo.length > 0 || temTela, temConteudoEmPaisagem, blocos: roteiro.blocos.filter((b) => !b.incompleto).map((b) => ({ nome: b.nome, visual: b.visual ?? "", falas: b.falas.join(" ").slice(0, 400) })) };
}

export function promptDoFormato(p: PistasDoVideo, inicial: SugestaoFormato): string {
  return `Você é um videomaker que decide o FORMATO de um vídeo curto antes da edição.

Formatos: "retrato" (9:16, Reels/Shorts, a pessoa em tela cheia) e "paisagem" (16:9, vídeo deitado). Na paisagem, cada bloco do roteiro tem um layout:
- "camera": a pessoa em tela cheia.
- "dividido": a câmera de um lado e o conteúdo (gravação de tela, print, demonstração) do outro. A tendência do Instagram, boa para videoaula.
- "camera-pequena": o conteúdo ocupa a tela e a câmera fica pequena num canto ou na lateral; serve quando o conteúdo precisa de espaço e a fala só o acompanha.

O que sabemos
- Gravação feita em: ${p.bruto}.
- Conteúdo para mostrar (arquivos em broll/): ${p.temConteudo ? `sim${p.temConteudoEmPaisagem ? ", e há material em paisagem" : ", mas nenhum em paisagem"}` : "nenhum"}.
- Blocos do roteiro:
${p.blocos.map((b) => `  - ${b.nome} | Visual: ${b.visual || "(nenhum)"} | Fala: ${b.falas}`).join("\n")}

Como decidir
- Só escolha paisagem se houver conteúdo para mostrar E blocos que realmente mostrem ou expliquem algo visual (tela, código, exemplo, passo a passo). Conversa direta, opinião e relato ficam melhor em retrato.
- Gancho e CTA sempre "camera" (o rosto aparece ali). Em retrato, todos os blocos são "camera".
- Prefira "dividido" quando a pessoa fala sobre o que aparece; "camera-pequena" quando o conteúdo é o centro e a fala só o acompanha.
- Não invente conteúdo que não existe nem blocos que não estão no roteiro; use os nomes exatamente como acima.
- "motivo": uma frase por bloco e uma frase geral, em português simples.

Sugestão de partida por regras (você pode discordar): ${JSON.stringify(inicial)}

Responda só com o JSON pedido.`;
}

/** Sugere o formato do episódio (cerca de US$ 0,03) e guarda em saida/<slug>/formato.json. Sem o Claude, usa as regras. */
export async function sugerirFormato(slug: string, raiz = process.cwd(), opts: { modelo?: string; semClaude?: boolean } = {}): Promise<FormatoDoEpisodio> {
  const pistas = pistasDoEpisodio(slug, raiz);
  const inicial = sugestaoInicial(pistas);
  const nomes = pistas.blocos.map((b) => b.nome);
  let sugestao = sanearSugestao(inicial, nomes);
  let origem: "claude" | "regras" = "regras";
  if (!opts.semClaude && pistas.blocos.length) {
    try {
      const r = await pedirJson(promptDoFormato(pistas, inicial), SugestaoFormatoSchema, { modelo: opts.modelo, timeoutMs: 120_000, instrucoes: instrucoesDeMemoria("plano", raiz) + instrucoesDeEstilo(raiz) });
      sugestao = sanearSugestao(r.dados, nomes);
      origem = "claude";
    } catch { /* fica com as regras */ }
  }
  const anterior = lerFormato(slug, raiz);
  const g: FormatoDoEpisodio = { sugestao, origem, escolhido: anterior?.escolhido ?? null, geradoEm: new Date().toISOString() };
  mkdirSync(workspacePaths(raiz).episodio(slug), { recursive: true });
  writeFileSync(arquivo(slug, raiz), JSON.stringify(g, null, 2) + "\n");
  return g;
}

/**
 * Você escolheu um formato diferente do sugerido: isso vira uma SUGESTÃO de regra na Memória (você aceita, edita ou recusa).
 * As regras aceitas entram nos pedidos de sugestão seguintes, e é assim que o sistema aprende o seu jeito.
 */
export function registrarEscolhaDeFormato(slug: string, sugestao: SugestaoFormato, escolhido: "retrato" | "paisagem" | null, raiz = process.cwd()) {
  if (!escolhido || escolhido === sugestao.formato) return null;
  const demonstracoes = sugestao.blocos.filter((b) => b.layout !== "camera").length;
  const texto = escolhido === "paisagem"
    ? "Prefira o formato paisagem (câmera de um lado, conteúdo do outro) quando o vídeo explicar algo que dá para mostrar."
    : "Prefira o retrato, mesmo quando houver conteúdo para mostrar: use o conteúdo como B-roll curto sobre a câmera.";
  return adicionarSugestao({ texto, categoria: "outro", episodio: slug, evidencia: `No episódio ${slug} a sugestão era ${sugestao.formato}${demonstracoes ? ` (com ${demonstracoes} bloco(s) de conteúdo)` : ""} e você escolheu ${escolhido}.` }, raiz);
}

/** Layout de cada bloco no vídeo final: só vale se a pessoa escolheu paisagem; sem escolha, todos "camera". */
export function layoutsDoEpisodio(slug: string, raiz = process.cwd()): Record<string, LayoutDeVideo> {
  const f = lerFormato(slug, raiz);
  if (f?.escolhido !== "paisagem") return {};
  return Object.fromEntries(f.sugestao.blocos.map((b) => [b.bloco, b.layout]));
}

/** Você mudou o layout de um bloco (só em paisagem; gancho e CTA ficam só com a câmera). */
export function definirLayoutDoBloco(slug: string, bloco: string, layout: LayoutDeVideo, raiz = process.cwd()): FormatoDoEpisodio {
  const atual = lerFormato(slug, raiz);
  if (!atual) throw new Error("Peça a sugestão de formato antes.");
  const alvo = atual.sugestao.blocos.find((b) => b.bloco === bloco);
  if (!alvo) throw new Error(`Bloco desconhecido: ${bloco}`);
  const erro = layoutPermitido(bloco, layout, atual.escolhido ?? "retrato");
  if (erro) throw new Error(erro);
  const novo = { ...atual, sugestao: { ...atual.sugestao, blocos: atual.sugestao.blocos.map((b) => (b.bloco === bloco ? { ...b, layout, motivo: "Escolha sua." } : b)) } };
  writeFileSync(arquivo(slug, raiz), JSON.stringify(novo, null, 2) + "\n");
  return novo;
}

/** O que a tela do formato mostra: sugestão, escolha, layouts e o conteúdo disponível. */
export interface ResumoDoFormato {
  efetivo: "retrato" | "paisagem";
  escolhido: "retrato" | "paisagem" | null;
  sugestao: SugestaoFormato | null;
  origem: "claude" | "regras" | null;
  telas: string[];
  brolls: number;
}
export function resumoDoFormato(slug: string, raiz = process.cwd()): ResumoDoFormato {
  const f = lerFormato(slug, raiz);
  const ep = lerEpisodio(slug, raiz);
  let telas: string[] = [];
  try { if (ep.bruto) telas = [...telasDoBruto(ep.bruto, listarBrutos(ep.bruto)).values()].map((t) => t.split("/").pop()!); } catch { /* sem pasta */ }
  return { efetivo: f?.escolhido ?? "retrato", escolhido: f?.escolhido ?? null, sugestao: f?.sugestao ?? null, origem: f?.origem ?? null, telas, brolls: arquivosDeBroll(slug, raiz).length };
}
