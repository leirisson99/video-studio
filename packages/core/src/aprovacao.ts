import { createHash } from "node:crypto";
import type { BlocoPlano, Episodio } from "./schemas.js";

export function hashPlano(plano: BlocoPlano[]): string {
  return createHash("sha256").update(JSON.stringify(plano)).digest("hex").slice(0, 16);
}

/** Avisos que o usuário deve ver antes de aprovar. */
export function avisosDoPlano(plano: BlocoPlano[]): string[] {
  const avisos: string[] = [];
  const pulados = plano.filter((b) => b.pulado);
  for (const b of pulados) avisos.push(`Bloco "${b.nome}" será PULADO: ${b.motivoPulo}.`);
  const total = plano.reduce((s, b) => s + b.duracao, 0);
  const alvo = Math.max(0, ...plano.map((b) => b.alvo?.fim ?? 0));
  if (alvo && Math.abs(total - alvo) > 10) avisos.push(`Duração estimada ${total.toFixed(1)}s, fora do alvo de ${alvo}s ±10s.`);
  if (!plano.some((b) => !b.pulado)) avisos.push("Nenhum bloco gravado no plano.");
  return avisos;
}

/** A aprovação só vale para o plano exatamente como foi aprovado. */
export function planoAprovado(ep: Episodio): boolean {
  return Boolean(ep.aprovadoEm && ep.planoAprovadoHash && ep.planoAprovadoHash === hashPlano(ep.plano));
}

export function aprovarPlano(ep: Episodio, agora = new Date()): Episodio {
  if (ep.etapas.plano !== "concluida" || !ep.plano.some((b) => !b.pulado)) {
    throw new Error("Não há plano de cortes para aprovar. Rode `videos planejar` antes.");
  }
  return { ...ep, aprovadoEm: agora.toISOString(), planoAprovadoHash: hashPlano(ep.plano), etapas: { ...ep.etapas, aprovacao: "concluida" } };
}

export function revogarAprovacao(ep: Episodio): Episodio {
  return { ...ep, aprovadoEm: undefined, planoAprovadoHash: undefined, etapas: { ...ep.etapas, aprovacao: "pendente" } };
}
