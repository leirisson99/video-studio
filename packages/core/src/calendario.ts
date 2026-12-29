import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { PostSchema, agoraLocal, type NovoPost, type Post } from "./calendario-meta.js";

export * from "./calendario-meta.js";

const ArquivoSchema = z.object({ posts: z.array(PostSchema).default([]) });
const arquivo = (raiz: string) => join(raiz, "workspace", "calendario", "calendario.json");

function ler(raiz: string): Post[] {
  const f = arquivo(raiz);
  if (!existsSync(f)) return [];
  try {
    return ArquivoSchema.parse(JSON.parse(readFileSync(f, "utf8"))).posts;
  } catch {
    throw new Error("O arquivo workspace/calendario/calendario.json está inválido. Corrija ou apague para recomeçar.");
  }
}

function gravar(posts: Post[], raiz: string) {
  const f = arquivo(raiz);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f + ".tmp", JSON.stringify({ posts }, null, 2) + "\n");
  renameSync(f + ".tmp", f);
}

export function listarPosts(raiz = process.cwd()): Post[] {
  return ler(raiz).sort((a, b) => a.quando.localeCompare(b.quando));
}

export function adicionarPost(novo: NovoPost, raiz = process.cwd()): Post {
  const agora = new Date().toISOString();
  const post = PostSchema.parse({ ...novo, id: randomUUID().slice(0, 8), criadoEm: agora, atualizadoEm: agora });
  gravar([...ler(raiz), post], raiz);
  return post;
}

export function editarPost(id: string, mudanca: Partial<NovoPost>, raiz = process.cwd()): Post {
  const posts = ler(raiz);
  const i = posts.findIndex((p) => p.id === id);
  if (i < 0) throw new Error("Post não encontrado.");
  const { postadoEm: _, ...base } = posts[i];
  const novo = PostSchema.parse({ ...base, ...mudanca, atualizadoEm: new Date().toISOString(), postadoEm: mudanca.status === "postado" ? posts[i].postadoEm ?? new Date().toISOString() : mudanca.status ? undefined : posts[i].postadoEm });
  posts[i] = novo;
  gravar(posts, raiz);
  return novo;
}

/** Marca como postado. Isto é uma anotação sua: o Videos Studio não publica nada sozinho. */
export function marcarPostado(id: string, raiz = process.cwd()): Post {
  return editarPost(id, { status: "postado" }, raiz);
}

/** Move o post para workspace/lixeira/calendario/. */
export function excluirPost(id: string, raiz = process.cwd()): void {
  const posts = ler(raiz);
  const p = posts.find((x) => x.id === id);
  if (!p) throw new Error("Post não encontrado.");
  gravar(posts.filter((x) => x.id !== id), raiz);
  const lix = join(raiz, "workspace", "lixeira", "calendario", `${id}-${Date.now()}.json`);
  mkdirSync(dirname(lix), { recursive: true });
  writeFileSync(lix, JSON.stringify(p, null, 2) + "\n");
}

export const proximosPosts = (raiz = process.cwd(), agora = agoraLocal()) => listarPosts(raiz).filter((p) => p.status === "agendado" && p.quando >= agora);
