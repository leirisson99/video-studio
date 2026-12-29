import { z } from "zod";
import { cortarIntervalo, removerCorte } from "./edicao.js";
import type { BlocoPlano } from "./schemas.js";

/** O que o Claude pode propor para os cortes. Só isto: não mexe em texto, legendas, estilo nem aprovação. */
export const OperacaoSchema = z.object({
  tipo: z.enum(["cortar", "remover"]),
  bloco: z.string(),
  /** posição do trecho dentro do bloco, começando em 1 (como aparece na tela) */
  trecho: z.number().int().min(1),
  /** só em "cortar": intervalo a tirar de dentro do trecho (segundos do bruto) */
  de: z.number().nullable(),
  ate: z.number().nullable(),
  /** por que (uma frase curta, em português) */
  motivo: z.string(),
});
export type Operacao = z.infer<typeof OperacaoSchema>;

export const PropostaSchema = z.object({
  resumo: z.string(),
  operacoes: z.array(OperacaoSchema).max(10),
});

export interface Descartada { operacao: Operacao; motivo: string }

/**
 * Ordena para que as mudanças não desloquem as seguintes (bloco na ordem do plano, trecho e instante do fim para o começo)
 * e descarta as que não se aplicam ao plano atual. Devolve também o plano resultante.
 */
export function prepararOperacoes(plano: BlocoPlano[], ops: Operacao[], duracaoDoArquivo?: (arquivo: string) => number | undefined) {
  const ordem = (nome: string) => plano.findIndex((b) => b.nome === nome);
  const ordenadas = [...ops].sort((a, b) => ordem(a.bloco) - ordem(b.bloco) || b.trecho - a.trecho || (b.de ?? 0) - (a.de ?? 0));
  const validas: Operacao[] = [];
  const descartadas: Descartada[] = [];
  let atual = plano;
  for (const op of ordenadas) {
    try {
      const i = op.trecho - 1;
      const arq = atual.find((b) => b.nome === op.bloco)?.cortes[i]?.arquivo;
      const dur = arq ? duracaoDoArquivo?.(arq) : undefined;
      if (op.tipo === "remover") atual = removerCorte(atual, op.bloco, i);
      else {
        if (op.de === null || op.ate === null) throw new Error("Faltou o intervalo (de/até).");
        atual = cortarIntervalo(atual, op.bloco, i, op.de, op.ate, dur);
      }
      validas.push(op);
    } catch (e) {
      descartadas.push({ operacao: op, motivo: e instanceof Error ? e.message : String(e) });
    }
  }
  return { validas, descartadas, plano: atual };
}

