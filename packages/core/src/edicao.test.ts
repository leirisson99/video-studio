import { describe, expect, it } from "vitest";
import { EpisodioSchema, type BlocoPlano } from "./schemas.js";
import { aprovarPlano, planoAprovado } from "./aprovacao.js";
import { ajustarCorte, aplicarPlanoEditado, dividirCorte, removerCorte } from "./edicao.js";

const plano = (): BlocoPlano[] => [
  { nome: "Gancho", pulado: false, cortes: [{ arquivo: "a.mp4", inicio: 1, fim: 3 }], tela: [], descartes: [], duracao: 2 },
  { nome: "Virada", pulado: false, cortes: [{ arquivo: "a.mp4", inicio: 5, fim: 8 }, { arquivo: "b.mp4", inicio: 0.5, fim: 2 }], tela: [], descartes: [], duracao: 4.5 },
  { nome: "Promessa", pulado: true, motivoPulo: "x", cortes: [], tela: [], descartes: [], duracao: 0 },
];

describe("ajustarCorte", () => {
  it("muda início e fim e recalcula a duração do bloco", () => {
    const p = ajustarCorte(plano(), "Virada", 0, { inicio: 5.5, fim: 7 });
    expect(p[1].cortes[0]).toMatchObject({ arquivo: "a.mp4", inicio: 5.5, fim: 7 });
    expect(p[1].duracao).toBe(3);
  });
  it("não altera o plano original", () => {
    const o = plano();
    ajustarCorte(o, "Gancho", 0, { fim: 2.5 });
    expect(o[0].cortes[0].fim).toBe(3);
  });
  it("recusa trecho curto, invertido, negativo ou além do vídeo", () => {
    expect(() => ajustarCorte(plano(), "Gancho", 0, { fim: 1.05 })).toThrow(/pelo menos/);
    expect(() => ajustarCorte(plano(), "Gancho", 0, { inicio: 4 })).toThrow();
    expect(() => ajustarCorte(plano(), "Gancho", 0, { inicio: -1 })).toThrow(/negativo/);
    expect(() => ajustarCorte(plano(), "Gancho", 0, { fim: 12 }, 10)).toThrow(/fim do vídeo/);
    expect(() => ajustarCorte(plano(), "Gancho", 0, { fim: NaN })).toThrow();
  });
  it("recusa bloco pulado ou trecho inexistente", () => {
    expect(() => ajustarCorte(plano(), "Promessa", 0, {})).toThrow();
    expect(() => ajustarCorte(plano(), "Gancho", 3, {})).toThrow(/não tem o trecho/);
  });
});

describe("removerCorte e dividirCorte", () => {
  it("remove um trecho, mas nunca o último do bloco", () => {
    const p = removerCorte(plano(), "Virada", 0);
    expect(p[1].cortes).toHaveLength(1);
    expect(p[1].duracao).toBe(1.5);
    expect(() => removerCorte(plano(), "Gancho", 0)).toThrow(/sem nenhum trecho/);
  });
  it("divide em dois trechos contíguos com a mesma duração total", () => {
    const p = dividirCorte(plano(), "Virada", 0, 6);
    expect(p[1].cortes.map((c) => [c.inicio, c.fim])).toEqual([[5, 6], [6, 8], [0.5, 2]]);
    expect(p[1].duracao).toBe(4.5);
  });
  it("recusa dividir perto demais das pontas", () => {
    expect(() => dividirCorte(plano(), "Gancho", 0, 1.05)).toThrow();
    expect(() => dividirCorte(plano(), "Gancho", 0, 2.95)).toThrow();
  });
});

describe("aplicarPlanoEditado", () => {
  it("revoga a aprovação, refaz o que depende do plano e mantém a capa", () => {
    let ep = EpisodioSchema.parse({ slug: "ep01-x", criadoEm: new Date().toISOString() });
    ep.plano = plano();
    ep.etapas = { ...ep.etapas, transcricao: "concluida", plano: "concluida", legendas: "concluida", projeto: "concluida", capa: "concluida", previa: "concluida", render: "concluida" };
    ep = aprovarPlano(ep);
    const novo = aplicarPlanoEditado(ep, ajustarCorte(ep.plano, "Gancho", 0, { fim: 2.5 }));
    expect(planoAprovado(novo)).toBe(false);
    expect(novo.etapas).toMatchObject({ transcricao: "concluida", plano: "concluida", legendas: "pendente", projeto: "pendente", previa: "pendente", render: "pendente", capa: "concluida", aprovacao: "pendente" });
  });
});
