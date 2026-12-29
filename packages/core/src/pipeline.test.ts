import { describe, expect, it } from "vitest";
import { EpisodioSchema } from "./schemas.js";
import { aprovarPlano } from "./aprovacao.js";
import { etapaStatus, hashRoteiro, invalidarAPartirDe, slugDoRoteiro } from "./pipeline.js";

const base = () =>
  EpisodioSchema.parse({ slug: "ep01-x", criadoEm: new Date().toISOString() });

describe("slugDoRoteiro", () => {
  it("usa o número e o tema do nome do arquivo", () => {
    expect(slugDoRoteiro("Roteiro 1 — De suporte a dev de IA (origem).md")).toBe("ep01-de-suporte-a-dev-de-ia");
  });
  it("usa o título e o número da pasta quando o arquivo é genérico", () => {
    expect(slugDoRoteiro("roteiro.md", "Roteiro — Ação rápida", "1_video_de_suporte")).toBe("ep01-acao-rapida");
  });
  it("sem número, só o tema", () => {
    expect(slugDoRoteiro("roteiro.md", "Meu tema")).toBe("meu-tema");
  });
  it("gera slug válido para o schema", () => {
    const s = slugDoRoteiro("Roteiro 12 - Ó! Já é?.md");
    expect(() => EpisodioSchema.parse({ slug: s, criadoEm: new Date().toISOString() })).not.toThrow();
  });
});

describe("invalidarAPartirDe", () => {
  it("episódio antigo (sem etapas novas) é lido como pendente", () => {
    const ep = EpisodioSchema.parse({ slug: "ep01-x", criadoEm: new Date().toISOString(), etapas: { transcricao: "concluida" } });
    expect(etapaStatus(ep, "capa")).toBe("pendente");
    expect(etapaStatus(ep, "transcricao")).toBe("concluida");
  });
  it("refazer o plano zera as etapas seguintes e a aprovação, mantendo a transcrição", () => {
    let ep = base();
    ep.plano = [{ nome: "Gancho", pulado: false, cortes: [{ inicio: 0, fim: 2 }], tela: [], descartes: [], duracao: 2 }];
    ep.etapas = { ...ep.etapas, transcricao: "concluida", plano: "concluida", projeto: "concluida", previa: "concluida" };
    ep = aprovarPlano(ep);
    const novo = invalidarAPartirDe(ep, "plano");
    expect(novo.etapas.transcricao).toBe("concluida");
    expect(novo.etapas.plano).toBe("pendente");
    expect(novo.etapas.projeto).toBe("pendente");
    expect(novo.etapas.aprovacao).toBe("pendente");
    expect(novo.aprovadoEm).toBeUndefined();
  });
});

describe("hashRoteiro", () => {
  it("muda quando o roteiro muda", () => {
    expect(hashRoteiro("a")).not.toBe(hashRoteiro("b"));
    expect(hashRoteiro("a")).toBe(hashRoteiro("a"));
  });
});
