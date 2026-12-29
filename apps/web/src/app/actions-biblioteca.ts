"use server";
import { revalidatePath } from "next/cache";
import { adicionarLinkComPrevia, atualizarPrevia, colarLink, ehPastaEditavel, excluirItem, removerLink, salvarMetaItem, type MetaItem } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string; aviso?: string };
const rodar = (fn: () => void): R => {
  try {
    fn();
    revalidatePath("/biblioteca");
    return {};
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
};

export async function salvarAnotacao(pasta: string, caminho: string, dados: Partial<MetaItem>): Promise<R> {
  return rodar(() => {
    if (!ehPastaEditavel(pasta)) throw new Error("Pasta somente leitura.");
    salvarMetaItem(pasta, caminho, dados, RAIZ);
  });
}
export async function excluirArquivo(pasta: string, caminho: string): Promise<R> {
  return rodar(() => {
    if (!ehPastaEditavel(pasta)) throw new Error("Pasta somente leitura.");
    excluirItem(pasta, caminho, RAIZ);
  });
}
async function comAviso(fn: () => Promise<{ aviso?: string }>): Promise<R> {
  try {
    const r = await fn();
    revalidatePath("/biblioteca");
    return { aviso: r.aviso };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Guarda o link e busca título/miniatura (Instagram, YouTube, Pinterest…). */
export async function adicionarLinkAction(dados: Partial<MetaItem> & { url: string }): Promise<R> {
  return comAviso(() => adicionarLinkComPrevia(dados, RAIZ));
}
export async function atualizarPreviaAction(id: string): Promise<R> {
  return comAviso(() => atualizarPrevia(id, RAIZ));
}
/** Colar um link em qualquer aba: arquivo direto é baixado; página/rede social vira link de referência. */
export async function colarLinkAction(pasta: string, url: string): Promise<R> {
  return comAviso(async () => {
    const r = await colarLink(pasta, url, RAIZ);
    return r.tipo === "link" ? { aviso: r.aviso } : {};
  });
}
export async function removerLinkAction(id: string): Promise<R> {
  return rodar(() => removerLink(id, RAIZ));
}
