"use server";
import { revalidatePath } from "next/cache";
import { gerarVisualDoEstilo, sugerirEfeitosDoEstilo, ativarEstilo, criarEstiloDeReferencia, excluirEstilo, resolverItem } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string; aviso?: string };
async function rodar(fn: () => Promise<R | void> | R | void): Promise<R> {
  try {
    const r = (await fn()) ?? {};
    revalidatePath("/estilos");
    return r;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Mede um vídeo da pasta Referências. Só essa pasta é aceita. */
export async function medirEstiloAction(caminho: string, nome: string, descrever: boolean): Promise<R> {
  return rodar(async () => {
    const arquivo = resolverItem("referencias", caminho, RAIZ);
    const p = await criarEstiloDeReferencia({ arquivo, nome, descrever }, RAIZ);
    if (descrever && !p.descricao) return { aviso: "Medido, mas o Claude não conseguiu descrever o vídeo. Ficaram só as medidas." };
  });
}
export async function ativarEstiloAction(id: string | null): Promise<R> {
  return rodar(() => void ativarEstilo(id, RAIZ));
}
export async function excluirEstiloAction(id: string): Promise<R> {
  return rodar(() => excluirEstilo(id, RAIZ));
}

/** Pede ao Claude ideias de efeito vistas nessa referência. Chama o Claude (centavos de dólar). */
export async function sugerirEfeitosAction(id: string): Promise<R & { total?: number }> {
  try {
    const r = await sugerirEfeitosDoEstilo(id, { raiz: RAIZ });
    revalidatePath("/efeitos");
    return { total: r.sugestoes.length, aviso: r.motivo };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Pede ao Claude como o estilo muda o visual dos episódios (legendas, texto da tela, destaque, efeitos). */
export async function gerarVisualAction(id: string): Promise<R> {
  return rodar(async () => void (await gerarVisualDoEstilo(id, RAIZ)));
}
