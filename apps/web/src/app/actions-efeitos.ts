"use server";
import { revalidatePath } from "next/cache";
import { adicionarEfeito, aceitarSugestaoDeEfeito, ajustarEfeito, excluirEfeito, recusarSugestaoDeEfeito, restaurarEfeito, type CategoriaEfeito } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string };
function rodar(fn: () => unknown): R {
  try {
    fn();
    revalidatePath("/efeitos");
    return {};
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

export async function ajustarEfeitoAction(id: string, mudanca: { ativo?: boolean; valores?: Record<string, number> }): Promise<R> {
  return rodar(() => ajustarEfeito(id, mudanca, RAIZ));
}
export async function restaurarEfeitoAction(id: string): Promise<R> {
  return rodar(() => restaurarEfeito(id, RAIZ));
}
export async function excluirEfeitoAction(id: string): Promise<R> {
  return rodar(() => excluirEfeito(id, RAIZ));
}
export async function criarEfeitoAction(d: { nome: string; categoria: CategoriaEfeito; descricao: string; uso: string }): Promise<R> {
  return rodar(() => adicionarEfeito({ ...d, nome: d.nome.trim(), parametros: [], previa: "generico" }, RAIZ));
}
export async function aceitarSugestaoEfeitoAction(id: string): Promise<R> {
  return rodar(() => aceitarSugestaoDeEfeito(id, RAIZ));
}
export async function recusarSugestaoEfeitoAction(id: string): Promise<R> {
  return rodar(() => recusarSugestaoDeEfeito(id, RAIZ));
}
