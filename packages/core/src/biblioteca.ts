import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { workspacePaths } from "./workspace.js";

/** Pastas em que o usuário pode enviar, anotar e excluir. `bruto` é só leitura: o sistema nunca altera as gravações. */
export const PASTAS_EDITAVEIS = ["broll", "referencias", "imagens", "sons"] as const;
export type PastaEditavel = (typeof PASTAS_EDITAVEIS)[number];

const IMAGEM = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
const VIDEO = [".mp4", ".mov", ".webm", ".mkv"];
const AUDIO = [".mp3", ".wav", ".ogg", ".m4a"];

export const REGRAS_DE_UPLOAD: Record<PastaEditavel, { extensoes: string[]; maxMB: number }> = {
  imagens: { extensoes: IMAGEM, maxMB: 25 },
  sons: { extensoes: AUDIO, maxMB: 25 },
  referencias: { extensoes: [...VIDEO, ...IMAGEM, ".pdf"], maxMB: 500 },
  broll: { extensoes: [...VIDEO, ...IMAGEM], maxMB: 500 },
};

export const ehPastaEditavel = (p: string): p is PastaEditavel => (PASTAS_EDITAVEIS as readonly string[]).includes(p);

const MetaItemSchema = z.object({
  titulo: z.string().default(""),
  notas: z.string().default(""),
  tags: z.array(z.string()).default([]),
  /** De onde veio (link do post, créditos). */
  fonte: z.string().default(""),
});
export type MetaItem = z.infer<typeof MetaItemSchema>;

export const LinkSchema = MetaItemSchema.extend({
  id: z.string(),
  url: z.string().url(),
  criadoEm: z.string(),
  /** Rede de origem (instagram, youtube, pinterest…), detectada pelo endereço. */
  plataforma: z.string().default("outro"),
  /** Miniatura guardada localmente, relativa a workspace/referencias/. */
  miniatura: z.string().default(""),
  autor: z.string().default(""),
});
export type LinkReferencia = z.infer<typeof LinkSchema>;

const MetaSchema = z.object({ itens: z.record(MetaItemSchema).default({}), links: z.array(LinkSchema).default([]) });
export type MetaBiblioteca = z.infer<typeof MetaSchema>;

const arquivoMeta = (raiz: string) => join(workspacePaths(raiz).raiz, "biblioteca.json");
export const chaveDoItem = (pasta: string, caminho: string) => `${pasta}/${caminho}`;

export function lerMeta(raiz = process.cwd()): MetaBiblioteca {
  const f = arquivoMeta(raiz);
  if (!existsSync(f)) return MetaSchema.parse({});
  try {
    return MetaSchema.parse(JSON.parse(readFileSync(f, "utf8")));
  } catch {
    return MetaSchema.parse({});
  }
}

export function salvarMeta(m: MetaBiblioteca, raiz: string) {
  mkdirSync(workspacePaths(raiz).raiz, { recursive: true });
  writeFileSync(arquivoMeta(raiz), JSON.stringify(m, null, 2) + "\n");
}

export function normalizarTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase().replace(/^#/, "").replace(/\s+/g, "-")).filter(Boolean))].slice(0, 20);
}

function limpar(d: Partial<MetaItem>): MetaItem {
  return MetaItemSchema.parse({ titulo: (d.titulo ?? "").trim().slice(0, 120), notas: (d.notas ?? "").trim().slice(0, 2000), tags: normalizarTags(d.tags ?? []), fonte: (d.fonte ?? "").trim().slice(0, 300) });
}

/** Caminho absoluto de um item, só se estiver dentro da pasta (barra `..` e caminhos absolutos). */
export function resolverItem(pasta: string, caminho: string, raiz = process.cwd()): string {
  const base = resolve(workspacePaths(raiz).raiz, pasta);
  const abs = resolve(base, caminho);
  if (!caminho || relative(base, abs).startsWith("..") || relative(base, abs) === "") throw new Error("Caminho inválido.");
  return abs;
}

export function salvarMetaItem(pasta: PastaEditavel, caminho: string, dados: Partial<MetaItem>, raiz = process.cwd()): MetaItem {
  if (!existsSync(resolverItem(pasta, caminho, raiz))) throw new Error("Arquivo não encontrado.");
  const m = lerMeta(raiz);
  const novo = limpar(dados);
  const k = chaveDoItem(pasta, caminho);
  const vazio = !novo.titulo && !novo.notas && !novo.fonte && !novo.tags.length;
  if (vazio) delete m.itens[k];
  else m.itens[k] = novo;
  salvarMeta(m, raiz);
  return novo;
}

/** Nome livre de caracteres estranhos e sem colisão: "Meu Print (1).PNG" → "meu-print-1.png". */
export function nomeSeguro(nome: string, existe: (n: string) => boolean): string {
  const ext = extname(nome).toLowerCase();
  const base =
    nome
      .slice(0, nome.length - extname(nome).length)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "arquivo";
  let n = `${base}${ext}`;
  for (let i = 2; existe(n); i++) n = `${base}-${i}${ext}`;
  return n;
}

/** Valida um envio (pasta, extensão, tamanho declarado) e devolve onde gravar. */
export function destinoDeUpload(pasta: string, nomeOriginal: string, tamanho: number | undefined, raiz = process.cwd()): { abs: string; caminho: string; maxBytes: number } {
  if (!ehPastaEditavel(pasta)) throw new Error("Esta pasta não aceita envios.");
  const regra = REGRAS_DE_UPLOAD[pasta];
  const ext = extname(nomeOriginal).toLowerCase();
  if (!regra.extensoes.includes(ext)) throw new Error(`Formato não aceito em "${pasta}". Aceitos: ${regra.extensoes.join(", ")}.`);
  const maxBytes = regra.maxMB * 1024 * 1024;
  if (tamanho !== undefined && tamanho > maxBytes) throw new Error(`Arquivo grande demais (máximo ${regra.maxMB} MB em "${pasta}").`);
  const dir = join(workspacePaths(raiz).raiz, pasta, "enviados");
  mkdirSync(dir, { recursive: true });
  const nome = nomeSeguro(basename(nomeOriginal), (n) => existsSync(join(dir, n)));
  return { abs: join(dir, nome), caminho: `enviados/${nome}`, maxBytes };
}

/** "Excluir" move para workspace/lixeira/ (nada é apagado de vez) e tira as anotações do item. */
export function excluirItem(pasta: PastaEditavel, caminho: string, raiz = process.cwd()): string {
  const origem = resolverItem(pasta, caminho, raiz);
  if (!existsSync(origem) || !statSync(origem).isFile()) throw new Error("Arquivo não encontrado.");
  const destDir = join(workspacePaths(raiz).raiz, "lixeira", pasta);
  mkdirSync(destDir, { recursive: true });
  const destino = join(destDir, `${Date.now()}-${basename(origem)}`);
  renameSync(origem, destino);
  const m = lerMeta(raiz);
  delete m.itens[chaveDoItem(pasta, caminho)];
  salvarMeta(m, raiz);
  return destino;
}

export function urlValida(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function adicionarLink(dados: Partial<MetaItem> & { url: string }, raiz = process.cwd()): LinkReferencia {
  const url = dados.url.trim();
  if (!urlValida(url)) throw new Error("Use um link http:// ou https:// válido.");
  const m = lerMeta(raiz);
  const link = LinkSchema.parse({ ...limpar(dados), id: randomUUID().slice(0, 8), url, criadoEm: new Date().toISOString() });
  m.links.unshift(link);
  salvarMeta(m, raiz);
  return link;
}

export function atualizarLink(id: string, dados: Partial<MetaItem> & { url?: string }, raiz = process.cwd()): LinkReferencia {
  const m = lerMeta(raiz);
  const i = m.links.findIndex((l) => l.id === id);
  if (i < 0) throw new Error("Link não encontrado.");
  const url = (dados.url ?? m.links[i].url).trim();
  if (!urlValida(url)) throw new Error("Use um link http:// ou https:// válido.");
  m.links[i] = { ...m.links[i], ...limpar({ ...m.links[i], ...dados }), url };
  salvarMeta(m, raiz);
  return m.links[i];
}

export function removerLink(id: string, raiz = process.cwd()) {
  const m = lerMeta(raiz);
  if (!m.links.some((l) => l.id === id)) throw new Error("Link não encontrado.");
  m.links = m.links.filter((l) => l.id !== id);
  salvarMeta(m, raiz);
}

/** O arquivo ficou em `dirname(caminho)`; útil para mostrar "enviados/" no rótulo. */
export const pastaDoCaminho = (caminho: string) => dirname(caminho);
