import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { hashPlano } from "./aprovacao.js";
import { aplicarPlanoEditado } from "./edicao.js";
import { BlocoPlanoSchema, type BlocoPlano, type Episodio } from "./schemas.js";
import { workspacePaths } from "./workspace.js";

const LIMITE = 50;

const EntradaSchema = z.object({ rotulo: z.string(), plano: z.array(BlocoPlanoSchema) });
const HistoricoSchema = z.object({
  /** O plano como ele ficou depois da última edição registrada: se o plano atual for outro (ex.: replanejado), o histórico não vale mais. */
  hash: z.string(),
  desfazer: z.array(EntradaSchema).default([]),
  refazer: z.array(EntradaSchema).default([]),
});
export type Historico = z.infer<typeof HistoricoSchema>;

const arquivo = (slug: string, raiz: string) => join(workspacePaths(raiz).episodio(slug), "historico.json");

export function lerHistorico(ep: Episodio, raiz = process.cwd()): Historico {
  const vazio: Historico = { hash: hashPlano(ep.plano), desfazer: [], refazer: [] };
  const f = arquivo(ep.slug, raiz);
  if (!existsSync(f)) return vazio;
  try {
    const h = HistoricoSchema.parse(JSON.parse(readFileSync(f, "utf8")));
    return h.hash === vazio.hash ? h : vazio;
  } catch {
    return vazio;
  }
}

function gravar(slug: string, raiz: string, h: Historico) {
  writeFileSync(arquivo(slug, raiz), JSON.stringify(h, null, 2) + "\n");
}

/** Estado para a interface: quantos passos dá para desfazer/refazer e o que cada um faria. */
export function estadoDoHistorico(ep: Episodio, raiz = process.cwd()) {
  const h = lerHistorico(ep, raiz);
  return {
    desfazer: h.desfazer.length,
    refazer: h.refazer.length,
    proximoDesfazer: h.desfazer.at(-1)?.rotulo,
    proximoRefazer: h.refazer.at(-1)?.rotulo,
  };
}

/** Aplica uma edição guardando o plano anterior para desfazer. Uma edição nova apaga o "refazer". */
export function editarComHistorico(ep: Episodio, novoPlano: BlocoPlano[], rotulo: string, raiz = process.cwd()): Episodio {
  const h = lerHistorico(ep, raiz);
  const novo = aplicarPlanoEditado(ep, novoPlano);
  gravar(ep.slug, raiz, { hash: hashPlano(novo.plano), desfazer: [...h.desfazer, { rotulo, plano: ep.plano }].slice(-LIMITE), refazer: [] });
  return novo;
}

export function desfazerEdicao(ep: Episodio, raiz = process.cwd()): Episodio {
  const h = lerHistorico(ep, raiz);
  const anterior = h.desfazer.at(-1);
  if (!anterior) throw new Error("Não há edição para desfazer.");
  const novo = aplicarPlanoEditado(ep, anterior.plano);
  gravar(ep.slug, raiz, { hash: hashPlano(novo.plano), desfazer: h.desfazer.slice(0, -1), refazer: [...h.refazer, { rotulo: anterior.rotulo, plano: ep.plano }] });
  return novo;
}

export function refazerEdicao(ep: Episodio, raiz = process.cwd()): Episodio {
  const h = lerHistorico(ep, raiz);
  const proxima = h.refazer.at(-1);
  if (!proxima) throw new Error("Não há edição para refazer.");
  const novo = aplicarPlanoEditado(ep, proxima.plano);
  gravar(ep.slug, raiz, { hash: hashPlano(novo.plano), desfazer: [...h.desfazer, { rotulo: proxima.rotulo, plano: ep.plano }], refazer: h.refazer.slice(0, -1) });
  return novo;
}
