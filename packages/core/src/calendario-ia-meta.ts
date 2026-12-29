import { z } from "zod";
import { CANAIS, LIMITE_LEGENDA, OrigemSchema, dataDe, somarDias, type Canal, type Post } from "./calendario-meta.js";

/** O que a pessoa pede ao planejar com o Claude. */
export const PedidoPlanoSchema = z.object({
  /** Quantos dias à frente (1 a 60). */
  dias: z.number().int().min(1).max(60),
  /** Posts por semana (1 a 7). */
  porSemana: z.number().int().min(1).max(7),
  canais: z.array(z.enum(CANAIS)).min(1),
  /** Pedido livre (ex.: "foco em quem quer migrar de carreira"). */
  orientacao: z.string().max(500).default(""),
});
export type PedidoPlano = z.infer<typeof PedidoPlanoSchema>;

export const PostPropostoSchema = z.object({
  titulo: z.string(),
  /** Vídeo ou carrossel que já existe aqui; null se a ideia ainda não foi produzida. */
  origem: OrigemSchema.nullable(),
  canais: z.array(z.enum(CANAIS)),
  /** "AAAA-MM-DDTHH:mm" */
  quando: z.string(),
  legenda: z.string(),
  motivo: z.string(),
});
export type PostProposto = z.infer<typeof PostPropostoSchema>;

export const PlanoSchema = z.object({ resumo: z.string(), posts: z.array(PostPropostoSchema) });
export type Plano = z.infer<typeof PlanoSchema>;

export interface PlanoSaneado { resumo: string; posts: PostProposto[]; descartados: string[] }

const QUANDO = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Confere o plano do Claude antes de mostrar: só datas válidas dentro do período, redes pedidas,
 * origens que existem, sem conflito com posts já marcados (mesma rede no mesmo dia) e sem [colchetes] na legenda.
 * O que não passa é descartado com o motivo, em português.
 */
export function sanearPlano(
  plano: Plano,
  p: { pedido: PedidoPlano; hoje: string; existentes: Post[]; origens: { tipo: "episodio" | "carrossel"; slug: string }[] },
): PlanoSaneado {
  const descartados: string[] = [];
  const fim = somarDias(p.hoje.slice(0, 10), p.pedido.dias);
  const ocupado = new Set<string>();
  for (const e of p.existentes) if (e.status !== "cancelado") for (const c of e.canais) ocupado.add(`${dataDe(e.quando)}|${c}`);
  const origens = new Set(p.origens.map((o) => `${o.tipo}:${o.slug}`));
  const posts: PostProposto[] = [];
  for (const x of plano.posts) {
    const nome = x.titulo.trim().slice(0, 60) || "(sem título)";
    const canais = [...new Set(x.canais)].filter((c): c is Canal => p.pedido.canais.includes(c));
    if (!x.titulo.trim()) { descartados.push("Um post veio sem título."); continue; }
    if (!QUANDO.test(x.quando) || Number.isNaN(Date.parse(x.quando))) { descartados.push(`“${nome}”: data inválida.`); continue; }
    if (x.quando <= p.hoje || dataDe(x.quando) > fim) { descartados.push(`“${nome}”: fora do período pedido.`); continue; }
    if (!canais.length) { descartados.push(`“${nome}”: nenhuma das redes pedidas.`); continue; }
    if (x.origem && !origens.has(`${x.origem.tipo}:${x.origem.slug}`)) { descartados.push(`“${nome}”: o vídeo ou carrossel indicado não existe.`); continue; }
    const livres = canais.filter((c) => !ocupado.has(`${dataDe(x.quando)}|${c}`));
    if (!livres.length) { descartados.push(`“${nome}”: já há post nessa rede nesse dia.`); continue; }
    livres.forEach((c) => ocupado.add(`${dataDe(x.quando)}|${c}`));
    let legenda = x.legenda.replace(/\[[^\]]*\]/g, "").replace(/[ \t]+\n/g, "\n").trim();
    const limite = Math.min(...livres.map((c) => LIMITE_LEGENDA[c]));
    if (legenda.length > limite) legenda = legenda.slice(0, limite - 1).trimEnd() + "…";
    posts.push({ titulo: x.titulo.trim().slice(0, 120), origem: x.origem, canais: livres, quando: x.quando, legenda, motivo: x.motivo.slice(0, 300) });
  }
  posts.sort((a, b) => a.quando.localeCompare(b.quando));
  return { resumo: plano.resumo.slice(0, 600), posts, descartados };
}
