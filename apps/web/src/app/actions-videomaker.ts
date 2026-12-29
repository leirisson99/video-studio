"use server";
import { revalidatePath } from "next/cache";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { aceitarBriefing, conversarComVideomaker, lerConversa, parseRoteiro, recomecarConversa, slugDoRoteiro, type Conversa } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type Res = Conversa | { erro: string };
const msg = (e: unknown) => ({ erro: e instanceof Error ? e.message : String(e) });

/** `roteiro` = modo rascunho: o episódio ainda não existe (tela de Novo episódio). */
const slugDe = (roteiro: string) => {
  const r = resolve(roteiro.trim());
  if (!existsSync(r)) throw new Error("Escolha o roteiro primeiro.");
  return { r, slug: slugDoRoteiro(basename(r), parseRoteiro(readFileSync(r, "utf8")).titulo, basename(dirname(r))).toLowerCase() };
};

export async function carregarConversaAction(slug: string, roteiro?: string): Promise<Conversa> {
  try {
    if (roteiro) return lerConversa(slugDe(roteiro).slug, RAIZ, true);
  } catch {
    return { mensagens: [], briefing: null, aceito: false };
  }
  return lerConversa(slug, RAIZ);
}

/** Um turno da entrevista. `texto` vazio = o videomaker abre a conversa (cerca de US$ 0,02 por turno). */
export async function conversarAction(slug: string, texto: string | null, roteiro?: string): Promise<Res> {
  try {
    if (roteiro) { const d = slugDe(roteiro); return await conversarComVideomaker(d.slug, texto, RAIZ, { roteiro: d.r }); }
    return await conversarComVideomaker(slug, texto, RAIZ);
  } catch (e) {
    return msg(e);
  }
}

/** A pessoa aceitou o briefing: o visual dele vale só para este episódio. */
export async function aceitarBriefingAction(slug: string, roteiro?: string): Promise<Res> {
  try {
    if (roteiro) return aceitarBriefing(slugDe(roteiro).slug, RAIZ, true);
    const c = aceitarBriefing(slug, RAIZ);
    revalidatePath(`/episodio/${slug}`);
    return c;
  } catch (e) {
    return msg(e);
  }
}

export async function recomecarConversaAction(slug: string, roteiro?: string): Promise<Conversa> {
  if (roteiro) { const d = slugDe(roteiro); recomecarConversa(d.slug, RAIZ, true); return lerConversa(d.slug, RAIZ, true); }
  recomecarConversa(slug, RAIZ);
  return lerConversa(slug, RAIZ);
}
