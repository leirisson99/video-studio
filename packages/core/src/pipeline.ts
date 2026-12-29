import { createHash } from "node:crypto";
import { ETAPAS, type Episodio, type Etapa } from "./schemas.js";
import { revogarAprovacao } from "./aprovacao.js";

/** Ordem em que as etapas dependem uma da outra (cada uma usa o resultado das anteriores). */
export const ORDEM: readonly Etapa[] = ETAPAS;

export function etapaStatus(ep: Episodio, etapa: Etapa) {
  return ep.etapas[etapa] ?? "pendente";
}

/**
 * Refazer uma etapa invalida tudo o que depende dela (e a aprovação).
 * `alinhamento` e `plano` andam juntos: o plano nasce do alinhamento.
 */
export function invalidarAPartirDe(ep: Episodio, etapa: Etapa): Episodio {
  const i = ORDEM.indexOf(etapa);
  if (i < 0) throw new Error(`Etapa desconhecida: ${etapa}. Use: ${ORDEM.join(", ")}.`);
  const etapas = { ...ep.etapas };
  for (const e of ORDEM.slice(i)) etapas[e] = "pendente";
  return revogarAprovacao({ ...ep, etapas });
}

/** Etapas que já estão concluídas e, portanto, podem ser puladas ao retomar. */
export function proximaPendente(ep: Episodio, etapas: readonly Etapa[]): Etapa | undefined {
  return etapas.find((e) => etapaStatus(ep, e) !== "concluida");
}

export function hashRoteiro(texto: string): string {
  return createHash("sha256").update(texto).digest("hex").slice(0, 16);
}

function slugificar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Sugere o slug do episódio a partir do nome do arquivo e do título do roteiro.
 * "Roteiro 1 — De suporte a dev de IA (origem).md" → "ep01-de-suporte-a-dev-de-ia".
 * Quando o arquivo é genérico ("roteiro.md"), usa o título; o número vem do nome da pasta ("1_video...") se houver.
 */
export function slugDoRoteiro(arquivo: string, titulo?: string, pasta?: string): string {
  const base = arquivo.replace(/\.[^.]+$/, "");
  const tirarParenteses = (s: string) => s.replace(/\([^)]*\)/g, " ");

  const doArquivo = /roteiro\s*0*(\d+)\s*[-—–:]\s*(.+)/i.exec(base);
  let n: string | undefined;
  let tema: string;
  if (doArquivo) {
    n = doArquivo[1];
    tema = tirarParenteses(doArquivo[2]);
  } else {
    tema = tirarParenteses(titulo ?? base).replace(/^\s*(roteiro|ep(is[oó]dio)?)\s*\d*\s*[-—–:]?\s*/i, "");
    n = (pasta && /^\s*0*(\d{1,3})[_\s-]/.exec(pasta)?.[1]);
  }
  const corpo = slugificar(tema).split("-").filter(Boolean).join("-") || "episodio";
  return n ? `ep${n.padStart(2, "0")}-${corpo}` : corpo;
}
