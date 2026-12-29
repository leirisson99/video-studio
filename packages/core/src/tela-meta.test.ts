import { describe, expect, it } from "vitest";
import type { Segmento } from "./legendas.js";
import { ehGravacaoDeTela, janelasDeTela, montarFiltroDeTela, parearTelas, tamanhoDaTela } from "./tela-meta.js";

const seg = (bloco: string, arquivo: string, destinoInicio: number, quadros: number, origemInicio = 0): Segmento => ({ bloco, arquivo, origemInicio, origemFim: origemInicio + quadros / 30, destinoInicio, quadros });

describe("gravação de tela: nomes", () => {
  it("reconhece a marca tela/screen separada", () => {
    for (const n of ["take1-tela.mp4", "tela-take1.mov", "take1_screen.mp4", "Take 1 tela.mkv", "tela.mp4"]) expect(ehGravacaoDeTela(n)).toBe(true);
    for (const n of ["take1.mp4", "telaprincipal.mp4", "ep01.mov", "capitulo-estela.mp4"]) expect(ehGravacaoDeTela(n)).toBe(false);
  });
  it("pareia pelo nome sem a marca", () => {
    const m = parearTelas(["a.mp4", "b.mp4"], ["b-tela.mp4", "a-tela.mp4"]);
    expect(m.get("a.mp4")).toBe("a-tela.mp4");
    expect(m.get("b.mp4")).toBe("b-tela.mp4");
  });
  it("um take e uma tela se casam mesmo com nomes diferentes; vários takes sem nome igual, não", () => {
    expect(parearTelas(["gravacao.mp4"], ["tela-x.mp4"]).get("gravacao.mp4")).toBe("tela-x.mp4");
    expect(parearTelas(["a.mp4", "b.mp4"], ["tela-x.mp4"]).size).toBe(0);
  });
});

describe("gravação de tela: corte e janelas", () => {
  it("tamanho limitado a 1920 e par", () => {
    expect(tamanhoDaTela(3840, 2160)).toEqual({ largura: 1920, altura: 1080 });
    expect(tamanhoDaTela(1281, 721)).toEqual({ largura: 1282, altura: 722 });
  });
  it("filtro: cada trecho com o mesmo número de quadros; sem tela vira preto", () => {
    const segs = [seg("Contexto", "a.mp4", 0, 60, 5), seg("Contexto", "b.mp4", 2, 30)];
    const f = montarFiltroDeTela(segs, new Map([["a.mp4", "a-tela.mp4"]]), ["a-tela.mp4"], { largura: 1920, altura: 1080 }, { "a.mp4": 0.5 });
    expect(f).toContain("[0:v]trim=start=4.500");
    expect(f).toContain("trim=end_frame=60");
    expect(f).toContain("color=c=black:s=1920x1080");
    expect(f).toContain("concat=n=2:v=1:a=0[v]");
  });
  it("janelas: junta trechos seguidos do mesmo bloco e ignora os curtos ou sem tela", () => {
    const telas = new Map([["a.mp4", "a-tela.mp4"]]);
    const segs = [seg("Gancho", "a.mp4", 0, 30), seg("Contexto", "a.mp4", 1, 60), seg("Contexto", "a.mp4", 3, 60), seg("Virada", "b.mp4", 5, 90), seg("CTA", "a.mp4", 8, 15)];
    expect(janelasDeTela(segs, telas)).toEqual([
      { bloco: "Gancho", inicio: 0, duracao: 1 },
      { bloco: "Contexto", inicio: 1, duracao: 4 },
    ]);
  });
});
