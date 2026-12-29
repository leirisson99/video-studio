import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ajustarCorte } from "./edicao.js";
import { desfazerEdicao, editarComHistorico, estadoDoHistorico, lerHistorico, refazerEdicao } from "./historico.js";
import { criarEpisodio, criarWorkspace } from "./workspace.js";
import type { BlocoPlano, Episodio } from "./schemas.js";

let raiz: string;
beforeEach(() => {
  raiz = mkdtempSync(join(tmpdir(), "vs-hist-"));
  criarWorkspace(raiz);
});
afterEach(() => rmSync(raiz, { recursive: true, force: true }));

const base = (): Episodio => {
  const ep = criarEpisodio("ep01-x", {}, raiz);
  ep.plano = [{ nome: "Gancho", pulado: false, cortes: [{ arquivo: "a.mp4", inicio: 1, fim: 5 }], tela: [], descartes: [], duracao: 4 } as BlocoPlano];
  ep.etapas.plano = "concluida";
  return ep;
};
const fim = (ep: Episodio) => ep.plano[0].cortes[0].fim;
const editar = (ep: Episodio, f: number) => editarComHistorico(ep, ajustarCorte(ep.plano, "Gancho", 0, { fim: f }), `fim ${f}`, raiz);

describe("histórico de edições", () => {
  it("desfaz e refaz na ordem certa", () => {
    let ep = base();
    ep = editar(ep, 4);
    ep = editar(ep, 3);
    expect(estadoDoHistorico(ep, raiz)).toMatchObject({ desfazer: 2, refazer: 0, proximoDesfazer: "fim 3" });
    ep = desfazerEdicao(ep, raiz);
    expect(fim(ep)).toBe(4);
    ep = desfazerEdicao(ep, raiz);
    expect(fim(ep)).toBe(5);
    expect(estadoDoHistorico(ep, raiz)).toMatchObject({ desfazer: 0, refazer: 2, proximoRefazer: "fim 4" });
    ep = refazerEdicao(ep, raiz);
    expect(fim(ep)).toBe(4);
    ep = refazerEdicao(ep, raiz);
    expect(fim(ep)).toBe(3);
  });
  it("uma edição nova apaga o que dava para refazer", () => {
    let ep = editar(base(), 4);
    ep = desfazerEdicao(ep, raiz);
    ep = editar(ep, 2);
    expect(estadoDoHistorico(ep, raiz).refazer).toBe(0);
    expect(() => refazerEdicao(ep, raiz)).toThrow(/refazer/);
  });
  it("sem edições, desfazer avisa em vez de falhar calado", () => {
    expect(() => desfazerEdicao(base(), raiz)).toThrow(/desfazer/);
  });
  it("desfazer também invalida o que depende do plano e remove a aprovação", () => {
    let ep = base();
    ep.etapas = { ...ep.etapas, legendas: "concluida", projeto: "concluida", previa: "concluida" };
    ep = desfazerEdicao(editar(ep, 4), raiz);
    expect(ep.etapas).toMatchObject({ legendas: "pendente", projeto: "pendente", previa: "pendente", aprovacao: "pendente" });
  });
  it("se o plano foi trocado por fora (replanejado), o histórico antigo não vale", () => {
    let ep = editar(base(), 4);
    ep = { ...ep, plano: [{ ...ep.plano[0], nome: "Outro" }] };
    expect(lerHistorico(ep, raiz).desfazer).toHaveLength(0);
  });
  it("limita o tamanho do histórico", () => {
    let ep = base();
    for (let i = 0; i < 60; i++) ep = editar(ep, 5 - (i % 2 ? 0.5 : 1));
    expect(estadoDoHistorico(ep, raiz).desfazer).toBe(50);
  });
});
