"use server";
import { revalidatePath } from "next/cache";
import { adicionarPost, editarPost, excluirPost, marcarPostado, planejarCalendario, PedidoPlanoSchema, type NovoPost, type PedidoPlano, type PlanoSaneado, type PostProposto } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string };
function rodar(fn: () => unknown): R {
  try {
    fn();
    revalidatePath("/calendario");
    return {};
  } catch (e) {
    // erros do zod chegam como JSON com a mensagem em português
    let msg = e instanceof Error ? e.message : String(e);
    try {
      const j = JSON.parse(msg) as { message: string }[];
      if (Array.isArray(j) && j[0]?.message) msg = j[0].message;
    } catch {
      /* mensagem simples */
    }
    return { erro: msg };
  }
}

export async function salvarPostAction(id: string | null, dados: NovoPost): Promise<R> {
  return rodar(() => (id ? editarPost(id, dados, RAIZ) : adicionarPost(dados, RAIZ)));
}
export async function marcarPostadoAction(id: string): Promise<R> {
  return rodar(() => marcarPostado(id, RAIZ));
}
export async function excluirPostAction(id: string): Promise<R> {
  return rodar(() => excluirPost(id, RAIZ));
}

/** Pede ao Claude um plano de postagens. Só propõe: nada é gravado (cerca de US$ 0,03). */
export async function planejarCalendarioAction(pedido: PedidoPlano): Promise<PlanoSaneado | { erro: string }> {
  try {
    return await planejarCalendario(PedidoPlanoSchema.parse(pedido), RAIZ);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Grava os posts que a pessoa escolheu do plano, como RASCUNHO (ela decide quando marcar como agendado). */
export async function adicionarPlanoAction(posts: PostProposto[]): Promise<R & { n?: number }> {
  const r = rodar(() => {
    for (const p of posts) adicionarPost({ titulo: p.titulo, origem: p.origem ?? undefined, canais: p.canais, quando: p.quando, legenda: p.legenda, status: "rascunho", notas: p.motivo }, RAIZ);
  });
  return r.erro ? r : { n: posts.length };
}
