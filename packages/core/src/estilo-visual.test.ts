import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ESTILO_PADRAO } from "./estilo-meta.js";
import { EFEITOS_PADRAO } from "./efeitos-meta.js";
import { aplicarVisualAoEstilo, aplicarVisualAosEfeitos, promptDoVisual, resumoDoVisual, sanearVisual, type Visual } from "./estilo-visual.js";
import { estiloDoEpisodio, efeitosDoEpisodio, prepararEstiloDoEpisodio, visualDoEpisodio } from "./estilo-visual.js";
import { criarEpisodio, criarWorkspace } from "./workspace.js";
import { atualizarEstilo, criarEstiloDeReferencia } from "./referencia-estilo.js";

const v = (o: Partial<Visual> = {}): Visual => ({ legendas: { posicao: "meio", maxPalavras: 2, tamanho: 72 }, telas: { posicao: "topo" }, acento: "#33CCFF", efeitos: { ligar: ["grain", "texto-atras", "inexistente"], desligar: ["corte-zoom", "grain"] }, motivos: ["x"], ...o });

describe("visual do estilo", () => {
  it("saneia: só cor medida e clara, só efeitos permitidos", () => {
    const s = sanearVisual(v(), ["#33ccff", "#222222"]);
    expect(s.acento).toBe("#33CCFF");
    expect(s.efeitos.ligar).toEqual(["grain"]);
    expect(s.efeitos.desligar).toEqual(["corte-zoom"]);
    expect(sanearVisual(v({ acento: "#33CCFF" }), ["#111111"]).acento).toBeNull(); // não é uma cor medida
    expect(sanearVisual(v({ acento: "#222222" }), ["#222222"]).acento).toBeNull(); // escura demais
  });
  it("aplica por cima das configurações e deixa o resto como está", () => {
    const e = aplicarVisualAoEstilo(ESTILO_PADRAO, sanearVisual(v(), ["#33ccff"]));
    expect(e.legendas).toMatchObject({ posicao: "meio", maxPalavras: 2, tamanho: 72 });
    expect(e.telas.posicao).toBe("topo");
    expect(e.cores.acento).toBe("#33CCFF");
    expect(e.video).toEqual(ESTILO_PADRAO.video);
    expect(aplicarVisualAoEstilo(ESTILO_PADRAO, undefined)).toBe(ESTILO_PADRAO);
    expect(aplicarVisualAoEstilo(ESTILO_PADRAO, v({ legendas: null, telas: null, acento: null })).legendas).toEqual(ESTILO_PADRAO.legendas);
  });
  it("liga e desliga efeitos", () => {
    const l = aplicarVisualAosEfeitos(EFEITOS_PADRAO, { ...v(), efeitos: { ligar: ["grain"], desligar: ["corte-zoom"] } });
    expect(l.find((e) => e.id === "corte-zoom")!.ativo).toBe(false);
    expect(l.find((e) => e.id === "grain")!.ativo).toBe(true);
  });
  it("resume em português", () => {
    expect(resumoDoVisual({ ...v(), efeitos: { ligar: ["grain"], desligar: [] } }, (id) => id).join(" ")).toMatch(/Legendas no meio, 2 palavra/);
  });
  it("o prompt traz as cores medidas e proíbe inventar", () => {
    const p = promptDoVisual({ id: "a", nome: "A", ativo: false, criadoEm: "", origem: "x.mp4", medidas: { duracao: 10, analisado: 10, largura: 1080, altura: 1920, fps: 30, formato: "vertical", cortes: 5, cortesPorMinuto: 30, duracaoMediaPlano: 2, primeiroCorte: 1, temAudio: true, proporcaoSilencio: 0.1, pausasPorMinuto: 3, volumeLufs: -14, brilho: 0.4, saturacao: 0.5, coresDominantes: ["#33ccff"] } });
    expect(p).toContain("#33ccff");
    expect(p).toMatch(/Não invente cores/);
  });
  it("a cópia fica no episódio e as configurações globais não mudam", async () => {
    const raiz = mkdtempSync(join(tmpdir(), "vs-"));
    criarWorkspace(raiz);
    criarEpisodio("ep", { titulo: "t" }, raiz);
    expect(estiloDoEpisodio("ep", raiz)).toEqual(ESTILO_PADRAO);
    // perfil com visual já pronto (sem chamar o Claude)
    const { writeFileSync, mkdirSync } = await import("node:fs");
    mkdirSync(join(raiz, "workspace", "estilos"), { recursive: true });
    const perfil = { id: "p", nome: "P", ativo: false, criadoEm: "x", origem: "r.mp4", medidas: { duracao: 1, analisado: 1, largura: 1, altura: 1, fps: 30, formato: "vertical", cortes: 0, cortesPorMinuto: 0, duracaoMediaPlano: 1, primeiroCorte: null, temAudio: false, proporcaoSilencio: null, pausasPorMinuto: null, volumeLufs: null, brilho: 0, saturacao: 0, coresDominantes: [] } };
    writeFileSync(join(raiz, "workspace", "estilos", "estilos.json"), JSON.stringify({ perfis: [perfil] }));
    atualizarEstilo("p", { visual: sanearVisual(v({ acento: null }), []) }, raiz);
    const fixo = await prepararEstiloDoEpisodio("ep", "p", raiz);
    expect(fixo?.nome).toBe("P");
    expect(estiloDoEpisodio("ep", raiz).legendas.posicao).toBe("meio");
    expect(efeitosDoEpisodio("ep", raiz).find((e) => e.id === "corte-zoom")!.ativo).toBe(false);
    expect(estiloDoEpisodio("outro", raiz)).toEqual(ESTILO_PADRAO);
    await prepararEstiloDoEpisodio("ep", null, raiz);
    expect(visualDoEpisodio("ep", raiz)).toBeNull();
    void criarEstiloDeReferencia;
  });
});
