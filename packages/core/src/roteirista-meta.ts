import { z } from "zod";
import { MensagemSchema } from "./videomaker-meta.js";

/** Cada turno: uma fala do Roteirista e, quando já dá para escrever, o roteiro completo em Markdown. */
export const RespostaRoteiristaSchema = z.object({ mensagem: z.string(), roteiro: z.string().nullable() });
export type RespostaRoteirista = z.infer<typeof RespostaRoteiristaSchema>;

export const ConversaRoteiroSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  mensagens: z.array(MensagemSchema),
  /** Último roteiro proposto (Markdown no formato da série). */
  roteiro: z.string().nullable(),
  /** Caminho do .md salvo no projeto, depois que a pessoa salva. */
  arquivo: z.string().nullable(),
  atualizadoEm: z.string(),
});
export type ConversaRoteiro = z.infer<typeof ConversaRoteiroSchema>;

export interface ResumoConversa { id: string; titulo: string; atualizadoEm: string; temRoteiro: boolean }
export interface ResumoDoRoteiro { titulo: string | null; blocos: number; segundos: number; incompletos: number }
