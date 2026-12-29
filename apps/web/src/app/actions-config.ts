"use server";
import { revalidatePath } from "next/cache";
import { restaurarEstilo, salvarEstilo, type Estilo } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string };

export async function salvarConfigAction(mudanca: { legendas: Partial<Estilo["legendas"]>; telas: Partial<Estilo["telas"]>; video: Partial<Estilo["video"]>; cores: Partial<Estilo["cores"]>; audio: Partial<Estilo["audio"]> }): Promise<R> {
  try {
    salvarEstilo(mudanca, RAIZ);
    revalidatePath("/configuracoes");
    return {};
  } catch {
    return { erro: "Algum valor está fora do permitido. Confira os campos." };
  }
}

export async function restaurarConfigAction(): Promise<R> {
  try {
    restaurarEstilo(RAIZ);
    revalidatePath("/configuracoes");
    return {};
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
