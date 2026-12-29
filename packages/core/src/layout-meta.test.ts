import { describe, expect, it } from "vitest";
import { ajusteNaCaixa, caixasDoLayout } from "./layout-meta.js";

const Q = { largura: 1920, altura: 1080 };

describe("caixasDoLayout", () => {
  it("dividido: duas caixas iguais lado a lado, abaixo da legenda de cima", () => {
    const { camera, conteudo } = caixasDoLayout("dividido", Q, { topo: 80, altura: 100 });
    expect(conteudo).not.toBeNull();
    expect(camera.w).toBe(conteudo!.w);
    expect(camera.x + camera.w).toBeLessThan(conteudo!.x);
    expect(camera.y).toBeGreaterThanOrEqual(80 + 100);
    expect(conteudo!.x + conteudo!.w).toBeLessThanOrEqual(1920);
    expect(camera.y + camera.h).toBeLessThanOrEqual(1080);
  });
  it("legenda embaixo: as caixas ficam acima dela", () => {
    const { camera } = caixasDoLayout("dividido", Q, { topo: 900, altura: 100 });
    expect(camera.y + camera.h).toBeLessThanOrEqual(900);
  });
  it("câmera pequena: conteúdo grande e câmera dentro dele, no canto", () => {
    const { camera, conteudo } = caixasDoLayout("camera-pequena", Q, { topo: 80, altura: 100 });
    expect(camera.w).toBeLessThan(conteudo!.w / 3);
    expect(camera.x + camera.w).toBeLessThanOrEqual(conteudo!.x + conteudo!.w);
    expect(camera.y + camera.h).toBeLessThanOrEqual(conteudo!.y + conteudo!.h);
  });
  it("só câmera: quadro todo e sem conteúdo", () => {
    expect(caixasDoLayout("camera", Q, { topo: 80, altura: 100 })).toEqual({ camera: { x: 0, y: 0, w: 1920, h: 1080 }, conteudo: null });
  });
});

describe("ajusteNaCaixa", () => {
  it("bruto vertical numa caixa mais larga: cobre a largura e mantém o rosto à vista", () => {
    const a = ajusteNaCaixa(480, 1068, { w: 880, h: 800 }, 0.4);
    expect(a.width).toBe(880);
    expect(a.left).toBe(0);
    expect(a.top).toBeLessThanOrEqual(0);
    expect(a.top + a.height).toBeGreaterThanOrEqual(800);
  });
  it("bruto em paisagem: cobre a altura e centra", () => {
    const a = ajusteNaCaixa(1920, 1080, { w: 880, h: 800 });
    expect(a.height).toBe(800);
    expect(a.left).toBeLessThan(0);
    expect(a.top).toBe(0);
  });
});
