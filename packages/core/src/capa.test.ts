import { describe, expect, it } from "vitest";
import { candidatosDaCapa, htmlCapa, promptDaCapa, tamanhoDaCapa } from "./capa.js";
import { ESTILO_PADRAO } from "./estilo.js";
import type { Segmento } from "./legendas.js";

const seg = (bloco: string, ini: number, dur: number, dest: number): Segmento => ({ bloco, arquivo: "a.mp4", origemInicio: ini, origemFim: ini + dur, destinoInicio: dest, quadros: Math.round(dur * 30) });

describe("candidatosDaCapa", () => {
  it("usa só o primeiro bloco e respeita o máximo", () => {
    const c = candidatosDaCapa([seg("Gancho", 0, 3, 0), seg("Contexto", 0, 9, 3)]);
    expect(c.tempos[0]).toBe(0);
    expect(Math.max(...c.tempos)).toBeLessThan(3);
    expect(c.tempos.length).toBeLessThanOrEqual(20);
    expect(c.passo).toBe(0.25);
  });
  it("blocos longos aumentam o passo para caber em 20 frames", () => {
    const c = candidatosDaCapa([seg("Gancho", 0, 12, 0)]);
    expect(c.tempos.length).toBeLessThanOrEqual(20);
    expect(c.passo).toBeCloseTo(0.6, 1);
  });
  it("junta os trechos do mesmo bloco", () => {
    const c = candidatosDaCapa([seg("Gancho", 0, 1, 0), seg("Gancho", 5, 1, 1), seg("Outro", 0, 5, 2)]);
    expect(Math.max(...c.tempos)).toBeLessThan(2);
  });
  it("erra sem trechos", () => {
    expect(() => candidatosDaCapa([])).toThrow();
  });
});

describe("capa", () => {
  it("a fonte diminui para o texto longo não descer até o rosto", () => {
    expect(tamanhoDaCapa(["SUPORTE", "→ IA"])).toBe(104);
    expect(tamanhoDaCapa(["5 anos no suporte de TI", "→ agora eu construo IA"])).toBeLessThan(90);
    expect(tamanhoDaCapa(["x".repeat(200)])).toBe(60);
  });
  it("o HTML usa o texto do roteiro no estilo da série, a 190px do topo", () => {
    const h = htmlCapa({ texto: "5 anos no suporte de TI → agora eu construo IA", frame: "assets/frame.png", larguraBruto: 480, alturaBruto: 1068, estilo: ESTILO_PADRAO });
    expect(h).toContain("top: 190px");
    expect(h).toContain('<div class="ln acc">→ agora eu construo IA</div>');
    expect(h).toContain("top: -440px");
    expect(h).toContain("data-no-timeline");
    expect(h).toContain('src="assets/frame.png"');
  });
  it("o prompt explica a grade e os critérios", () => {
    const p = promptDaCapa("/x/grade.png", 12);
    expect(p).toContain("/x/grade.png");
    expect(p).toContain("1 a 12");
    expect(p).toContain("olha diretamente para a câmera");
  });
});
