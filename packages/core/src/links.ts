import { lookup as dnsLookup } from "node:dns/promises";
import { createWriteStream, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { basename, extname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { adicionarLink, destinoDeUpload, ehPastaEditavel, lerMeta, salvarMeta, urlValida, type LinkReferencia, type MetaItem, type PastaEditavel } from "./biblioteca.js";
import { workspacePaths } from "./workspace.js";

export const PLATAFORMAS = ["instagram", "youtube", "pinterest", "tiktok", "linkedin", "x", "vimeo", "outro"] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

const DOMINIOS: [Plataforma, RegExp][] = [
  ["instagram", /(^|\.)instagram\.com$/],
  ["youtube", /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/],
  ["pinterest", /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/],
  ["tiktok", /(^|\.)tiktok\.com$/],
  ["linkedin", /(^|\.)linkedin\.com$/],
  ["x", /(^|\.)(x\.com|twitter\.com)$/],
  ["vimeo", /(^|\.)vimeo\.com$/],
];

export function detectarPlataforma(url: string): Plataforma {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return DOMINIOS.find(([, re]) => re.test(h))?.[0] ?? "outro";
  } catch {
    return "outro";
  }
}

const EXT_MIDIA = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".mov", ".webm", ".mkv"]);

/** Link que aponta direto para um arquivo de imagem/vídeo (termina em .jpg, .mp4…). */
export function ehMidiaDireta(url: string): boolean {
  try {
    return EXT_MIDIA.has(extname(new URL(url).pathname).toLowerCase());
  } catch {
    return false;
  }
}

/** Endereços que nunca devem ser buscados: o próprio computador e a rede interna. */
export function ipPrivado(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return ipPrivado(v.slice(7));
  if (isIP(v) === 6) return v === "::1" || v === "::" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
  const [a, b] = v.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

type Lookup = (host: string) => Promise<{ address: string }[]>;
type FetchFn = typeof fetch;
export interface OpcoesRede {
  fetchFn?: FetchFn;
  lookup?: Lookup;
  timeoutMs?: number;
}

const UA = "Mozilla/5.0 (compatible; videos-studio-link-preview)";
const resolverPadrao: Lookup = (h) => dnsLookup(h, { all: true });

async function destinoSeguro(url: string, lookup: Lookup) {
  const u = new URL(url);
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Só links http:// ou https://.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const enderecos = isIP(host) ? [{ address: host }] : await lookup(host);
  if (!enderecos.length || enderecos.some((e) => ipPrivado(e.address))) throw new Error("Esse endereço aponta para a rede local e não é buscado.");
}

/** GET que valida cada destino (inclusive redirecionamentos) e tem prazo. */
async function buscar(url: string, o: OpcoesRede, accept: string): Promise<{ res: Response; url: string }> {
  const f = o.fetchFn ?? fetch;
  const lookup = o.lookup ?? resolverPadrao;
  let atual = url;
  for (let salto = 0; salto < 5; salto++) {
    await destinoSeguro(atual, lookup);
    const res = await f(atual, { redirect: "manual", signal: AbortSignal.timeout(o.timeoutMs ?? 10_000), headers: { "user-agent": UA, accept, "accept-language": "pt-BR,pt;q=0.9,en;q=0.5" } });
    const prox = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && prox) {
      atual = new URL(prox, atual).href;
      continue;
    }
    return { res, url: atual };
  }
  throw new Error("Redirecionamentos demais.");
}

/** Lê o corpo até `max` bytes. `truncar`: para sem erro (basta o começo do HTML); senão, passar do limite é erro. */
async function lerCorpo(res: Response, max: number, truncar: boolean): Promise<Buffer> {
  const leitor = res.body?.getReader();
  if (!leitor) return Buffer.alloc(0);
  const partes: Buffer[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(Buffer.from(value));
    n += value.length;
    if (n > max) {
      await leitor.cancel();
      if (!truncar) throw new Error("Arquivo grande demais.");
      break;
    }
  }
  return Buffer.concat(partes);
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decodificar = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m)
    .trim();

export interface Metadados {
  titulo: string;
  descricao: string;
  imagem: string;
  site: string;
  autor: string;
}

/** Título, descrição e imagem de capa a partir das tags Open Graph / Twitter do HTML. */
export function extrairMetadadosHtml(html: string, base: string): Metadados {
  const meta = new Map<string, string>();
  for (const tag of html.slice(0, 400_000).match(/<meta\b[^>]*>/gi) ?? []) {
    const chave = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const valor = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    if (chave && valor && !meta.has(chave)) meta.set(chave, decodificar(valor[1] ?? valor[2] ?? ""));
  }
  const titulo = meta.get("og:title") ?? meta.get("twitter:title") ?? decodificar(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
  let imagem = meta.get("og:image") ?? meta.get("og:image:url") ?? meta.get("twitter:image") ?? "";
  try {
    if (imagem) imagem = new URL(imagem, base).href;
  } catch {
    imagem = "";
  }
  return { titulo, descricao: meta.get("og:description") ?? meta.get("description") ?? "", imagem, site: meta.get("og:site_name") ?? "", autor: meta.get("author") ?? meta.get("article:author") ?? "" };
}

/** Busca a prévia do link. YouTube usa o oEmbed público; o resto lê as tags da página. */
export async function buscarMetadados(url: string, o: OpcoesRede = {}): Promise<Metadados> {
  if (!urlValida(url)) throw new Error("Use um link http:// ou https:// válido.");
  if (detectarPlataforma(url) === "youtube") {
    const { res } = await buscar(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, o, "application/json");
    if (res.ok) {
      const j = JSON.parse((await lerCorpo(res, 200_000, true)).toString("utf8")) as { title?: string; author_name?: string; thumbnail_url?: string };
      return { titulo: j.title ?? "", descricao: "", imagem: j.thumbnail_url ?? "", site: "YouTube", autor: j.author_name ?? "" };
    }
  }
  const { res, url: final } = await buscar(url, o, "text/html,application/xhtml+xml");
  if (!res.ok) throw new Error(`O site respondeu ${res.status}: sem prévia (o link foi guardado mesmo assim).`);
  const tipo = res.headers.get("content-type") ?? "";
  if (!/html/i.test(tipo)) throw new Error("O link não é uma página: sem prévia.");
  return extrairMetadadosHtml((await lerCorpo(res, 1_500_000, true)).toString("utf8"), final);
}

const EXT_POR_TIPO: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };

/** Guarda a miniatura localmente (funciona sem internet e o link da rede social não precisa continuar no ar). */
export async function baixarMiniatura(urlImagem: string, id: string, raiz = process.cwd(), o: OpcoesRede = {}): Promise<string> {
  const { res } = await buscar(urlImagem, o, "image/*");
  const ext = EXT_POR_TIPO[(res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase()];
  if (!res.ok || !ext) throw new Error("A miniatura não é uma imagem.");
  const dir = join(workspacePaths(raiz).raiz, "referencias", ".miniaturas");
  mkdirSync(dir, { recursive: true });
  const corpo = await lerCorpo(res, 5 * 1024 * 1024, false);
  const nome = `${id}${ext}`;
  writeFileSync(join(dir, nome), corpo);
  return `.miniaturas/${nome}`;
}

/** Baixa um arquivo de imagem/vídeo a partir de um link direto para a pasta escolhida. */
export async function importarMidiaDireta(url: string, pasta: string, raiz = process.cwd(), o: OpcoesRede = {}): Promise<string> {
  if (!ehPastaEditavel(pasta)) throw new Error("Esta pasta não aceita envios.");
  if (!ehMidiaDireta(url)) throw new Error("O link não aponta direto para uma imagem ou vídeo (.jpg, .png, .mp4…).");
  const nomeUrl = decodeURIComponent(basename(new URL(url).pathname)) || "arquivo";
  const d = destinoDeUpload(pasta as PastaEditavel, nomeUrl, undefined, raiz);
  const { res } = await buscar(url, o, "image/*,video/*");
  if (!res.ok) throw new Error(`O servidor respondeu ${res.status}.`);
  const tipo = (res.headers.get("content-type") ?? "").toLowerCase();
  if (tipo && !/^(image|video)\//.test(tipo) && !tipo.startsWith("application/octet-stream")) throw new Error("O link não devolveu uma imagem ou vídeo.");
  const declarado = Number(res.headers.get("content-length")) || 0;
  if (declarado > d.maxBytes) throw new Error(`Arquivo grande demais (máximo ${d.maxBytes / 1024 / 1024} MB nesta pasta).`);
  if (!res.body) throw new Error("Resposta vazia.");
  let bytes = 0;
  const limitado = Readable.fromWeb(res.body as never).map((c: Buffer) => {
    bytes += c.length;
    if (bytes > d.maxBytes) throw new Error("Arquivo grande demais.");
    return c;
  });
  try {
    await pipeline(limitado, createWriteStream(d.abs));
  } catch (e) {
    rmSync(d.abs, { force: true });
    throw e instanceof Error ? e : new Error(String(e));
  }
  return d.caminho;
}


export interface ResultadoLink {
  link: LinkReferencia;
  /** Por que a prévia não veio (o link é guardado mesmo assim). */
  aviso?: string;
}

async function aplicarPrevia(id: string, url: string, raiz: string, o: OpcoesRede, titulo: string): Promise<string | undefined> {
  const m = lerMeta(raiz);
  const i = m.links.findIndex((l) => l.id === id);
  if (i < 0) return undefined;
  m.links[i].plataforma = detectarPlataforma(url);
  let aviso: string | undefined;
  try {
    const md = await buscarMetadados(url, o);
    if (!titulo.trim() && md.titulo) m.links[i].titulo = md.titulo.slice(0, 120);
    if (!m.links[i].autor && md.autor) m.links[i].autor = md.autor.slice(0, 80);
    if (md.imagem) {
      try {
        m.links[i].miniatura = await baixarMiniatura(md.imagem, id, raiz, o);
      } catch {
        aviso = "O título veio, mas a miniatura não pôde ser baixada.";
      }
    } else if (!md.titulo) aviso = "O site não informou título nem imagem (redes sociais costumam exigir login).";
    else aviso = "O site não informou uma imagem de capa.";
  } catch (e) {
    aviso = e instanceof Error ? e.message : String(e);
  }
  salvarMeta(m, raiz);
  return aviso;
}

/** Guarda o link e busca título/miniatura. Se a busca falhar, o link fica guardado, só sem prévia. */
export async function adicionarLinkComPrevia(dados: Partial<MetaItem> & { url: string }, raiz = process.cwd(), o: OpcoesRede = {}): Promise<ResultadoLink> {
  const criado = adicionarLink(dados, raiz);
  const aviso = await aplicarPrevia(criado.id, criado.url, raiz, o, dados.titulo ?? "");
  return { link: lerMeta(raiz).links.find((l) => l.id === criado.id) ?? criado, aviso };
}

/** Tenta de novo a prévia de um link já guardado (não troca o título que você escreveu). */
export async function atualizarPrevia(id: string, raiz = process.cwd(), o: OpcoesRede = {}): Promise<ResultadoLink> {
  const l = lerMeta(raiz).links.find((x) => x.id === id);
  if (!l) throw new Error("Link não encontrado.");
  const aviso = await aplicarPrevia(id, l.url, raiz, o, l.titulo);
  return { link: lerMeta(raiz).links.find((x) => x.id === id)!, aviso };
}

/** Colar um link em qualquer aba: arquivo direto → baixa para a pasta; link de rede/página → guarda como referência. */
export async function colarLink(pasta: string, url: string, raiz = process.cwd(), o: OpcoesRede = {}): Promise<{ tipo: "arquivo"; caminho: string } | ({ tipo: "link" } & ResultadoLink)> {
  const u = url.trim();
  if (!urlValida(u)) throw new Error("Cole um link http:// ou https:// válido.");
  if (ehMidiaDireta(u)) return { tipo: "arquivo", caminho: await importarMidiaDireta(u, pasta, raiz, o) };
  if (pasta !== "referencias") throw new Error("Esse link é de uma página ou rede social, não de um arquivo. Guarde-o na aba Referências.");
  return { tipo: "link", ...(await adicionarLinkComPrevia({ url: u }, raiz, o)) };
}
