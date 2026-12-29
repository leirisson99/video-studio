"use server";
import { revalidatePath } from "next/cache";
import { criarGuiaDetalhado, lerEpisodio, lerTipografia, registrarFeedback, salvarEpisodio, salvarTipografia } from "@videos-studio/core";
import { iniciarTarefa, statusTarefa } from "@/lib/tarefas";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string };
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Salva a escolha de montagem e refaz a prévia. O render final continua passando pela aprovação. */
export async function aplicarMontagemAction(slug: string, escolha: { montagem: "padrao" | "tipografia"; fundo: string; observacoes: string }, refazerTextos: boolean): Promise<R> {
  try {
    const ep = lerEpisodio(slug, RAIZ); // valida o slug
    if (statusTarefa(ep.slug, "tipografia").rodando) return { erro: "A prévia ainda está sendo gerada." };
    salvarTipografia(ep.slug, { ...escolha, observacoes: escolha.observacoes.slice(0, 4000) }, RAIZ);
    // o que já foi renderizado era da montagem anterior
    ep.etapas.previa = ep.etapas.render = "pendente";
    salvarEpisodio(ep, RAIZ);
    iniciarTarefa(ep.slug, "tipografia", [
      ...(refazerTextos && escolha.montagem === "tipografia" ? [`pnpm videos blocos ${ep.slug}`] : []),
      `pnpm videos renderizar ${ep.slug} --rascunho`,
      `pnpm videos relatorio ${ep.slug}`,
    ]);
    revalidatePath(`/episodio/${ep.slug}`);
    return {};
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

/** Chama o Claude para escrever o guia detalhado do estilo (usa o plano da pessoa). */
export async function criarGuiaAction(id: string): Promise<R> {
  try {
    await criarGuiaDetalhado(id, RAIZ);
    revalidatePath("/estilos");
    return {};
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

/** Guarda o feedback na memória; a próxima prévia já usa. */
export async function feedbackAction(slug: string, texto: string): Promise<R & { resumo?: string }> {
  try {
    const a = await registrarFeedback(slug, texto, RAIZ);
    if (a.regras.length && lerTipografia(slug, RAIZ).montagem === "tipografia") salvarTipografia(slug, { cortes: undefined }, RAIZ);
    revalidatePath(`/episodio/${slug}`);
    revalidatePath("/memoria");
    const partes = [
      ...a.regras.map((r) => `Nova regra: ${r}`),
      ...a.desativadas.map((r) => `Regra desligada: ${r}`),
      ...Object.entries(a.ajustes).map(([k, v]) => `Ajuste: ${k} = ${v}`),
      ...(a.naoAtendido ? [`Não consigo atender sozinho: ${a.naoAtendido}`] : []),
    ];
    return { resumo: partes.join("\n") || "Nada novo para aprender com esse texto." };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}
