import { z } from "zod";

/** Configuração de cada usuário. Fica em workspace/perfil.json. */
export const PerfilSchema = z.object({
  nome: z.string().min(1),
  idioma: z.string().default("pt-BR"),
  plataformas: z.array(z.enum(["reels", "shorts", "tiktok", "linkedin"])).default(["reels", "shorts"]),
  /** Pasta onde ficam os roteiros (ex.: um vault do Obsidian). Opcional. */
  pastaRoteiros: z.string().optional(),
  /** Motor de IA. "claude-code" usa o login do próprio usuário. */
  motor: z.enum(["claude-code", "api"]).default("claude-code"),
  /** Geração de imagens via Codex/OpenAI exige plano próprio. */
  codexImages: z.boolean().default(false),
  loudnessLufs: z.number().default(-14),
  /** Termos que você usa e o Whisper erra (siglas, nomes, jargão). */
  vocabulario: z.array(z.string()).default([]),
});
export type Perfil = z.infer<typeof PerfilSchema>;

export const ETAPAS = [
  "transcricao",
  "alinhamento",
  "plano",
  "legendas",
  "projeto",
  "capa",
  "previa",
  "aprovacao",
  "render",
  "relatorio",
] as const;
export type Etapa = (typeof ETAPAS)[number];

export const StatusSchema = z.enum(["pendente", "em_andamento", "concluida", "erro"]);

export const CorteSchema = z.object({ arquivo: z.string().optional(), inicio: z.number().nonnegative(), fim: z.number().positive() });
export type Corte = z.infer<typeof CorteSchema>;

export const BlocoPlanoSchema = z.object({
  nome: z.string(),
  /** Bloco sem gravação ou com [colchetes] no roteiro: é pulado e vai para o relatório. */
  pulado: z.boolean().default(false),
  motivoPulo: z.string().optional(),
  /** Arquivo(s) bruto(s) escolhido(s) e por quê. */
  take: z.string().optional(),
  motivoTake: z.string().optional(),
  /** Trechos do bruto que ficam, em segundos, na ordem de montagem. */
  cortes: z.array(CorteSchema).default([]),
  /** Texto da tela (do roteiro) e o instante do bruto em que entra. */
  tela: z.array(z.object({ texto: z.string(), arquivo: z.string().optional(), entraEm: z.number().nonnegative() })).default([]),
  /** O que foi removido por erro/repetição, com a transcrição do trecho. */
  descartes: z.array(z.object({ texto: z.string(), motivo: z.string() })).default([]),
  /** Duração do bloco depois dos cortes. */
  duracao: z.number().nonnegative().default(0),
  /** Tempo-alvo do roteiro. */
  alvo: z.object({ inicio: z.number(), fim: z.number() }).optional(),
});
export type BlocoPlano = z.infer<typeof BlocoPlanoSchema>;

/** Estado de um episódio. Fica em workspace/saida/<slug>/episodio.json. */
export const EpisodioSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use minúsculas e hífens"),
  titulo: z.string().optional(),
  roteiro: z.string().optional(),
  bruto: z.string().optional(),
  // episódios antigos não têm as etapas novas: completa com "pendente"
  etapas: z.preprocess(
    (v) => ({ ...Object.fromEntries(ETAPAS.map((e) => [e, "pendente"])), ...(typeof v === "object" && v ? v : {}) }),
    z.record(z.enum(ETAPAS), StatusSchema),
  ) as z.ZodType<Record<Etapa, z.infer<typeof StatusSchema>>, z.ZodTypeDef, unknown>,
  plano: z.array(BlocoPlanoSchema).default([]),
  aprovadoEm: z.string().datetime().optional(),
  /** O que cada etapa fez de fato (modelos, versões, custos): alimenta o relatório. */
  execucao: z
    .object({
      transcricao: z.object({ modelo: z.string(), glossario: z.string().optional(), arquivos: z.number() }).optional(),
      plano: z.object({ custoUsd: z.number(), em: z.string(), roteiroHash: z.string().optional() }).optional(),
      projeto: z
        .object({ hyperframes: z.string(), duracao: z.number(), cortes: z.number(), loudnessAntes: z.number(), loudnessDepois: z.number() })
        .optional(),
      capa: z.object({ tempo: z.number(), escolhidoPor: z.enum(["claude", "manual", "automatico"]), motivo: z.string().optional(), custoUsd: z.number().optional() }).optional(),
    })
    .default({}),
  /** Impressão digital do plano no momento da aprovação: se o plano mudar, a aprovação deixa de valer. */
  planoAprovadoHash: z.string().optional(),
  criadoEm: z.string().datetime(),
});
export type Episodio = z.infer<typeof EpisodioSchema>;
