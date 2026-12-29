"use server";
import { revalidatePath } from "next/cache";
import { aceitarSugestao, adicionarRegra, aprenderDoEpisodio, editarRegra, excluirRegra, exportarMemoria, importarMemoria, recusarSugestao } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string; aviso?: string };
async function rodar(fn: () => Promise<R | void> | R | void): Promise<R> {
  try {
    const r = (await fn()) ?? {};
    revalidatePath("/memoria");
    return r;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

export async function adicionarRegraAction(texto: string, categoria: string): Promise<R> {
  return rodar(() => void adicionarRegra({ texto, categoria }, RAIZ));
}
export async function editarRegraAction(id: string, mud: { texto?: string; categoria?: string; ativa?: boolean }): Promise<R> {
  return rodar(() => void editarRegra(id, mud, RAIZ));
}
export async function excluirRegraAction(id: string): Promise<R> {
  return rodar(() => excluirRegra(id, RAIZ));
}
export async function aceitarSugestaoAction(id: string, texto: string): Promise<R> {
  return rodar(() => void aceitarSugestao(id, texto, RAIZ));
}
export async function recusarSugestaoAction(id: string): Promise<R> {
  return rodar(() => recusarSugestao(id, RAIZ));
}
/** O Claude compara o plano dele com o aprovado e sugere regras. Nada entra na memória sem a pessoa aceitar. */
export async function aprenderAction(slug: string, forcar: boolean): Promise<R> {
  return rodar(async () => {
    const r = await aprenderDoEpisodio(slug, { raiz: RAIZ, forcar });
    if (!r.sugestoes.length) return { aviso: r.motivo ?? "Nenhuma sugestão." };
    return { aviso: `${r.sugestoes.length} sugestão(ões) abaixo, para você decidir.` };
  });
}
export async function exportarMemoriaAction(): Promise<string> {
  return exportarMemoria(RAIZ);
}
export async function importarMemoriaAction(json: string): Promise<R> {
  return rodar(() => ({ aviso: `${importarMemoria(json, RAIZ)} regra(s) importada(s).` }));
}
