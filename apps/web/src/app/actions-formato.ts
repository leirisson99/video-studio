"use server";
import { revalidatePath } from "next/cache";
import { definirLayoutDoBloco, escolherFormato, lerFormato, sugerirFormato, type LayoutDeVideo } from "@videos-studio/core";
import { iniciarTarefa } from "@/lib/tarefas";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string; aviso?: string };
async function rodar(slug: string, fn: () => Promise<R | void> | R | void): Promise<R> {
  try {
    const r = (await fn()) ?? {};
    revalidatePath(`/episodio/${slug}`);
    return r;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Pede ao Claude a sugestão de formato e de layout por bloco (cerca de US$ 0,03). Não muda o vídeo. */
export async function sugerirFormatoAction(slug: string): Promise<R> {
  return rodar(slug, async () => {
    const f = await sugerirFormato(slug, RAIZ);
    return { aviso: f.origem === "claude" ? "Sugestão do Claude pronta." : "O Claude não respondeu: usei as regras simples." };
  });
}

/** A escolha é sua. Sem sugestão ainda, gera a das regras (sem custo) para ter os blocos. */
export async function escolherFormatoAction(slug: string, formato: "retrato" | "paisagem" | null): Promise<R> {
  return rodar(slug, async () => {
    if (!lerFormato(slug, RAIZ)) await sugerirFormato(slug, RAIZ, { semClaude: true });
    escolherFormato(slug, formato, RAIZ);
  });
}

export async function layoutDoBlocoAction(slug: string, bloco: string, layout: LayoutDeVideo): Promise<R> {
  return rodar(slug, () => { definirLayoutDoBloco(slug, bloco, layout, RAIZ); });
}

/** Refaz o projeto no formato escolhido (cortes, textos, capa) e a prévia. O render final continua sendo seu, depois do checkpoint. */
export async function aplicarFormatoAction(slug: string): Promise<R> {
  return rodar(slug, () => {
    iniciarTarefa(slug, "aplicar-formato", [`pnpm videos projeto ${slug}`, `pnpm videos capa ${slug}`, `pnpm videos renderizar ${slug} --rascunho`, `pnpm videos relatorio ${slug}`]);
  });
}
