import { describe, expect, it } from "vitest";
import { EFEITOS_PADRAO } from "./efeitos-meta.js";
import { catalogoDoPlano, moderarPlano } from "./plano-de-edicao.js";
import { BlocoDeTextoSchema } from "./tipografia-meta.js";

const b = (t: number, extra: object) => BlocoDeTextoSchema.parse({ posicao: "topo", atras: false, linhas: [{ t, texto: "a", papel: "k" }], ...extra });

describe("plano de edição", () => {
  it("oferece o catálogo inteiro, menos o que a pessoa desligou", () => {
    expect(catalogoDoPlano(EFEITOS_PADRAO, []).transicoes).toEqual(["nenhuma", "wipe", "glitch"]);
    const c = catalogoDoPlano(EFEITOS_PADRAO, ["glitch", "zoom-in", "som-movimento"]);
    expect(c.transicoes).toEqual(["nenhuma", "wipe"]);
    expect(c.cameras).not.toContain("aproximar");
    expect(c.sons).toBe(false);
  });
  it("segura o exagero", () => {
    const r = moderarPlano([b(0, { camera: "abertura", transicao: "wipe", som: "pop" }), b(1, { camera: "abertura", transicao: "wipe", som: "pop" }), b(8, { transicao: "wipe", som: "ding" })], catalogoDoPlano(EFEITOS_PADRAO, []));
    expect(r.map((x) => x.transicao)).toEqual(["nenhuma", "wipe", "wipe"]);
    expect(r.map((x) => x.som)).toEqual(["pop", "nenhum", "ding"]);
    expect(r.map((x) => x.camera)).toEqual(["abertura", "normal", "normal"]);
  });
});
