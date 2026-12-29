"use server";
import { join, relative, resolve } from "node:path";
import { criarCarrosselPorExemplo, exportarCarrossel, lerCarrossel, lerEstilo, mudarCarrossel, salvarCarrossel, workspacePaths, type Carrossel } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R<T> = { erro: string } | T;
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
type Pronto = { c: Carrossel; cores: ReturnType<typeof lerEstilo>["cores"] };
const pronto = (c: Carrossel): Pronto => ({ c, cores: lerEstilo(RAIZ).cores });

export async function criarCarrosselAction(f: { assunto: string; exemplos: string[]; estiloId: string }): Promise<R<Pronto>> {
  try {
    const base = join(workspacePaths(RAIZ).raiz, "referencias");
    const exemplos = f.exemplos.map((x) => resolve(x));
    if (exemplos.some((x) => relative(base, x).startsWith(".."))) return { erro: "Envie os exemplos de novo." };
    return pronto(await criarCarrosselPorExemplo({ assunto: f.assunto, exemplos, estiloId: f.estiloId || undefined }, RAIZ));
  } catch (e) {
    return { erro: msg(e) };
  }
}

export async function abrirCarrosselAction(slug: string): Promise<R<Pronto>> {
  try {
    return pronto(lerCarrossel(slug, RAIZ));
  } catch (e) {
    return { erro: msg(e) };
  }
}

export async function mudarCarrosselAction(slug: string, pedido: string): Promise<R<Pronto>> {
  try {
    return pronto(await mudarCarrossel(slug, pedido, RAIZ));
  } catch (e) {
    return { erro: msg(e) };
  }
}

export async function trocarGanchoAction(slug: string, gancho: string): Promise<R<Pronto>> {
  try {
    const c = lerCarrossel(slug, RAIZ);
    if (!c.ganchos?.includes(gancho)) return { erro: "Gancho não encontrado." };
    return pronto(salvarCarrossel({ ...c, slides: c.slides.map((s, i) => (i === 0 ? { ...s, titulo: gancho } : s)) }, RAIZ));
  } catch (e) {
    return { erro: msg(e) };
  }
}

export async function baixarCarrosselAction(slug: string): Promise<R<{ arquivos: string[] }>> {
  try {
    const r = exportarCarrossel(lerCarrossel(slug, RAIZ), RAIZ);
    return { arquivos: [r.pdf, ...r.png].map((f) => f.split(/[\\/]/).pop()!) };
  } catch (e) {
    return { erro: msg(e) };
  }
}
