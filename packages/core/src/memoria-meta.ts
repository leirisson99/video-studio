import { z } from "zod";

export const CATEGORIAS = ["ritmo", "gancho", "cortes", "texto", "legendas", "som", "outro"] as const;
export type Categoria = (typeof CATEGORIAS)[number];
export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  ritmo: "Ritmo",
  gancho: "Gancho",
  cortes: "Cortes e falas",
  texto: "Texto na tela",
  legendas: "Legendas",
  som: "Som",
  outro: "Outro",
};

export const MAX_REGRA = 300;

export const RegraSchema = z.object({
  id: z.string(),
  texto: z.string().max(MAX_REGRA),
  categoria: z.enum(CATEGORIAS).default("outro"),
  ativa: z.boolean().default(true),
  origem: z.enum(["manual", "aprendida"]).default("manual"),
  /** episódio de onde veio, quando aprendida */
  episodio: z.string().optional(),
  evidencia: z.string().optional(),
  criadaEm: z.string(),
});
export type Regra = z.infer<typeof RegraSchema>;

/** Regra proposta pelo Claude depois de comparar o plano dele com o que a pessoa aprovou. Só vira regra se a pessoa aceitar. */
export const SugestaoSchema = z.object({
  id: z.string(),
  texto: z.string().max(MAX_REGRA),
  categoria: z.enum(CATEGORIAS).default("outro"),
  episodio: z.string(),
  evidencia: z.string().default(""),
  criadaEm: z.string(),
});
export type Sugestao = z.infer<typeof SugestaoSchema>;

export const MemoriaSchema = z.object({
  regras: z.array(RegraSchema).default([]),
  sugestoes: z.array(SugestaoSchema).default([]),
  /** episódios de que já se tirou sugestões */
  aprendidos: z.array(z.string()).default([]),
});
export type Memoria = z.infer<typeof MemoriaSchema>;
