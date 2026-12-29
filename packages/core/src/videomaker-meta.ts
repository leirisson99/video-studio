import { z } from "zod";
import { VisualSchema } from "./estilo-visual-meta.js";

export const MensagemSchema = z.object({ papel: z.enum(["claude", "voce"]), texto: z.string() });
export type Mensagem = z.infer<typeof MensagemSchema>;

/** O que o videomaker entendeu do vídeo. Só vira ajuste visual depois que a pessoa aceita. */
export const BriefingSchema = z.object({
  objetivo: z.string(),
  publico: z.string().nullable(),
  tom: z.string().nullable(),
  ritmo: z.enum(["calmo", "medio", "rapido"]).nullable(),
  /** Pedidos que o sistema ainda não sabe aplicar sozinho (ex.: outra fonte). Ficam como orientação. */
  observacoes: z.array(z.string()),
  visual: VisualSchema,
});
export type Briefing = z.infer<typeof BriefingSchema>;

/** Resposta de cada turno: uma fala e, quando já dá para resumir, o briefing. */
export const RespostaSchema = z.object({ mensagem: z.string(), briefing: BriefingSchema.nullable() });
export type Resposta = z.infer<typeof RespostaSchema>;

export const ConversaSchema = z.object({
  mensagens: z.array(MensagemSchema),
  briefing: BriefingSchema.nullable(),
  aceito: z.boolean(),
});
export type Conversa = z.infer<typeof ConversaSchema>;

export const ROTULO_RITMO = { calmo: "calmo", medio: "médio", rapido: "rápido" } as const;

/** Texto curto do briefing aceito, para guiar o plano de cortes e as edições pedidas. */
export function textoDoBriefing(b: Briefing): string {
  return [
    `- Objetivo do vídeo: ${b.objetivo}`,
    b.publico ? `- Público: ${b.publico}` : "",
    b.tom ? `- Tom: ${b.tom}` : "",
    b.ritmo ? `- Ritmo desejado: ${ROTULO_RITMO[b.ritmo]}` : "",
    ...b.observacoes.map((o) => `- Observação: ${o}`),
  ].filter(Boolean).join("\n");
}
