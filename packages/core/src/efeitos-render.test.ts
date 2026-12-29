import { describe, expect, it } from "vitest";
import { EFEITOS_PADRAO } from "./efeitos-meta.js";
import { EFEITOS_DO_RENDER, efeitosDeRender } from "./efeitos-render.js";
import { ESTILO_PADRAO } from "./estilo-meta.js";
import { alturaAutomatica, enquadrar, htmlIndex, htmlLegendas, htmlTelas, montarGrupos, planoDeCamera, limiteSuperiorDoTexto, posicaoAtras, type Cartao } from "./projeto.js";
import type { Segmento } from "./legendas.js";

const seg = (bloco: string, ini: number, dur: number): Segmento => ({ bloco, arquivo: "a.mp4", origemInicio: 0, origemFim: dur, destinoInicio: ini, quadros: Math.round(dur * 30) });
const segs = [seg("Gancho", 0, 4), seg("Gancho", 4, 3), seg("Prova", 7, 5), seg("CTA", 12, 4)];
const titulo: Cartao = { id: "t1", tipo: "titulo", bloco: "Prova", inicio: 8, fim: 11, textos: ["Antes → Depois"], entradas: [8] };
const fx = efeitosDeRender(EFEITOS_PADRAO);

describe("efeitos no render", () => {
  it("traduz os efeitos ligados e ignora os desligados", () => {
    expect(fx.maskReveal).toEqual({ duracao: 0.42, atraso: 0.08 });
    expect(fx.grain?.opacidade).toBe(0.06);
    expect(fx.corteZoom?.escala).toBe(1.07);
    const sem = efeitosDeRender(EFEITOS_PADRAO.map((e) => (e.id === "grain" ? { ...e, ativo: false } : e)));
    expect(sem.grain).toBeUndefined();
  });
  it("todo efeito que o render aplica está marcado como aplicado no catálogo", () => {
    for (const id of EFEITOS_DO_RENDER) expect(EFEITOS_PADRAO.find((e) => e.id === id)?.status, id).toBe("aplicado");
  });
  it("câmera: pullback na abertura, zoom in no título, zoom out no último bloco", () => {
    const c = planoDeCamera(segs, [titulo], ESTILO_PADRAO, fx);
    expect(c.movimentos.map((m) => [m.tempo, m.de, m.para])).toEqual([[0, 1.8, 1], [8, 1, 1.25], [12, 1.25, 1.07]]);
  });
  it("sem efeitos, o zoom dos cortes continua o punch-in antigo", () => {
    const c = planoDeCamera(segs, [titulo], ESTILO_PADRAO);
    expect(c.movimentos).toEqual([]);
    expect(c.bases.map((b) => b.escala)).toEqual([1, 1.07, 1, 1.07]);
  });
  it("o index usa fromTo (seguro ao pular quadros) e põe o granulado por cima", () => {
    const h = htmlIndex({ duracao: 16, video: { largura: 1080, altura: 1920, topo: 0 }, segmentos: segs, estilo: ESTILO_PADRAO, titulo: "x", fx, cartoes: [titulo] });
    expect(h).toContain('tl.fromTo("#cam", { scale: 1.8');
    expect(h).toContain('id="grao"');
    expect(h).toContain('ease: "steps(192)"');
    expect(h).not.toContain("Math.random");
  });
  it("sem efeitos o index não muda: sem granulado", () => {
    const h = htmlIndex({ duracao: 16, video: { largura: 1080, altura: 1920, topo: 0 }, segmentos: segs, estilo: ESTILO_PADRAO, titulo: "x" });
    expect(h).not.toContain("grao");
    expect(h).toContain('tl.set("#cam", { scale: 1.07');
  });
  it("título com mask reveal: uma linha por vez, com atraso", () => {
    const h = htmlTelas([titulo], ESTILO_PADRAO, 16, fx);
    expect(h).toContain('id="t1l0"');
    expect(h).toContain('tl.fromTo("#t1l1", { clipPath: "inset(0 0 100% 0)"');
    expect(h).toContain("text-shadow: 0 0 32px rgba(255,214,10,0.45)");
    expect(h).toContain('"expo.out"');
  });
  it("sem efeitos, as telas ficam como antes", () => {
    const h = htmlTelas([titulo], ESTILO_PADRAO, 16);
    expect(h).toContain('ease: "power2.out"');
    expect(h).not.toContain("clipPath");
  });
  it("split text: cada palavra entra no tempo dela", () => {
    const g = montarGrupos([{ inicio: 1, fim: 2, palavras: [{ texto: "Oi", inicio: 1, fim: 1.4 }, { texto: "tudo", inicio: 1.5, fim: 2 }] }], 10, ESTILO_PADRAO);
    const h = htmlLegendas(g, ESTILO_PADRAO, fx);
    expect(h).toContain('tl.fromTo("#lg0w1", { opacity: 0, y: 18 }');
    expect(h).toContain("display: inline-block; opacity: 0;");
  });
});

describe("camadas: texto atrás da pessoa", () => {
  const video = { largura: 1080, altura: 1920, topo: 0 };
  it("com recorte, o index empilha vídeo, títulos atrás, pessoa, textos e legendas, com o mesmo zoom", () => {
    const h = htmlIndex({ duracao: 16, video, segmentos: segs, estilo: ESTILO_PADRAO, titulo: "x", fx, cartoes: [titulo], recorte: true });
    const ordem = ['id="cam"', 'id="telas-atras"', 'id="cam2"', 'id="telas"', 'id="legendas"', 'id="grao"'].map((t) => h.indexOf(t));
    expect(ordem.every((i) => i > 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
    expect(h).toContain('src="assets/pessoa.webm"');
    expect(h).toContain('tl.fromTo("#cam, #cam2"');
  });
  it("sem recorte, nada de camada extra", () => {
    const h = htmlIndex({ duracao: 16, video, segmentos: segs, estilo: ESTILO_PADRAO, titulo: "x", fx, cartoes: [titulo] });
    expect(h).not.toContain("cam2");
    expect(h).not.toContain("telas-atras");
  });
  it("o cartão atrás da pessoa não tem vidro, é maior e fica na altura do rosto", () => {
    const h = htmlTelas([titulo], ESTILO_PADRAO, 16, fx, { t1: { topo: 400, tamanho: 120 } });
    expect(h).toContain('data-composition-id="telas-atras"');
    expect(h).toContain('window.__timelines["telas-atras"]');
    expect(h).toContain("card titulo clip atras");
    expect(h).toMatch(/font-size:1[0-4]\dpx/);
  });
  it("posição pela cabeça: com espaço acima fica acima dela; com enquadramento fechado devolve null", () => {
    const video = { largura: 1080, altura: 1920, topo: 0 };
    const aberto = posicaoAtras("Antes → Depois", { x: 0.3, y: 0.45, w: 0.4, h: 0.2 }, video);
    expect(aberto).not.toBeNull();
    expect(aberto!.topo).toBeGreaterThanOrEqual(288);
    expect(aberto!.topo).toBeLessThan(0.45 * 1920); // começa acima do rosto
    expect(posicaoAtras("Antes → Depois", { x: 0.3, y: 0.15, w: 0.4, h: 0.2 }, video)).toBeNull();
    expect(posicaoAtras("Antes → Depois", undefined, video)).toBeNull();
  });
  it("o efeito entra no render e está marcado como aplicado", () => {
    expect(fx.textoAtras).toEqual({ maximo: 1 });
  });
});

describe("altura automática do vídeo", () => {
  const tam = { largura: 1080, altura: 2403 }; // selfie 480x1068 escalada para 1080 de largura
  const rosto = { x: 0.2, y: 0.38, w: 0.64, h: 0.29 };
  it("desce o vídeo o bastante para o título caber acima da cabeça", () => {
    const topo = alturaAutomatica(["SUPORTE → IA"], rosto, tam, ESTILO_PADRAO);
    expect(topo).toBeDefined();
    expect(topo!).toBeGreaterThan(-440);
    expect(topo!).toBeLessThanOrEqual(0);
    const v = enquadrar(tam.largura, tam.altura, { video: { ...ESTILO_PADRAO.video, topo: topo! } });
    expect(posicaoAtras("SUPORTE → IA", rosto, v)).not.toBeNull(); // agora cabe
  });
  it("com a legenda no topo, o título começa abaixo dela", () => {
    const min = limiteSuperiorDoTexto(ESTILO_PADRAO);
    expect(min).toBeGreaterThan(400); // legenda em 300 + altura + folga
    const topo = alturaAutomatica(["SUPORTE → IA"], rosto, tam, ESTILO_PADRAO, min)!;
    const v = enquadrar(tam.largura, tam.altura, { video: { ...ESTILO_PADRAO.video, topo } });
    expect(posicaoAtras("SUPORTE → IA", rosto, v, min)!.topo).toBeGreaterThanOrEqual(min);
  });
  it("não mexe quando já há espaço, nem sem medida do rosto", () => {
    expect(alturaAutomatica(["Oi"], { x: 0.2, y: 0.7, w: 0.4, h: 0.1 }, { largura: 1080, altura: 1920 }, ESTILO_PADRAO)).toBeUndefined();
    expect(alturaAutomatica(["Oi"], undefined, tam, ESTILO_PADRAO)).toBeUndefined();
  });
  it("não desce a ponto de o queixo sair da tela", () => {
    expect(alturaAutomatica(["SUPORTE → IA"], { x: 0.2, y: 0.8, w: 0.6, h: 0.3 }, { largura: 1080, altura: 1920 }, ESTILO_PADRAO)).toBeUndefined();
  });
});

describe("wipe, glitch e motion blur", () => {
  it("começam desligados no catálogo e viram parâmetros do render quando ligados", async () => {
    const { EFEITOS_PADRAO } = await import("./efeitos-meta.js");
    const lista = EFEITOS_PADRAO;
    for (const id of ["wipe", "glitch", "motion-blur"]) expect(lista.find((e) => e.id === id)).toMatchObject({ ativo: false, status: "aplicado" });
    expect(efeitosDeRender(lista).wipe).toBeUndefined();
    const ligados = lista.map((e) => (["wipe", "glitch", "motion-blur"].includes(e.id) ? { ...e, ativo: true } : e));
    const fx = efeitosDeRender(ligados);
    expect(fx.wipe?.duracao).toBeCloseTo(0.42);
    expect(fx.glitch).toMatchObject({ duracao: 0.16, deslocamento: 8, maximo: 2 });
    expect(fx.motionBlur?.raio).toBe(9);
  });
});
