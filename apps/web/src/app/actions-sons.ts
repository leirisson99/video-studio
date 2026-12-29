"use server";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { revalidatePath } from "next/cache";
import { adicionarCue, editarCue, lerEpisodio, removerCue, sugerirCues, type FonteDeSom } from "@videos-studio/core";
import { iniciarTarefa } from "@/lib/tarefas";
import { paths, RAIZ } from "@/lib/workspace";

type R = { erro?: string; aviso?: string };
function rodar(slug: string, fn: () => R | void): R {
  try {
    const r = fn() ?? {};
    revalidatePath(`/episodio/${slug}`);
    return r;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

export async function sugerirSonsAction(slug: string): Promise<R> {
  return rodar(slug, () => {
    const novos = sugerirCues(lerEpisodio(slug, RAIZ), RAIZ);
    return { aviso: novos.length ? `${novos.length} efeito(s) sugerido(s).` : "Nada novo para sugerir: já há efeitos perto de cada ponto." };
  });
}
export async function adicionarSomAction(slug: string, tempo: number, fonte: FonteDeSom, volumeDb: number): Promise<R> {
  return rodar(slug, () => void adicionarCue(slug, { tempo, fonte, volumeDb }, RAIZ));
}
export async function editarSomAction(slug: string, id: string, mud: { tempo?: number; volumeDb?: number }): Promise<R> {
  return rodar(slug, () => void editarCue(slug, id, mud, RAIZ));
}
export async function removerSomAction(slug: string, id: string): Promise<R> {
  return rodar(slug, () => removerCue(slug, id, RAIZ));
}
/** Mistura os efeitos na prévia (e no final, se já existir), sem renderizar de novo. */
export async function aplicarSonsAction(slug: string) {
  const dir = paths().episodio(slug);
  const cmds = [`pnpm videos sons aplicar ${slug}`];
  if (existsSync(join(dir, `${slug}-final.mp4`))) cmds.push(`pnpm videos sons aplicar ${slug} --final`);
  cmds.push(`pnpm videos relatorio ${slug}`);
  iniciarTarefa(slug, "aplicar-sons", cmds);
  revalidatePath(`/episodio/${slug}`);
}

/** Recorta a pessoa (minutos, no computador), remonta o projeto e renderiza a prévia. */
export async function recortarPessoaAction(slug: string) {
  iniciarTarefa(slug, "recortar-pessoa", [`pnpm videos recortar ${slug}`, `pnpm videos renderizar ${slug} --rascunho`, `pnpm videos relatorio ${slug}`]);
  revalidatePath(`/episodio/${slug}`);
}
