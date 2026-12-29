import { z } from "zod";
import type { Estilo } from "./estilo-meta.js";
import type { Efeito } from "./efeitos-meta.js";

/** Efeitos que um estilo de referência pode ligar ou desligar sozinho (os que o render aplica e não pedem preparo extra). */
export const EFEITOS_DO_ESTILO = ["mask-reveal", "split-text", "corte-zoom", "pullback", "zoom-in", "zoom-out", "grain", "glow", "wipe", "glitch", "motion-blur", "parallax", "match-cut", "track-matte"] as const;

/** Como um estilo de referência muda o visual de um episódio. Só o que o estilo diz; o resto fica como nas Configurações. */
export const VisualSchema = z.object({
  legendas: z.object({ posicao: z.enum(["topo", "meio", "inferior"]), maxPalavras: z.number().int().min(1).max(5), tamanho: z.number().int().min(44).max(88) }).nullable(),
  telas: z.object({ posicao: z.enum(["auto", "topo", "inferior"]) }).nullable(),
  /** Cor de destaque, sempre uma das cores medidas no vídeo de referência. */
  acento: z.string().nullable(),
  efeitos: z.object({ ligar: z.array(z.string()), desligar: z.array(z.string()) }),
  /** Uma frase por escolha, em português. */
  motivos: z.array(z.string()),
});
export type Visual = z.infer<typeof VisualSchema>;

const luz = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
const HEX = /^#[0-9a-f]{6}$/i;

/** Garante que o visual proposto só usa valores válidos: efeitos do catálogo, cor medida e legível sobre o vídeo escuro. */
export function sanearVisual(v: Visual, coresMedidas: string[]): Visual {
  const permitidos = new Set<string>(EFEITOS_DO_ESTILO);
  const ligar = [...new Set(v.efeitos.ligar.filter((i) => permitidos.has(i)))];
  const desligar = [...new Set(v.efeitos.desligar.filter((i) => permitidos.has(i) && !ligar.includes(i)))];
  const medidas = coresMedidas.map((c) => c.toLowerCase());
  const acento = v.acento && HEX.test(v.acento) && medidas.includes(v.acento.toLowerCase()) && luz(v.acento) >= 0.4 ? v.acento.toUpperCase() : null;
  return { legendas: v.legendas, telas: v.telas, acento, efeitos: { ligar, desligar }, motivos: v.motivos.map((m) => m.slice(0, 200)).slice(0, 8) };
}

/** Aplica o visual do estilo por cima do estilo base (as Configurações da pessoa). */
export function aplicarVisualAoEstilo(base: Estilo, v: Visual | undefined): Estilo {
  if (!v) return base;
  return {
    ...base,
    cores: { ...base.cores, ...(v.acento ? { acento: v.acento } : {}) },
    legendas: { ...base.legendas, ...(v.legendas ?? {}) },
    telas: { ...base.telas, ...(v.telas ?? {}) },
  };
}

export function aplicarVisualAosEfeitos(lista: Efeito[], v: Visual | undefined): Efeito[] {
  if (!v) return lista;
  return lista.map((e) => (v.efeitos.ligar.includes(e.id) ? { ...e, ativo: true } : v.efeitos.desligar.includes(e.id) ? { ...e, ativo: false } : e));
}

const ROT_POS = { topo: "no topo", meio: "no meio", inferior: "embaixo" } as const;
/** Resumo curto, em português, do que o visual muda (para mostrar na tela). */
export function resumoDoVisual(v: Visual, nomeEfeito: (id: string) => string): string[] {
  const l: string[] = [];
  if (v.legendas) l.push(`Legendas ${ROT_POS[v.legendas.posicao]}, ${v.legendas.maxPalavras} palavra(s) por vez, tamanho ${v.legendas.tamanho}.`);
  if (v.telas) l.push(`Texto da tela: ${v.telas.posicao === "auto" ? "lado oposto ao da legenda" : ROT_POS[v.telas.posicao]}.`);
  if (v.acento) l.push(`Cor de destaque ${v.acento}.`);
  if (v.efeitos.ligar.length) l.push(`Liga: ${v.efeitos.ligar.map(nomeEfeito).join(", ")}.`);
  if (v.efeitos.desligar.length) l.push(`Desliga: ${v.efeitos.desligar.map(nomeEfeito).join(", ")}.`);
  return l;
}
