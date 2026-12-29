import { describe, expect, it } from "vitest";
import { caixaDoBroll, filtroDeDesfoque, sanearColocacoes, sanearRegioes } from "./broll-meta.js";

const blocos = [{ nome: "Gancho", inicio: 0, fim: 4 }, { nome: "Prova", inicio: 4, fim: 14 }, { nome: "CTA", inicio: 14, fim: 18 }];
const c = (o = {}) => ({ bloco: "Prova", arquivo: "print.png", inicioNoBloco: 2, duracao: 2.5, motivo: "m", ...o });
const san = (cs: ReturnType<typeof c>[], ocupados: { inicio: number; fim: number }[] = []) => sanearColocacoes(cs, { blocos, arquivos: ["print.png"], ocupados });

describe("sanearColocacoes", () => {
  it("aceita e calcula o tempo na linha do tempo final", () => {
    const r = san([c()]);
    expect(r.validas).toHaveLength(1);
    expect(r.validas[0].inicio).toBe(6);
    expect(r.validas[0].duracao).toBe(2.5);
  });
  it("nunca no gancho nem no CTA, nem com arquivo ou bloco inexistente", () => {
    const r = san([c({ bloco: "Gancho" }), c({ bloco: "CTA" }), c({ arquivo: "fantasma.png" }), c({ bloco: "Nada" })]);
    expect(r.validas).toHaveLength(0);
    expect(r.descartadas).toHaveLength(4);
  });
  it("limita a duração a 1–3 s", () => {
    expect(san([c({ duracao: 9 })]).validas[0].duracao).toBe(3);
    expect(san([c({ duracao: 0.2 })]).validas[0].duracao).toBe(1);
  });
  it("empurra para depois do texto da tela e descarta o que não cabe", () => {
    expect(san([c()], [{ inicio: 5, fim: 8 }]).validas[0].inicio).toBe(8.25);
    expect(san([c({ inicioNoBloco: 2 })], [{ inicio: 5, fim: 13.5 }]).validas).toHaveLength(0);
  });
  it("não sobrepõe outro B-roll", () => {
    const r = san([c(), c({ inicioNoBloco: 2.5 })]);
    expect(r.validas).toHaveLength(2);
    expect(r.validas[1].inicio).toBeGreaterThanOrEqual(r.validas[0].inicio + r.validas[0].duracao);
  });
});

describe("regiões e desfoque", () => {
  it("amplia a margem, descarta minúsculas e as que cobrem quase tudo", () => {
    const r = sanearRegioes([
      { x: 0.1, y: 0.1, w: 0.3, h: 0.05, o_que: "e-mail" },
      { x: 0.5, y: 0.5, w: 0.001, h: 0.001, o_que: "ruído" },
      { x: 0, y: 0, w: 1, h: 1, o_que: "tudo" },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].w).toBeGreaterThan(0.3);
    expect(r[0].x).toBeLessThan(0.1);
  });
  it("mantém tudo dentro da imagem", () => {
    const [r] = sanearRegioes([{ x: 0.9, y: 0.95, w: 0.2, h: 0.2, o_que: "x" }]);
    expect(r.x + r.w).toBeLessThanOrEqual(1);
    expect(r.y + r.h).toBeLessThanOrEqual(1);
  });
  it("monta o filtro do ffmpeg: sem regiões só repassa; com regiões corta, desfoca e sobrepõe", () => {
    expect(filtroDeDesfoque([], 1000, 500)).toBe("[0:v]null[out]");
    const f = filtroDeDesfoque([{ x: 0.1, y: 0.2, w: 0.3, h: 0.1, o_que: "a" }, { x: 0.5, y: 0.5, w: 0.2, h: 0.1, o_que: "b" }], 1000, 500);
    expect(f).toContain("split=3");
    expect(f).toContain("crop=300:50:100:100,boxblur");
    expect(f.endsWith("[out]")).toBe(true);
    expect((f.match(/overlay/g) ?? []).length).toBe(2);
  });
  it("caixa do B-roll cabe na zona segura, centrada", () => {
    const b = caixaDoBroll(1920, 1080);
    expect(b.w).toBe(840);
    expect(b.y).toBeGreaterThanOrEqual(288);
    expect(b.y + b.h).toBeLessThanOrEqual(1248);
    const alta = caixaDoBroll(600, 1600);
    expect(alta.h).toBe(800);
    expect(alta.x + alta.w).toBeLessThanOrEqual(1080);
  });
});
