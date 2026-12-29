import { describe, expect, it } from "vitest";
import { CarrosselSchema, htmlSlide, TemaSchema } from "./carrossel.js";

const tema = { fundo: "#f4efe6", fundo2: "#f4efe6", texto: "#111111", acento: "#c2410c", fonte: "serif", alinhamento: "centro", vertical: "centro", caixaAlta: true, barra: false } as const;

describe("tema copiado de um exemplo", () => {
  const c = CarrosselSchema.parse({ slug: "x", tema, slides: [{ tipo: "capa", titulo: "Oi" }], criadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString() });
  const opcoes = { fonte800: "f", urlDaImagem: (r: string) => r, estilo: { cores: { vidro: "", texto: "#fff", acento: "#ffd60a", fundoLegenda: "", opacidadeInativo: 0.4 } } };

  it("vale por cima do visual padrão", () => {
    const h = htmlSlide(c, 0, opcoes);
    expect(h).toContain("linear-gradient(160deg,#f4efe6,#f4efe6)");
    expect(h).toContain("text-transform:uppercase");
  });
  it("recusa cor que não seja hexadecimal (o valor entra no CSS)", () => {
    expect(TemaSchema.safeParse({ ...tema, fundo: "red}</style>" }).success).toBe(false);
  });
});
