"use server";
import { revalidatePath } from "next/cache";
import { basename } from "node:path";
import { pedirEdicao, instrucoesDoBriefing, prepararOperacoes, instrucoesDeMemoria, instrucoesDeSkills, type Operacao, ajustarCorte, aprovarPlano, desfazerEdicao, dividirCorte, editarComHistorico, refazerEdicao, lerEpisodio, removerCorte, revogarAprovacao, salvarEpisodio } from "@videos-studio/core";
import { lerTranscricoes, montarDadosTimeline } from "@/lib/linhaDoTempo";
import { iniciarTarefa } from "@/lib/tarefas";
import { RAIZ } from "@/lib/workspace";
import { iniciarRender } from "@/lib/render";

export async function aprovar(slug: string) {
  salvarEpisodio(aprovarPlano(lerEpisodio(slug, RAIZ)), RAIZ);
  revalidatePath(`/episodio/${slug}`);
  revalidatePath("/");
}

export async function revogar(slug: string) {
  salvarEpisodio(revogarAprovacao(lerEpisodio(slug, RAIZ)), RAIZ);
  revalidatePath(`/episodio/${slug}`);
  revalidatePath("/");
}

export async function renderizarFinal(slug: string) {
  iniciarRender(slug);
  revalidatePath(`/episodio/${slug}`);
}

type Resultado = { erro?: string };

function editar(slug: string, rotulo: string, fn: (plano: ReturnType<typeof lerEpisodio>["plano"], duracaoArquivo?: number) => ReturnType<typeof lerEpisodio>["plano"], arquivo?: string): Resultado {
  try {
    const ep = lerEpisodio(slug, RAIZ);
    const t = arquivo ? lerTranscricoes(slug).find((x) => basename(x.arquivo) === arquivo) : undefined;
    salvarEpisodio(editarComHistorico(ep, fn(ep.plano, t?.duracao), rotulo, RAIZ), RAIZ);
    revalidatePath(`/episodio/${slug}`);
    return {};
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

export async function ajustarTrecho(slug: string, bloco: string, indice: number, arquivo: string, inicio: number, fim: number): Promise<Resultado> {
  return editar(slug, `ajustar ${bloco} · trecho ${indice + 1}`, (p, dur) => ajustarCorte(p, bloco, indice, { inicio, fim }, dur), arquivo);
}
export async function removerTrecho(slug: string, bloco: string, indice: number): Promise<Resultado> {
  return editar(slug, `remover ${bloco} · trecho ${indice + 1}`, (p) => removerCorte(p, bloco, indice));
}
export async function dividirTrecho(slug: string, bloco: string, indice: number, t: number): Promise<Resultado> {
  return editar(slug, `dividir ${bloco} · trecho ${indice + 1}`, (p) => dividirCorte(p, bloco, indice, t));
}

/** Refaz legendas, projeto e prévia depois de edições nos cortes. */
export async function aplicarEdicoes(slug: string) {
  iniciarTarefa(slug, "aplicar-edicoes", [`pnpm videos legendas ${slug}`, `pnpm videos projeto ${slug}`, `pnpm videos renderizar ${slug} --rascunho`, `pnpm videos relatorio ${slug}`]);
  revalidatePath(`/episodio/${slug}`);
}

function mudarHistorico(slug: string, fn: typeof desfazerEdicao): Resultado {
  try {
    salvarEpisodio(fn(lerEpisodio(slug, RAIZ), RAIZ), RAIZ);
    revalidatePath(`/episodio/${slug}`);
    return {};
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
export async function desfazerEdicaoDeCortes(slug: string): Promise<Resultado> {
  return mudarHistorico(slug, desfazerEdicao);
}
export async function refazerEdicaoDeCortes(slug: string): Promise<Resultado> {
  return mudarHistorico(slug, refazerEdicao);
}

export interface PropostaDeEdicao { resumo: string; operacoes: Operacao[]; descartadas: { operacao: Operacao; motivo: string }[]; custoUsd?: number }

/** Pergunta ao Claude quais mudanças de corte o pedido exige. Não grava nada: a tela executa depois que a pessoa aceitar. */
export async function pedirEdicaoAction(slug: string, pedido: string): Promise<PropostaDeEdicao | { erro: string }> {
  try {
    const ep = lerEpisodio(slug, RAIZ);
    const dados = montarDadosTimeline(ep);
    const trechos = dados.blocos.flatMap((b) =>
      b.cortes.map((c) => ({ bloco: b.nome, trecho: c.indice + 1, arquivo: c.arquivo, inicio: c.origemInicio, fim: c.origemFim, palavras: c.palavras.filter((w) => w.f > c.origemInicio - 0.02 && w.i < c.origemFim + 0.02) })),
    );
    const r = await pedirEdicao(pedido, trechos, { instrucoes: instrucoesDeMemoria("plano", RAIZ) + instrucoesDoBriefing(slug, RAIZ) + instrucoesDeSkills("plano", RAIZ) });
    const transcricoes = lerTranscricoes(slug);
    const prep = prepararOperacoes(ep.plano, r.operacoes, (arq) => transcricoes.find((t) => basename(t.arquivo) === basename(arq))?.duracao);
    return { resumo: r.resumo, operacoes: prep.validas, descartadas: prep.descartadas, custoUsd: r.custoUsd };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
