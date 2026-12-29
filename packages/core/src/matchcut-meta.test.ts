import { describe, expect, it } from "vitest";
import { alinharRostos } from "./matchcut-meta.js";

const video = { largura: 1080, altura: 1920, topo: 0 };
const o = { x: 540, y: 960 };
describe("alinharRostos", () => {
  it("amplia o plano que entra quando o rosto dele é menor", () => {
    const a = alinharRostos({ saida: { x: 0.3, y: 0.3, w: 0.4, h: 0.2 }, entrada: { x: 0.3, y: 0.3, w: 0.3, h: 0.15 } }, 1, 1, video, o);
    expect(a).not.toBeNull();
    expect(a!.escala).toBeGreaterThan(1);
    expect(a!.escala).toBeLessThanOrEqual(1.3);
  });
  it("nunca encolhe nem passa do máximo", () => {
    const a = alinharRostos({ saida: { x: 0.1, y: 0.3, w: 0.1, h: 0.1 }, entrada: { x: 0.3, y: 0.3, w: 0.5, h: 0.3 } }, 1, 1, video, o);
    if (a) expect(a.escala).toBeGreaterThanOrEqual(1);
    const b = alinharRostos({ saida: { x: 0.2, y: 0.3, w: 0.9, h: 0.5 }, entrada: { x: 0.3, y: 0.3, w: 0.1, h: 0.1 } }, 1, 1, video, o);
    expect(b!.escala).toBeLessThanOrEqual(1.3);
  });
  it("devolve null quando o ajuste é minúsculo ou a medida é inválida", () => {
    const r = { x: 0.3, y: 0.3, w: 0.3, h: 0.2 };
    expect(alinharRostos({ saida: r, entrada: r }, 1, 1, video, o)).toBeNull();
    expect(alinharRostos({ saida: r, entrada: { ...r, w: 0 } }, 1, 1, video, o)).toBeNull();
  });
});
