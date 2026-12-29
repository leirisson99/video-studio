import { describe, expect, it } from "vitest";
import { FORMATOS_DE_SAIDA, orientacaoDe, sanearSugestao, sugestaoInicial, zonaSegura } from "./formato-meta.js";

const blocos = [
  { nome: "Gancho", visual: "você olhando pra câmera", falas: "Você sabia?" },
  { nome: "Demonstração", visual: "tela do terminal", falas: "Olha esse exemplo de comando" },
  { nome: "CTA", visual: "", falas: "Segue aí" },
];

describe("formato", () => {
  it("o retrato mantém 1080×1920 e a zona segura de sempre", () => {
    expect(FORMATOS_DE_SAIDA.retrato).toMatchObject({ largura: 1080, altura: 1920 });
    expect(zonaSegura("retrato")).toEqual({ x: 120, y: 288, w: 768, h: 960 });
  });
  it("a paisagem é 1920×1080 e a zona segura cabe no quadro", () => {
    const z = zonaSegura("paisagem");
    expect(FORMATOS_DE_SAIDA.paisagem).toMatchObject({ largura: 1920, altura: 1080 });
    expect(z.x + z.w).toBeLessThanOrEqual(1920);
    expect(z.y + z.h).toBeLessThanOrEqual(1080);
  });
  it("identifica a orientação da gravação", () => {
    expect(orientacaoDe(1920, 1080)).toBe("paisagem");
    expect(orientacaoDe(1080, 1920)).toBe("retrato");
    expect(orientacaoDe(1080, 1080)).toBe("quadrado");
  });
});

describe("sugestaoInicial", () => {
  it("sem conteúdo para mostrar: retrato, câmera em todos os blocos", () => {
    const s = sugestaoInicial({ bruto: "retrato", temConteudo: false, temConteudoEmPaisagem: false, blocos });
    expect(s.formato).toBe("retrato");
    expect(s.blocos.every((b) => b.layout === "camera")).toBe(true);
  });
  it("com conteúdo e um bloco de demonstração: paisagem, dividido só nele, câmera no gancho e no CTA", () => {
    const s = sugestaoInicial({ bruto: "paisagem", temConteudo: true, temConteudoEmPaisagem: true, blocos });
    expect(s.formato).toBe("paisagem");
    expect(s.blocos.map((b) => b.layout)).toEqual(["camera", "dividido", "camera"]);
  });
  it("com conteúdo mas nenhum bloco que o peça: continua retrato", () => {
    const s = sugestaoInicial({ bruto: "retrato", temConteudo: true, temConteudoEmPaisagem: false, blocos: [blocos[0], blocos[2]] });
    expect(s.formato).toBe("retrato");
  });
});

describe("sanearSugestao", () => {
  it("cobre cada bloco uma vez, ignora nomes inventados e zera o layout no retrato", () => {
    const s = sanearSugestao({ formato: "retrato", motivo: "m", blocos: [{ bloco: "Demonstração", layout: "dividido", motivo: "" }, { bloco: "Fantasma", layout: "dividido", motivo: "" }] }, ["Gancho", "Demonstração"]);
    expect(s.blocos.map((b) => b.bloco)).toEqual(["Gancho", "Demonstração"]);
    expect(s.blocos.every((b) => b.layout === "camera")).toBe(true);
  });
  it("na paisagem mantém o layout, menos no gancho e no CTA", () => {
    const s = sanearSugestao({ formato: "paisagem", motivo: "m", blocos: [{ bloco: "Gancho", layout: "dividido", motivo: "" }, { bloco: "Demo", layout: "camera-pequena", motivo: "" }] }, ["Gancho", "Demo"]);
    expect(s.blocos.map((b) => b.layout)).toEqual(["camera", "camera-pequena"]);
  });
});
