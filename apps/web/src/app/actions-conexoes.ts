"use server";
import { revalidatePath } from "next/cache";
import { adicionarConexao, atualizarConexao, excluirConexao, parsearChaveValor, testarConexao, type EtapaConexao } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string };
function msg(e: unknown): string {
  let m = e instanceof Error ? e.message : String(e);
  try {
    const j = JSON.parse(m) as { message: string }[];
    if (Array.isArray(j) && j[0]?.message) m = j[0].message;
  } catch {
    /* mensagem simples */
  }
  return m;
}
async function rodar(fn: () => unknown): Promise<R> {
  try {
    await fn();
    revalidatePath("/conexoes");
    return {};
  } catch (e) {
    return { erro: msg(e) };
  }
}

export async function adicionarConexaoAction(d: { nome: string; tipo: "stdio" | "http"; comando: string; args: string; env: string; url: string; headers: string }): Promise<R> {
  return rodar(() =>
    adicionarConexao(
      {
        nome: d.nome,
        tipo: d.tipo,
        comando: d.tipo === "stdio" ? d.comando : undefined,
        args: d.tipo === "stdio" ? d.args.split("\n").map((a) => a.trim()).filter(Boolean) : [],
        env: d.tipo === "stdio" ? parsearChaveValor(d.env) : {},
        url: d.tipo === "http" ? d.url : undefined,
        headers: d.tipo === "http" ? parsearChaveValor(d.headers) : {},
        etapas: ["plano"],
      },
      RAIZ,
    ),
  );
}
/** Executa o comando (stdio) ou abre a conexão (http) e lista as ferramentas. Não chama nenhuma ferramenta. */
export async function testarConexaoAction(id: string): Promise<R> {
  return rodar(() => testarConexao(id, RAIZ));
}
export async function atualizarConexaoAction(id: string, m: { ativa?: boolean; etapas?: EtapaConexao[]; permitidas?: string[] }): Promise<R> {
  return rodar(() => atualizarConexao(id, m, RAIZ));
}
export async function excluirConexaoAction(id: string): Promise<R> {
  return rodar(() => excluirConexao(id, RAIZ));
}
