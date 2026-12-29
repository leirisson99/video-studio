import { describe, expect, it } from "vitest";
import { gerarLegendas, legendasParaSrt, montarTimeline, paraTimeline, tempoSrt } from "./legendas.js";
import type { BlocoPlano } from "./schemas.js";
import type { Palavra, Transcricao } from "./transcricao.js";

const w = (palavra: string, inicio: number, fim: number): Palavra => ({ palavra, inicio, fim });
const tr = (arquivo: string, palavras: Palavra[]): Transcricao => ({ arquivo: `/b/${arquivo}`, idioma: "pt", duracao: 20, modelo: "m", palavras, segmentos: [], silencios: [] });
const bloco = (nome: string, cortes: BlocoPlano["cortes"], extra: Partial<BlocoPlano> = {}): BlocoPlano => ({
  nome, pulado: false, cortes, tela: [], descartes: [], duracao: cortes.reduce((s, c) => s + c.fim - c.inicio, 0), ...extra,
});

describe("timeline", () => {
  const plano = [
    bloco("A", [{ arquivo: "a.mp4", inicio: 1, fim: 3 }, { arquivo: "a.mp4", inicio: 5, fim: 6 }]),
    bloco("Pulado", [], { pulado: true }),
    bloco("B", [{ arquivo: "b.mp4", inicio: 0, fim: 2 }]),
  ];
  it("empilha os cortes na ordem, sem lacunas, ignorando blocos pulados", () => {
    const { segmentos, duracao } = montarTimeline(plano);
    expect(segmentos.map((s) => s.destinoInicio)).toEqual([0, 2, 3]);
    expect(duracao).toBe(5);
  });
  it("cada trecho dura um número inteiro de quadros, então a soma bate com o vídeo", () => {
    // 0,35 s = 10,5 quadros: o ffmpeg arredonda; a linha do tempo tem de arredondar igual
    const p = [bloco("A", Array.from({ length: 10 }, (_, i) => ({ arquivo: "a.mp4", inicio: i * 2, fim: i * 2 + 0.35 })))];
    const { segmentos, duracao } = montarTimeline(p);
    expect(segmentos.every((s) => Number.isInteger(s.quadros))).toBe(true);
    expect(duracao * 30).toBeCloseTo(segmentos.reduce((n, s) => n + s.quadros, 0), 1); // duracao vem arredondada a 1 ms
    expect(segmentos[3].destinoInicio * 30).toBeCloseTo(segmentos.slice(0, 3).reduce((n, s) => n + s.quadros, 0), 6);
  });
  it("converte tempo do bruto para o final", () => {
    const { segmentos } = montarTimeline(plano);
    expect(paraTimeline(segmentos, "a.mp4", 5.5)).toBe(2.5);
    expect(paraTimeline(segmentos, "a.mp4", 4)).toBeUndefined();
    expect(paraTimeline(segmentos, "b.mp4", 1)).toBe(4);
  });
  it("erra se o corte não tem arquivo", () => {
    expect(() => montarTimeline([bloco("X", [{ inicio: 0, fim: 1 }])])).toThrow(/planejar/);
  });
});

describe("gerarLegendas", () => {
  const t = tr("a.mp4", [
    w("Eu", 1.0, 1.2), w("passei", 1.2, 1.6), w("cinco", 1.6, 2.0), w("anos", 2.0, 2.4), w("no", 2.4, 2.5), w("suporte.", 2.5, 3.0),
    w("erro", 3.2, 3.6), // cortado
    w("Hoje", 5.0, 5.3), w("construo", 5.3, 5.8),
  ]);
  const plano = [bloco("A", [{ arquivo: "a.mp4", inicio: 1, fim: 3.05 }, { arquivo: "a.mp4", inicio: 4.9, fim: 6 }])];
  const legs = gerarLegendas(plano, [t]);

  it("usa só palavras que sobraram nos cortes, com 2–4 por legenda", () => {
    const textos = legs.map((l) => l.palavras.map((p) => p.texto).join(" "));
    expect(textos.join(" ")).not.toContain("erro");
    for (const l of legs) expect(l.palavras.length).toBeLessThanOrEqual(4);
    expect(textos).toEqual(["Eu passei cinco anos", "no suporte.", "Hoje construo"]);
  });
  it("os tempos estão na linha do tempo final", () => {
    expect(legs[0].inicio).toBe(0);
    const hoje = legs[2].palavras[0];
    expect(Math.abs(hoje.inicio - (2.05 + 0.1))).toBeLessThan(1 / 30); // 2,05 s do 1º corte + 0,1 até a palavra, com 1 quadro de tolerância do arredondamento
  });
});

describe("legendas: bordas e maiúsculas", () => {
  it("mantém a palavra cujo início foi aparado pelo ajuste do corte", () => {
    const t = tr("a.mp4", [w("Passei", 0, 1.28), w("cinco", 1.28, 1.6)]);
    const legs = gerarLegendas([bloco("A", [{ arquivo: "a.mp4", inicio: 0.74, fim: 1.7 }])], [t]);
    expect(legs[0].palavras.map((p) => p.texto)).toEqual(["Passei", "cinco"]);
  });
  it("abre com maiúscula depois de fim de frase, mesmo se o início foi descartado", () => {
    const t = tr("a.mp4", [w("Pronto.", 0, 0.5), w("não", 1, 1.3), w("funciona.", 1.3, 1.8)]);
    const legs = gerarLegendas([bloco("A", [{ arquivo: "a.mp4", inicio: 0, fim: 0.6 }, { arquivo: "a.mp4", inicio: 0.95, fim: 1.9 }])], [t]);
    expect(legs.map((l) => l.palavras[0].texto)).toEqual(["Pronto.", "Não"]);
  });
});

describe("SRT", () => {
  it("formata o tempo", () => {
    expect(tempoSrt(3661.5)).toBe("01:01:01,500");
    expect(tempoSrt(0)).toBe("00:00:00,000");
  });
  it("numera e prolonga a legenda até a próxima quando o intervalo é curto", () => {
    const srt = legendasParaSrt([
      { inicio: 0, fim: 1, palavras: [{ texto: "oi", inicio: 0, fim: 1 }, { texto: "você", inicio: 0.5, fim: 1 }] },
      { inicio: 1.2, fim: 2, palavras: [{ texto: "tudo", inicio: 1.2, fim: 2 }] },
    ]);
    expect(srt).toContain("1\n00:00:00,000 --> 00:00:01,200\noi você");
    expect(srt).toContain("2\n00:00:01,200 --> 00:00:02,000\ntudo");
  });
});

describe("palavras por vez", () => {
  const plano = [{ nome: "G", pulado: false, cortes: [{ arquivo: "a.mp4", inicio: 0, fim: 6 }], tela: [], descartes: [], duracao: 6 }] as never;
  const tr = [{ arquivo: "a.mp4", palavras: "um dois três quatro cinco seis".split(" ").map((w, i) => ({ palavra: w, inicio: i, fim: i + 0.9 })) }] as never;
  it("respeita o máximo escolhido", () => {
    expect(gerarLegendas(plano, tr, { max: 2, min: 2 }).every((l) => l.palavras.length <= 2)).toBe(true);
    expect(gerarLegendas(plano, tr, { max: 1, min: 1 }).every((l) => l.palavras.length === 1)).toBe(true);
  });
});
