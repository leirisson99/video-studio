import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adicionarPost, avisosDoPost, conflitosDoDia, editarPost, excluirPost, gerarIcs, gradeDoMes, listarPosts, marcarPostado, postsDoDia, proximosPosts, type NovoPost } from "./calendario.js";

const raiz = () => mkdtempSync(join(tmpdir(), "cal-"));
const base = (extra: Partial<NovoPost> = {}): NovoPost => ({ titulo: "EP01", canais: ["instagram"], quando: "2026-12-30T18:00", legenda: "Veio do suporte? #ia", status: "agendado", ...extra });

describe("calendário de postagens", () => {
  it("cria, lista em ordem de data, edita e marca como postado", () => {
    const r = raiz();
    const b = adicionarPost(base({ titulo: "B", quando: "2026-12-31T10:00" }), r);
    const a = adicionarPost(base({ titulo: "A" }), r);
    expect(listarPosts(r).map((p) => p.titulo)).toEqual(["A", "B"]);
    expect(editarPost(a.id, { titulo: "A2" }, r).titulo).toBe("A2");
    const feito = marcarPostado(b.id, r);
    expect(feito.status).toBe("postado");
    expect(feito.postadoEm).toBeTruthy();
    expect(editarPost(b.id, { status: "agendado" }, r).postadoEm).toBeUndefined();
  });
  it("recusa dados inválidos", () => {
    const r = raiz();
    expect(() => adicionarPost(base({ titulo: " " }), r)).toThrow();
    expect(() => adicionarPost(base({ canais: [] }), r)).toThrow(/ao menos uma rede/);
    expect(() => adicionarPost(base({ quando: "amanhã" }), r)).toThrow();
    expect(() => adicionarPost(base({ quando: "2026-13-45T25:00" }), r)).toThrow();
    expect(listarPosts(r)).toHaveLength(0);
  });
  it("excluir guarda uma cópia na lixeira", () => {
    const r = raiz();
    const p = adicionarPost(base(), r);
    excluirPost(p.id, r);
    expect(listarPosts(r)).toHaveLength(0);
    expect(() => excluirPost(p.id, r)).toThrow(/não encontrado/);
  });
  it("próximos: só agendados no futuro", () => {
    const r = raiz();
    adicionarPost(base({ quando: "2026-12-01T10:00" }), r);
    adicionarPost(base({ titulo: "futuro", quando: "2027-01-02T10:00" }), r);
    adicionarPost(base({ titulo: "rascunho", status: "rascunho", quando: "2027-01-03T10:00" }), r);
    expect(proximosPosts(r, "2026-12-28T00:00").map((p) => p.titulo)).toEqual(["futuro"]);
  });
  it("avisos: atrasado, limite, hashtags, colchetes, origem não pronta", () => {
    const r = raiz();
    const p = adicionarPost(base({ origem: { tipo: "episodio", slug: "ep01" }, canais: ["instagram", "youtube"], legenda: "[preencher] " + "#a ".repeat(31) + "x".repeat(120) }), r);
    const av = avisosDoPost(p, "2027-01-01T00:00", { pronta: false, rotulo: "O episódio" }).join(" | ");
    expect(av).toMatch(/hora já passou/);
    expect(av).toMatch(/não está pronto/);
    expect(av).toMatch(/limite de 100/);
    expect(av).toMatch(/30 hashtags/);
    expect(av).toMatch(/colchetes/);
  });
  it("conflito: duas postagens na mesma rede e dia (cancelada não conta)", () => {
    const r = raiz();
    const a = adicionarPost(base(), r);
    const b = adicionarPost(base({ quando: "2026-12-30T20:00" }), r);
    adicionarPost(base({ canais: ["tiktok"] }), r);
    adicionarPost(base({ status: "cancelado" }), r);
    expect([...conflitosDoDia(listarPosts(r))].sort()).toEqual([a.id, b.id].sort());
  });
  it("grade do mês: semanas completas começando no domingo", () => {
    const g = gradeDoMes(2026, 12); // 1º de dezembro de 2026 é terça
    expect(g.every((s) => s.length === 7)).toBe(true);
    expect(g[0].slice(0, 2)).toEqual([null, null]);
    expect(g[0][2]).toBe("2026-12-01");
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    const r = raiz();
    adicionarPost(base(), r);
    expect(postsDoDia(listarPosts(r), "2026-12-30")).toHaveLength(1);
  });
  it(".ics: eventos com alerta e texto escapado", () => {
    const r = raiz();
    adicionarPost(base({ legenda: "linha 1\nlinha 2; com, vírgula" }), r);
    adicionarPost(base({ titulo: "feito", status: "postado" }), r);
    const ics = gerarIcs(listarPosts(r));
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("DTSTART:20261230T180000");
    expect(ics).toContain("TRIGGER:-PT30M");
    expect(ics).toContain("linha 1\\nlinha 2\; com\\, vírgula");
    expect(ics.endsWith("\r\n")).toBe(true);
  });
});
