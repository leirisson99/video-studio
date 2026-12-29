import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import { textoDoSlide } from "./carrossel-ia.js";
import { CarrosselSchema, type AcaoTexto, FORMATOS, htmlPdf, htmlSlide, SlideSchema, type Carrossel, type Formato, type OpcoesHtml } from "./carrossel.js";
import { ESTILO_PADRAO, lerEstilo } from "./estilo.js";
import { pedirJson } from "./motor.js";
import { instrucoesDeSkills } from "./skills.js";
import { instrucoesDeMemoria } from "./memoria.js";
import { workspacePaths } from "./workspace.js";

export const PASTA_FONTES = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts");
export const FONTE_800 = "montserrat-latin-800-normal.woff2";
export const FONTE_800_EXT = "montserrat-latin-ext-800-normal.woff2";

export function carrosselPaths(slug: string, raiz = process.cwd()) {
  const dir = join(workspacePaths(raiz).raiz, "carrosseis", slug);
  return { dir, manifesto: join(dir, "carrossel.json"), saida: join(dir, "saida"), imagens: join(workspacePaths(raiz).raiz, "imagens") };
}

export function lerCarrossel(slug: string, raiz = process.cwd()): Carrossel {
  const { manifesto } = carrosselPaths(slug, raiz);
  if (!existsSync(manifesto)) throw new Error(`Carrossel não encontrado: ${slug}`);
  return CarrosselSchema.parse(JSON.parse(readFileSync(manifesto, "utf8")));
}

export function salvarCarrossel(c: Carrossel, raiz = process.cwd()): Carrossel {
  const salvo = CarrosselSchema.parse({ ...c, atualizadoEm: new Date().toISOString() });
  const { dir, manifesto } = carrosselPaths(salvo.slug, raiz);
  mkdirSync(dir, { recursive: true });
  writeFileSync(manifesto, JSON.stringify(salvo, null, 2) + "\n");
  return salvo;
}

export function criarCarrossel(slug: string, extra: Partial<Carrossel> = {}, raiz = process.cwd()): Carrossel {
  if (existsSync(carrosselPaths(slug, raiz).manifesto)) throw new Error(`Carrossel já existe: ${slug}`);
  const agora = new Date().toISOString();
  return salvarCarrossel(CarrosselSchema.parse({ slug, criadoEm: agora, atualizadoEm: agora, ...extra }), raiz);
}

export function listarCarrosseis(raiz = process.cwd()): Carrossel[] {
  const base = join(workspacePaths(raiz).raiz, "carrosseis");
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((s) => existsSync(join(base, s, "carrossel.json")))
    .map((s) => lerCarrossel(s, raiz))
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
}

/** Imagem da biblioteca (workspace/imagens) como caminho absoluto, só se estiver dentro dessa pasta. */
export function caminhoDaImagem(rel: string, raiz = process.cwd()): string | undefined {
  const base = resolve(carrosselPaths("x", raiz).imagens);
  const abs = resolve(base, rel);
  return relative(base, abs).startsWith("..") || !existsSync(abs) ? undefined : abs;
}

export function opcoesParaArquivos(raiz = process.cwd()): OpcoesHtml {
  return {
    fonte800: pathToFileURL(join(PASTA_FONTES, FONTE_800)).href,
    fonte800Ext: pathToFileURL(join(PASTA_FONTES, FONTE_800_EXT)).href,
    urlDaImagem: (rel) => {
      const abs = caminhoDaImagem(rel, raiz);
      return abs ? pathToFileURL(abs).href : "";
    },
    estilo: lerEstilo(raiz) ?? ESTILO_PADRAO,
  };
}

/** Chrome para tirar as fotos dos slides: variável, cache do hyperframes ou instalado no sistema. */
export function localizarChrome(): string | undefined {
  const env = process.env.VIDEOS_CHROME;
  if (env && existsSync(env)) return env;
  const base = join(homedir(), ".cache", "hyperframes", "chrome", "chrome-headless-shell");
  if (existsSync(base)) {
    for (const v of readdirSync(base).sort().reverse()) {
      for (const sub of readdirSync(join(base, v))) {
        const exe = join(base, v, sub, process.platform === "win32" ? "chrome-headless-shell.exe" : "chrome-headless-shell");
        if (existsSync(exe)) return exe;
      }
    }
  }
  for (const nome of ["google-chrome", "chromium", "chromium-browser", "chrome"]) {
    const w = spawnSync(process.platform === "win32" ? "where" : "which", [nome], { encoding: "utf8" });
    if (w.status === 0 && w.stdout.trim()) return w.stdout.split("\n")[0].trim();
  }
  return undefined;
}

export interface ResultadoExportacao { png: string[]; pdf: string }

const CHROME_ARGS = ["--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=1", "--allow-file-access-from-files", "--virtual-time-budget=3000"];

/** Exporta slide-01.png… e o PDF em `<carrossel>/saida/`. Refaz tudo: a pasta de saída é recriada. */
export function exportarCarrossel(c: Carrossel, raiz = process.cwd()): ResultadoExportacao {
  if (!c.slides.length) throw new Error("O carrossel não tem slides.");
  const chrome = localizarChrome();
  if (!chrome) throw new Error("Chrome não encontrado. Rode `npx hyperframes browser ensure` ou defina VIDEOS_CHROME.");
  const p = carrosselPaths(c.slug, raiz);
  rmSync(p.saida, { recursive: true, force: true });
  const tmp = join(p.dir, ".html");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(p.saida, { recursive: true });
  mkdirSync(tmp, { recursive: true });
  const o = opcoesParaArquivos(raiz);
  const { largura, altura } = FORMATOS[c.formato];

  const png: string[] = [];
  c.slides.forEach((_, i) => {
    const n = String(i + 1).padStart(2, "0");
    const html = join(tmp, `slide-${n}.html`);
    const saida = join(p.saida, `slide-${n}.png`);
    writeFileSync(html, htmlSlide(c, i, o));
    const r = spawnSync(chrome, [...CHROME_ARGS, `--window-size=${largura},${altura}`, `--screenshot=${saida}`, pathToFileURL(html).href], { encoding: "utf8", timeout: 60_000 });
    if (!existsSync(saida)) throw new Error(`Falhou ao exportar o slide ${i + 1}:\n${(r.stderr || r.stdout || "").slice(-400)}`);
    png.push(saida);
  });

  const htmlTodos = join(tmp, "todos.html");
  const pdf = join(p.saida, `${c.slug}.pdf`);
  writeFileSync(htmlTodos, htmlPdf(c, o));
  const r = spawnSync(chrome, [...CHROME_ARGS, "--no-pdf-header-footer", `--print-to-pdf=${pdf}`, pathToFileURL(htmlTodos).href], { encoding: "utf8", timeout: 90_000 });
  if (!existsSync(pdf)) throw new Error(`Falhou ao gerar o PDF:\n${(r.stderr || r.stdout || "").slice(-400)}`);
  rmSync(tmp, { recursive: true, force: true });
  return { png, pdf };
}

const RascunhoSchema = z.object({
  titulo: z.string(),
  slides: z.array(
    z.object({
      tipo: z.enum(["capa", "conteudo", "lista", "cta"]),
      titulo: z.string(),
      texto: z.string(),
      itens: z.array(z.string()),
      destaque: z.string(),
    }),
  ),
});

export function promptDoRascunho(e: { roteiro?: string; tema?: string; slides: number; formato: Formato }): string {
  const material = e.roteiro
    ? `ROTEIRO (a única fonte de conteúdo; ignore trechos entre [colchetes], são lacunas):\n"""\n${e.roteiro}\n"""`
    : `TEMA (a única fonte de conteúdo): ${e.tema}`;
  return `Monte o rascunho de um carrossel de Instagram/LinkedIn em português do Brasil (pt-BR), com ${e.slides} slides, formato ${e.formato}.

${material}

Regras (obrigatórias):
- Use SOMENTE o que está no material. Não invente números, estatísticas, nomes, empresas, citações, resultados nem promessas.
- O 1º slide é do tipo "capa": um gancho curto e forte (título até ~50 caracteres) e, se ajudar, um subtítulo em "texto".
- O último é do tipo "cta" e só convida a continuar/seguir/comentar, sem prometer o que o material não diz; "destaque" é o texto do botão (curto).
- No meio, "conteudo" (um título curto + "texto" de 1–2 frases) ou "lista" (título + 2 a 5 "itens" curtos).
- Frases curtas, tom direto de quem fala em primeira pessoa quando o roteiro for em primeira pessoa. Sem emojis, sem hashtags.
- Para destacar uma palavra, envolva com **duas estrelas** (no máximo uma palavra ou expressão curta por título).
- Campos que não se aplicam ao tipo ficam como string vazia ("") ou lista vazia ([]).

Responda só com o JSON pedido.`;
}

/** Rascunho dos slides pelo Claude. O usuário revisa e edita: é um ponto de partida, não o texto final. */
export async function rascunhoDoCarrossel(e: { roteiro?: string; tema?: string; slides?: number; formato?: Formato }, opts: { modelo?: string; instrucoes?: string } = {}) {
  if (!e.roteiro && !e.tema) throw new Error("Informe um roteiro ou um tema.");
  const slides = Math.min(Math.max(e.slides ?? 7, 3), 12);
  const r = await pedirJson(promptDoRascunho({ roteiro: e.roteiro, tema: e.tema, slides, formato: e.formato ?? "4:5" }), RascunhoSchema, { modelo: opts.modelo, instrucoes: opts.instrucoes, etapa: "carrossel", timeoutMs: 180_000 });
  if (r.dados.slides.length < 2) throw new Error("O Claude devolveu slides de menos. Tente de novo.");
  return { titulo: r.dados.titulo, slides: r.dados.slides, custoUsd: r.custoUsd };
}

/** "Meu Tema!" → "meu-tema" (com sufixo se já existir). */
export function slugDeCarrossel(texto: string, raiz = process.cwd()): string {
  const base =
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/, "") || "carrossel";
  let slug = base;
  for (let n = 2; existsSync(carrosselPaths(slug, raiz).manifesto); n++) slug = `${base}-${n}`;
  return slug;
}

export interface NovoCarrosselEntrada {
  titulo?: string;
  tema?: string;
  /** Caminho de um .md/.txt com o roteiro. */
  roteiro?: string;
  /** "branco" cria capa + conteúdo + chamada final vazios; "rascunho" pede os slides ao Claude. */
  modo: "branco" | "rascunho";
  slides?: number;
  formato?: Formato;
  modelo?: string;
}

/** Cria um carrossel novo (em branco ou com rascunho do Claude). Usado pela interface e pelo terminal. */
export async function criarCarrosselNovo(e: NovoCarrosselEntrada, raiz = process.cwd()): Promise<Carrossel> {
  const tema = e.tema?.trim() || undefined;
  const titulo = e.titulo?.trim() || tema || "Novo carrossel";
  const formato = e.formato ?? "4:5";
  const slug = slugDeCarrossel(titulo, raiz);
  if (e.modo === "branco") {
    return criarCarrossel(slug, { titulo, formato, slides: (["capa", "conteudo", "cta"] as const).map((tipo) => SlideSchema.parse({ tipo })) }, raiz);
  }
  let roteiro: string | undefined;
  const caminho = e.roteiro?.trim();
  if (caminho) {
    if (![".md", ".txt"].includes(extname(caminho).toLowerCase()) || !existsSync(caminho)) throw new Error("Roteiro não encontrado (use o caminho de um .md ou .txt).");
    roteiro = readFileSync(caminho, "utf8");
  }
  if (!roteiro && !tema) throw new Error("Para gerar o rascunho, informe um tema ou o caminho de um roteiro.");
  const r = await rascunhoDoCarrossel({ roteiro, tema, slides: e.slides, formato }, { modelo: e.modelo, instrucoes: instrucoesDeMemoria("carrossel", raiz) + instrucoesDeSkills("carrossel", raiz) });
  return criarCarrossel(
    slug,
    { titulo: e.titulo?.trim() || r.titulo, formato, slides: r.slides.map((s) => SlideSchema.parse(s)), origem: { roteiro: caminho || undefined, tema, custoUsd: r.custoUsd } },
    raiz,
  );
}

/** Texto de um slide pelo Claude, com as skills e a memória do editor ligadas para o carrossel. */
export async function gerarTextoDoSlide(c: Carrossel, indice: number, acao: AcaoTexto, pedido: string | undefined, raiz = process.cwd(), modelo?: string) {
  return textoDoSlide(c, indice, acao, pedido, { modelo, instrucoes: instrucoesDeMemoria("carrossel", raiz) + instrucoesDeSkills("carrossel", raiz) });
}
