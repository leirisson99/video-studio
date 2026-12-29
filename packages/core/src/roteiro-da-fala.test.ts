import { describe, expect, it } from "vitest";
import { roteiroDaFalaParaMarkdown } from "./roteiro-da-fala.js";
import { parseRoteiro } from "./roteiro.js";

describe("roteiro a partir da fala", () => {
  it("é lido pelo mesmo leitor dos roteiros escritos", () => {
    const r = parseRoteiro(roteiroDaFalaParaMarkdown({ titulo: "Meu vídeo", blocos: [{ nome: "Gancho", falas: ["Oi, tudo bem?", "[pausa] hoje é sério."], tela: ["ATENÇÃO"] }, { nome: "CTA (final)", falas: ["Comenta aí."], tela: [] }] }));
    expect(r.titulo).toBe("Meu vídeo");
    expect(r.capa).toBe("Meu vídeo");
    expect(r.blocos.map((b) => b.nome)).toEqual(["Gancho", "CTA final"]);
    expect(r.blocos[0].falas).toHaveLength(2);
    expect(r.blocos[0].tela).toEqual(["ATENÇÃO"]);
    expect(r.blocos.every((b) => !b.incompleto && b.fim > b.inicio)).toBe(true);
  });
});
