import { describe, expect, it } from "vitest";
import { encaixarVideo, htmlTipografia, lugarDoTexto, movimentosDeCamera, origemDoZoom, zoomMaximo, type RostoNoTempo } from "./composicao-tipografia.js";
import { AjustesSchema, BlocoDeTextoSchema } from "./tipografia-meta.js";

const rostos: RostoNoTempo[] = [{ t: 0, box: [0.25, 0.41, 0.5, 0.31] }];
const bloco = (t: number, camera = "normal", texto = "servidores") => BlocoDeTextoSchema.parse({ posicao: "topo", atras: false, camera, linhas: [{ t, texto, papel: "k" }] });
const ajustes = AjustesSchema.parse({ posicao: "acima" });

describe("composição da tipografia", () => {
  it("sobe ou desce o vídeo sem abrir faixa preta", () => {
    const v = encaixarVideo(480, 1068, rostos);
    expect(v.topo).toBeLessThanOrEqual(0);
    expect(v.topo + v.altura).toBeGreaterThanOrEqual(1920);
  });
  it("zoom parte do topo da cabeça, que não sobe nem com aproximação", () => {
    const v = encaixarVideo(480, 1068, rostos);
    const o = origemDoZoom(v, rostos);
    expect(o.y).toBe(Math.round(v.topo + (0.41 - 0.48 * 0.31) * v.altura));
  });
  it("limita o zoom pelo queixo", () => {
    const v = encaixarVideo(480, 1068, rostos);
    const o = origemDoZoom(v, rostos);
    const queixo = v.topo + 0.72 * v.altura;
    expect(o.y + (queixo - o.y) * zoomMaximo(v, o.y, rostos)).toBeLessThanOrEqual(1781);
  });
  it("o texto fica inteiro acima da cabeça, encolhendo se for preciso", () => {
    const b = bloco(0);
    const folgado = lugarDoTexto(b, 700, 1600, ajustes);
    const apertado = lugarDoTexto(b, 310, 1600, ajustes);
    expect(folgado.topo + folgado.tamanhos[0] * 1.15).toBeLessThanOrEqual(700);
    expect(apertado.tamanhos[0]).toBeLessThan(folgado.tamanhos[0]);
    expect(apertado.topo).toBeGreaterThanOrEqual(139);
  });
  it("cada movimento pedido vira zoom", () => {
    const m = movimentosDeCamera([{ inicio: 0, fim: 2, camera: "aproximar" }, { inicio: 2, fim: 3, camera: "afastar" }, { inicio: 3, fim: 4, camera: "normal" }], {});
    expect(m.map((x) => [x.de < x.para, x.de > x.para])).toEqual([[true, false], [false, true], [false, false]]);
  });
  it("só põe a transição se o efeito estiver disponível", () => {
    const base = { duracao: 5, tamanhoVideo: { largura: 480, altura: 1068 }, rostos, ajustes, fundo: "original", recorte: false, blocos: [bloco(0, "aproximar"), { ...bloco(2), transicao: "wipe" as const }] };
    expect(htmlTipografia({ ...base, fx: {} })).not.toContain('id="wipe"');
    const h = htmlTipografia({ ...base, fx: { wipe: { duracao: 0.4 } } });
    expect(h).toContain('id="wipe"');
    expect(h).toContain("servidores");
    expect(h).not.toContain("pessoa.webm");
  });
});

describe("formato deitado", () => {
  const bloco = { posicao: "topo" as const, camera: "normal" as const, transicao: "nenhuma" as const, som: "nenhum" as const, atras: false, linhas: [{ t: 0, texto: "suporte", papel: "k" as const }] };
  const q = { largura: 1920, altura: 1080 };
  const ajustes = { escala: 1, posicao: "auto" as const };
  it("sem espaço em cima, o texto vai para o lado do rosto", () => {
    const l = lugarDoTexto(bloco, 80, 900, ajustes, q, { de: 700, ate: 1100 });
    expect(l.esquerda).toBeGreaterThan(1100);
    expect(l.esquerda + l.largura).toBeLessThanOrEqual(1920);
  });
  it("com espaço, fica acima da cabeça", () => {
    const l = lugarDoTexto(bloco, 500, 900, ajustes, q, { de: 700, ate: 1100 });
    expect(l.acima).toBe(true);
  });
});
