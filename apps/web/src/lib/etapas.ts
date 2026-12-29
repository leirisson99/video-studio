import type { Etapa } from "@videos-studio/core";

export const ROTULO: Record<Etapa, string> = {
  transcricao: "Transcrição",
  alinhamento: "Alinhamento",
  plano: "Plano de cortes",
  legendas: "Legendas",
  projeto: "Projeto",
  capa: "Capa",
  previa: "Prévia",
  aprovacao: "Aprovação",
  render: "Render final",
  relatorio: "Relatório",
};

export const fmt = (s: number) => `${s.toFixed(1)}s`;
