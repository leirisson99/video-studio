import { z } from "zod";

export const CAMERAS_DO_PLANO = ["normal", "perto", "aproximar", "afastar", "impacto", "abertura"] as const;
export type Camera = (typeof CAMERAS_DO_PLANO)[number];
export const SONS_DO_PLANO = ["nenhum", "pop", "whoosh", "clique", "ding", "subida", "batida"] as const;

/** Montagem "tipografia mista": cada bloco é um momento do plano de edição (texto, câmera, transição e som). */
export const BlocoDeTextoSchema = z.object({
  posicao: z.enum(["baixo", "centro", "topo"]),
  camera: z.enum(CAMERAS_DO_PLANO).default("normal"),
  transicao: z.enum(["nenhuma", "wipe", "glitch"]).default("nenhuma"),
  som: z.enum(SONS_DO_PLANO).default("nenhum"),
  /** O texto passa por trás da pessoa. */
  atras: z.boolean(),
  /** `t` em segundos do vídeo já cortado; papel: s apoio, m frase, k palavra-chave. */
  linhas: z.array(z.object({ t: z.number(), texto: z.string(), papel: z.enum(["s", "m", "k"]) })),
});
export type BlocoDeTexto = z.infer<typeof BlocoDeTextoSchema>;

export const TipografiaSchema = z.object({
  montagem: z.enum(["padrao", "tipografia"]).default("padrao"),
  /** "original" ou uma cor: a troca de fundo é sempre escolha da pessoa. */
  fundo: z.string().regex(/^(original|#[0-9a-fA-F]{6})$/).default("original"),
  observacoes: z.string().default(""),
  /** Impressão digital dos cortes de que os blocos saíram. */
  cortes: z.string().optional(),
  blocos: z.array(BlocoDeTextoSchema).default([]),
});
export type Tipografia = z.infer<typeof TipografiaSchema>;

/** Preferências de render aprendidas com o feedback; valem para todos os episódios. */
export const AjustesSchema = z.object({
  escala: z.number().min(0.7).max(1.3).default(1),
  posicao: z.enum(["auto", "acima", "baixo"]).default("auto"),
  escurecer: z.number().min(0).max(1).default(0.2),
  /** Degradê da palavra-chave. */
  destaque: z.tuple([z.string().regex(/^#[0-9a-fA-F]{6}$/), z.string().regex(/^#[0-9a-fA-F]{6}$/)]).default(["#ffe100", "#ff8a00"]),
});
export type Ajustes = z.infer<typeof AjustesSchema>;
