"use server";
import { conversarComRoteirista, lerConversaRoteiro, listarConversasRoteiro, novaConversaRoteiro, resumoDoRoteiro, salvarRoteiroDaConversa, type ConversaRoteiro, type ResumoConversa, type ResumoDoRoteiro } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

export type ConversaComResumo = ConversaRoteiro & { resumo: ResumoDoRoteiro | null };
type Res = ConversaComResumo | { erro: string };
const com = (c: ConversaRoteiro): ConversaComResumo => ({ ...c, resumo: resumoDoRoteiro(c.roteiro) });
const msg = (e: unknown) => ({ erro: e instanceof Error ? e.message : String(e) });

export async function listarConversasAction(): Promise<ResumoConversa[]> {
  return listarConversasRoteiro(RAIZ);
}

export async function novaConversaAction(): Promise<ConversaComResumo> {
  return com(novaConversaRoteiro(RAIZ));
}

export async function carregarConversaRoteiroAction(id: string): Promise<ConversaComResumo | null> {
  const c = lerConversaRoteiro(id, RAIZ);
  return c ? com(c) : null;
}

/** Um turno do chat. `texto` null = o roteirista abre a conversa. */
export async function conversarRoteiristaAction(id: string, texto: string | null): Promise<Res> {
  try {
    return com(await conversarComRoteirista(id, texto, RAIZ));
  } catch (e) {
    return msg(e);
  }
}

export async function salvarRoteiroAction(id: string): Promise<{ arquivo: string; resumo: ResumoDoRoteiro } | { erro: string }> {
  try {
    return salvarRoteiroDaConversa(id, RAIZ);
  } catch (e) {
    return msg(e);
  }
}
