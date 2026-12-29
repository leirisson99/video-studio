"use server";
import { revalidatePath } from "next/cache";
import { adicionarSkill, descobrirSkills, instalarSkillsDoGithub, type ResultadoBusca, atualizarSkill, excluirSkill, lerSkillMarkdown, lerTextoDaSkill, instalarRecomendada, explicarSkill, type EtapaSkill } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string; aviso?: string };
function rodar<T extends object>(fn: () => T): (T & R) | R {
  try {
    const r = fn();
    revalidatePath("/skills");
    return r;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

export async function adicionarSkillAction(conteudo: string, nome?: string): Promise<R> {
  return rodar(() => {
    const s = adicionarSkill({ conteudo, nome }, RAIZ);
    return { aviso: s.avisos[0] };
  });
}
export async function alternarSkillAction(id: string, ativa: boolean): Promise<R> {
  return rodar(() => {
    atualizarSkill(id, { ativa }, RAIZ);
    return {};
  });
}
export async function etapasSkillAction(id: string, etapas: EtapaSkill[]): Promise<R> {
  return rodar(() => {
    atualizarSkill(id, { etapas }, RAIZ);
    return {};
  });
}
export async function excluirSkillAction(id: string): Promise<R> {
  return rodar(() => {
    excluirSkill(id, RAIZ);
    return {};
  });
}
/** Texto que o Claude vai ler (sem o cabeçalho), para o usuário conferir antes de ligar. */
export async function lerSkillAction(id: string): Promise<{ texto: string } | { erro: string }> {
  try {
    return { texto: lerSkillMarkdown(lerTextoDaSkill(id, RAIZ)).corpo };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Procura SKILL.md num link do GitHub (repositório, pasta ou arquivo). Nada é instalado ainda. */
export async function buscarSkillsGithubAction(link: string): Promise<{ resultado: ResultadoBusca } | { erro: string }> {
  try {
    return { resultado: await descobrirSkills(link) };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
/** Baixa só o texto das skills escolhidas. Entram desligadas. */
export async function instalarSkillsGithubAction(escolhidas: { rawUrl: string; arquivosExtras?: number }[]): Promise<{ instaladas: number; falhas: string[] } | { erro: string }> {
  try {
    const r = await instalarSkillsDoGithub(escolhidas, RAIZ);
    revalidatePath("/skills");
    return { instaladas: r.instaladas.length, falhas: r.falhas.map((f) => f.erro) };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

export async function instalarRecomendadaAction(id: string): Promise<R> {
  try {
    await instalarRecomendada(id, RAIZ);
    revalidatePath("/skills");
    return {};
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Pede ao Claude uma explicação simples do que a skill faz e guarda. */
export async function explicarSkillAction(id: string): Promise<{ explicacao: string } | { erro: string }> {
  try {
    const explicacao = await explicarSkill(id, RAIZ);
    revalidatePath("/skills");
    return { explicacao };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
