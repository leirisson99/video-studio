import { describe, expect, it } from "vitest";
import { cadeiaDeAudio, montarFiltro, parseLoudnorm } from "./corte.js";
import { ESTILO_PADRAO } from "./estilo.js";
import type { Segmento } from "./legendas.js";

const seg = (arquivo: string, a: number, b: number, d: number): Segmento => ({ bloco: "X", arquivo, origemInicio: a, origemFim: b, destinoInicio: d, quadros: Math.round((b - a) * 30) });

describe("montarFiltro", () => {
  const f = montarFiltro([seg("a.mp4", 0.5, 2, 0), seg("b.mp4", 1, 1.5, 1.5)], ["a.mp4", "b.mp4"], 481, 1067);
  it("corta cada trecho do arquivo certo e concatena", () => {
    expect(f).toContain("[0:v]trim=start=0.500:duration=1.700");
    expect(f).toContain("[1:a]atrim=start=1.000:duration=0.500000");
    expect(f).toContain("[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]");
  });
  it("uniformiza o tamanho em medidas pares, com fps e fades de emenda", () => {
    expect(f).toContain("scale=482:1068");
    expect(f).toContain("fps=30");
    expect(f).toContain("afade=t=out:st=1.494000:d=0.006");
  });
  it("força exatamente N quadros por trecho (1,5 s = 45 quadros)", () => {
    expect(f).toContain("trim=end_frame=45");
    expect(f).toContain("trim=end_frame=15");
  });
  it("erra se o arquivo não foi passado ao ffmpeg", () => {
    expect(() => montarFiltro([seg("c.mp4", 0, 1, 0)], ["a.mp4"], 480, 1068)).toThrow(/sem entrada/i);
  });
});

describe("áudio", () => {
  it("mede na primeira passada e aplica linear com as medidas na segunda", () => {
    expect(cadeiaDeAudio(ESTILO_PADRAO)).toContain("loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json");
    const m = parseLoudnorm('ruído\n{\n "input_i" : "-38.2",\n "input_tp" : "-20.1",\n "input_lra" : "5.0",\n "input_thresh" : "-49.0",\n "target_offset" : "0.4"\n}\n');
    const c = cadeiaDeAudio(ESTILO_PADRAO, m);
    expect(c).toContain("highpass=f=80,afftdn");
    expect(c).toContain("measured_I=-38.2");
    expect(c).toContain("linear=true");
  });
  it("erra sem medidas", () => {
    expect(() => parseLoudnorm("nada")).toThrow();
  });
});
