import { describe, expect, it } from "vitest";
import { nomeDeIlustracao, promptDeIlustracao, sanearSvg } from "./imagem-ia.js";

const ok = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="a"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect width="100" height="100" fill="url(#a)"/><circle cx="50" cy="50" r="20"/></svg>';

describe("sanearSvg", () => {
  it("aceita só desenho", () => {
    expect(sanearSvg("```svg\n" + ok + "\n```")).toBe(ok);
  });
  it.each([
    ["script", ok.replace("<circle", "<script>alert(1)</script><circle")],
    ["texto", ok.replace("<circle", "<text>oi</text><circle")],
    ["imagem", ok.replace("<circle", '<image href="file:///etc/passwd"/><circle')],
    ["evento", ok.replace("<circle", '<circle onload="x()"')],
    ["url externa", ok.replace("url(#a)", "url(https://x.com/a.png)")],
    ["foreignObject", ok.replace("<circle", "<foreignObject/><circle")],
    ["sem viewBox", ok.replace(' viewBox="0 0 100 100"', "")],
    ["não é svg", "<div>oi</div>"],
  ])("recusa %s", (_n, svg) => {
    expect(() => sanearSvg(svg)).toThrow();
  });
});

describe("ilustração", () => {
  it("o prompt proíbe texto e dados e traz as medidas", () => {
    const p = promptDeIlustracao({ descricao: "um funil", largura: 1080, altura: 1080, cores: { fundo: "#0b0d12", acento: "#FFD60A", texto: "#FFFFFF" } });
    expect(p).toContain('viewBox="0 0 1080 1080"');
    expect(p).toMatch(/NÃO escreva texto/);
  });
  it("nome de arquivo seguro", () => {
    expect(nomeDeIlustracao("Um funil: de ações!")).toBe("ilustracao-um-funil-de-acoes");
    expect(nomeDeIlustracao("???")).toBe("ilustracao-ilustracao");
  });
});
