import { z } from "zod";

/** Etapas em que o Claude é consultado e que aceitam skills. */
export const ETAPAS_SKILL = ["plano", "capa", "carrossel"] as const;
export type EtapaSkill = (typeof ETAPAS_SKILL)[number];
export const ROTULO_ETAPA: Record<EtapaSkill, string> = {
  plano: "Plano de cortes",
  capa: "Escolha da capa",
  carrossel: "Rascunho de carrossel",
};

export const MAX_SKILL_CHARS = 30_000;
export const MAX_TOTAL_CHARS = 60_000;

export const SkillSchema = z.object({
  id: z.string(),
  nome: z.string(),
  descricao: z.string().default(""),
  etapas: z.array(z.enum(ETAPAS_SKILL)).default([...ETAPAS_SKILL]),
  /** Começa desligada: o usuário lê o conteúdo antes de ligar. */
  ativa: z.boolean().default(false),
  criadaEm: z.string(),
  avisos: z.array(z.string()).default([]),
  /** Link de onde veio (GitHub), quando instalada por link. */
  origem: z.string().default(""),
  /** Explicação em português simples do que a skill faz (da lista recomendada ou gerada pelo Claude a pedido). */
  explicacao: z.string().default(""),
});
export type Skill = z.infer<typeof SkillSchema>;

/** Separa o cabeçalho `---` (name, description) do corpo. Só lê pares simples "chave: valor". */
export function lerSkillMarkdown(texto: string): { nome?: string; descricao?: string; corpo: string } {
  const limpo = texto.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const m = limpo.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  let cab: Record<string, string> = {};
  let corpo = limpo;
  if (m) {
    corpo = m[2];
    for (const linha of m[1].split("\n")) {
      const kv = linha.match(/^([A-Za-z_-]+):\s*(.*)$/);
      if (kv) cab[kv[1].toLowerCase()] = kv[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  const titulo = corpo.match(/^#\s+(.+)$/m)?.[1]?.trim();
  return { nome: cab.name || titulo, descricao: cab.description, corpo: corpo.trim() };
}

/** O que o sistema NÃO consegue fazer com a skill: só o texto vai para o Claude. */
export function avisosDaSkill(texto: string): string[] {
  const a: string[] = [];
  if (/^allowed-tools:/im.test(texto) || /\bscripts\/[\w./-]+/.test(texto) || /```(?:bash|sh|shell)\b/.test(texto))
    a.push("Essa skill parece usar ferramentas ou scripts. Aqui só o texto dela é lido pelo Claude; nada é executado.");
  if (/\b(codex|openai|dall-?e)\b/i.test(texto)) a.push("Cita serviços de imagem externos, que o sistema não usa.");
  return a;
}

export const slugDeSkill = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "skill";

