import { describe, expect, it } from "vitest";
import { ESTILO_PADRAO, EstiloSchema, avisosDeLayout, posicaoDasTelas, topoDaLegenda } from "./estilo.js";
import { montarTimeline } from "./legendas.js";
import { enquadrar, origemDaCamera, esc, formatarTitulo, htmlIndex, htmlLegendas, htmlTelas, montarCartoes, montarGrupos, tamanhoDaLegenda } from "./projeto.js";
import type { BlocoPlano } from "./schemas.js";
import { EFEITOS_PADRAO } from "./efeitos-meta.js";
import { efeitosDeRender } from "./efeitos-render.js";
import type { Cartao } from "./projeto.js";

const bloco = (nome: string, cortes: BlocoPlano["cortes"], tela: BlocoPlano["tela"] = []): BlocoPlano => ({
  nome, pulado: false, cortes, tela, descartes: [], duracao: cortes.reduce((s, c) => s + c.fim - c.inicio, 0),
});

describe("formatarTitulo", () => {
  it("separa em duas linhas na seta, a segunda em destaque", () => {
    const t = formatarTitulo("SUPORTE → IA");
    expect(t.linhas).toEqual([{ texto: "SUPORTE", acento: false }, { texto: "→ IA", acento: true }]);
    expect(t.tamanho).toBe(104);
  });
  it("separa depois da pergunta e troca o emoji que a fonte não tem", () => {
    const t = formatarTitulo("Veio do suporte? Comenta 👇");
    expect(t.linhas.map((l) => l.texto)).toEqual(["Veio do suporte?", "Comenta ↓"]);
    expect(t.linhas[1].acento).toBe(true);
  });
  it("texto simples fica em uma linha; texto longo reduz a fonte", () => {
    expect(formatarTitulo("5 anos de suporte e infra").linhas).toHaveLength(1);
    expect(formatarTitulo("uma frase de tela bem comprida mesmo, sem fim").tamanho).toBe(72);
  });
});

describe("enquadrar", () => {
  it("usa a largura toda e sobe o rosto como no guia", () => {
    expect(enquadrar(480, 1068, ESTILO_PADRAO)).toEqual({ largura: 1080, altura: 2403, topo: -440 });
  });
  it("não deixa o vídeo deixar de cobrir o quadro", () => {
    expect(enquadrar(1080, 1920, ESTILO_PADRAO).topo).toBe(0);
  });
});

describe("legendas", () => {
  it("reduz a fonte quando o balão passaria da faixa segura", () => {
    expect(tamanhoDaLegenda(["oi", "tudo"], 64)).toBe(64);
    expect(tamanhoDaLegenda(["construindo", "inteligência", "artificial,"], 64)).toBeLessThan(64);
  });
});

describe("cartões de tela", () => {
  const plano = [
    bloco("Gancho", [{ arquivo: "a.mp4", inicio: 1, fim: 4 }], [{ texto: "SUPORTE → IA", arquivo: "a.mp4", entraEm: 1.2 }]),
    bloco("Virada", [{ arquivo: "b.mp4", inicio: 0, fim: 6 }], [
      { texto: "Um", arquivo: "b.mp4", entraEm: 0.5 },
      { texto: "Dois", arquivo: "b.mp4", entraEm: 2.5 },
      { texto: "Três", arquivo: "b.mp4", entraEm: 4.5 },
    ]),
    bloco("Sem tela", [{ arquivo: "b.mp4", inicio: 8, fim: 9 }]),
    { ...bloco("Pulado", []), pulado: true, tela: [{ texto: "x", entraEm: 1 }] },
  ];
  const { segmentos, duracao } = montarTimeline(plano);
  const cartoes = montarCartoes(plano, segmentos, duracao, ESTILO_PADRAO);

  it("cria cartão só para blocos gravados com tela", () => {
    expect(cartoes.map((c) => [c.bloco, c.tipo])).toEqual([["Gancho", "titulo"], ["Virada", "lista"]]);
  });
  it("sincroniza com a fala, na linha do tempo editada", () => {
    expect(cartoes[0].inicio).toBe(0.2); // 1.2 no bruto = 0.2 no final
    expect(cartoes[1].entradas).toEqual([3.5, 5.5, 7.5]); // bloco começa em 3s
  });
  it("a lista fica até o fim do bloco e os itens entram em ordem", () => {
    expect(cartoes[1].fim).toBeCloseTo(9, 2);
    expect([...cartoes[1].entradas]).toEqual([...cartoes[1].entradas].sort((a, b) => a - b));
  });
  it("o HTML tem tudo escrito nas tags e mata o cartão no fim", () => {
    const h = htmlTelas(cartoes, ESTILO_PADRAO, duracao);
    expect(h).toContain('id="t1" class="card titulo clip"');
    expect(h).toContain('data-start="0.2"');
    expect(h).toContain('<div class="ln">SUPORTE</div><div class="ln acc">→ IA</div>');
    expect(h).toContain('id="t2i3"');
    expect(h).toContain('tl.set("#t2", { opacity: 0 }');
    expect(h).toContain(".card.lista { background: none");
    expect(h).toContain("top:900px");
    expect(h).toContain("top:760px");
  });
});

describe("htmlIndex / htmlLegendas", () => {
  it("alterna o punch-in a cada corte e declara a duração", () => {
    const plano = [bloco("A", [{ arquivo: "a.mp4", inicio: 0, fim: 2 }, { arquivo: "a.mp4", inicio: 3, fim: 5 }, { arquivo: "a.mp4", inicio: 6, fim: 8 }])];
    const { segmentos } = montarTimeline(plano);
    const h = htmlIndex({ duracao: 6, video: enquadrar(480, 1068, ESTILO_PADRAO), segmentos, estilo: ESTILO_PADRAO, titulo: "x" });
    expect(h).toContain('data-duration="6"');
    expect(h).toContain("scale: 1.07");
    expect((h.match(/tl\.set\("#cam"/g) ?? []).length).toBe(3);
    expect(h).toContain('data-has-audio="true"');
    expect(h).toContain("top: -440px");
  });
  it("legendas: palavra atual em amarelo e cada grupo termina com hard kill", () => {
    const grupos = montarGrupos([{ inicio: 0.5, fim: 1.5, palavras: [{ texto: "Oi", inicio: 0.5, fim: 0.9 }, { texto: "você", inicio: 0.9, fim: 1.5 }] }], 10, ESTILO_PADRAO);
    const h = htmlLegendas(grupos, ESTILO_PADRAO);
    expect(h).toContain('id="lg0w1"');
    expect(h).toContain('"#lg0w1", { color: "#FFD60A" }');
    expect(h).toContain('tl.set("#lg0", { opacity: 0 }');
    expect(h).toContain("top: 300px");
  });
  it("nunca abre legenda no frame 0", () => {
    const g = montarGrupos([{ inicio: 0, fim: 1, palavras: [{ texto: "Oi", inicio: 0, fim: 1 }] }], 10, ESTILO_PADRAO);
    expect(g[0].inicio).toBeGreaterThanOrEqual(0.1);
  });
  it("um grupo termina antes de o próximo começar", () => {
    const g = montarGrupos(
      [
        { inicio: 1, fim: 2, palavras: [{ texto: "a", inicio: 1, fim: 2 }] },
        { inicio: 2, fim: 3, palavras: [{ texto: "b", inicio: 2, fim: 3 }] },
      ],
      10,
      ESTILO_PADRAO,
    );
    expect(g[0].fim).toBeLessThan(g[1].inicio);
  });
  it("escapa texto para HTML", () => {
    expect(esc('<b>"a" & b</b>')).toBe("&lt;b&gt;&quot;a&quot; &amp; b&lt;/b&gt;");
  });
});

describe("posição da legenda e do texto da tela", () => {
  const com = (legendas: object, telas: object = {}) => EstiloSchema.parse({ legendas, telas });
  it("o padrão é legenda no topo (fora da faixa do app) e texto da tela embaixo", () => {
    expect(topoDaLegenda(ESTILO_PADRAO)).toBe(300);
    expect(posicaoDasTelas(ESTILO_PADRAO)).toBe("inferior");
    expect(avisosDeLayout(ESTILO_PADRAO)).toEqual([]);
  });
  it("legenda no meio ou embaixo deixa o texto da tela no topo", () => {
    expect(topoDaLegenda(com({ posicao: "meio" }))).toBe(907);
    expect(topoDaLegenda(com({ posicao: "inferior" }))).toBe(1130);
    expect(posicaoDasTelas(com({ posicao: "meio" }))).toBe("topo");
    expect(avisosDeLayout(com({ posicao: "inferior" }))).toEqual([]);
  });
  it("personalizada usa o topo em pixels e avisa quando entra na faixa do app", () => {
    const e = com({ posicao: "personalizada", topo: 100 });
    expect(topoDaLegenda(e)).toBe(100);
    expect(avisosDeLayout(e).join(" ")).toMatch(/faixa de cima/);
  });
  it("avisa quando legenda e texto da tela ficam no mesmo lugar", () => {
    const e = com({ posicao: "topo" }, { posicao: "topo" });
    expect(avisosDeLayout(e).join(" ")).toMatch(/cobrir/);
  });
  it("o HTML das telas usa a posição calculada", () => {
    const h = htmlTelas([{ id: "t1", tipo: "titulo", inicio: 1, fim: 4, textos: ["Oi"], entradas: [] } as never], ESTILO_PADRAO, 10);
    expect(h).toContain("top:900px");
  });
});

describe("wipe, glitch e motion blur no HTML", () => {
  const plano = [
    bloco("Gancho", [{ arquivo: "a.mp4", inicio: 0, fim: 3 }]),
    bloco("Virada", [{ arquivo: "a.mp4", inicio: 4, fim: 7 }]),
    bloco("CTA", [{ arquivo: "a.mp4", inicio: 8, fim: 11 }]),
  ];
  const { segmentos, duracao } = montarTimeline(plano);
  const ligados = EFEITOS_PADRAO.map((e) => (["wipe", "glitch", "motion-blur"].includes(e.id) ? { ...e, ativo: true } : e));
  const fx = efeitosDeRender(ligados);
  const h = htmlIndex({ duracao, video: enquadrar(480, 1068, ESTILO_PADRAO), segmentos, estilo: ESTILO_PADRAO, titulo: "x", fx });

  it("a faixa atravessa a tela em cada troca de bloco, sem tweens sobrepostos", () => {
    expect(h).toContain('id="wipe"');
    expect((h.match(/tl\.fromTo\("#wipe"/g) ?? []).length).toBe(2); // Gancho→Virada e Virada→CTA
    expect(h).toContain("immediateRender: false");
  });
  it("a falha só entra na troca para a virada e respeita o máximo", () => {
    expect(h).toContain('id="glitch"');
    expect((h.match(/tl\.fromTo\("#glitch"/g) ?? []).length).toBe(1);
    expect(h).toContain('tl.set("#cam", { skewX: 0 }, 0)');
  });
  it("sem os efeitos ligados nada disso aparece", () => {
    const sem = htmlIndex({ duracao, video: enquadrar(480, 1068, ESTILO_PADRAO), segmentos, estilo: ESTILO_PADRAO, titulo: "x", fx: efeitosDeRender(EFEITOS_PADRAO) });
    expect(sem).not.toContain('id="wipe"');
    expect(sem).not.toContain('id="glitch"');
  });
  it("o texto entra borrado e fica nítido", () => {
    const cartoes: Cartao[] = [{ id: "t1", tipo: "titulo", bloco: "Gancho", textos: ["OI"], inicio: 0.2, fim: 3, entradas: [] }];
    expect(htmlTelas(cartoes, ESTILO_PADRAO, 10, fx)).toContain('"#t1 .big", { filter: "blur(9px)" }');
    expect(htmlTelas(cartoes, ESTILO_PADRAO, 10, efeitosDeRender(EFEITOS_PADRAO))).not.toContain("blur(9px)");
  });
});

describe("parallax, match cut e track matte", () => {
  const plano = [
    bloco("Gancho", [{ arquivo: "a.mp4", inicio: 0, fim: 3 }]),
    bloco("Virada", [{ arquivo: "a.mp4", inicio: 4, fim: 7 }]),
  ];
  const { segmentos, duracao } = montarTimeline(plano);
  const ligar = (ids: string[]) => efeitosDeRender(EFEITOS_PADRAO.map((e) => (ids.includes(e.id) ? { ...e, ativo: true } : e)));
  const video = enquadrar(480, 1068, ESTILO_PADRAO);
  const rosto = { x: 0.3, y: 0.2, w: 0.3, h: 0.2 };

  it("começam desligados", () => {
    const f = efeitosDeRender(EFEITOS_PADRAO);
    expect(f.parallax).toBeFalsy();
    expect(f.matchCut).toBeFalsy();
    expect(f.trackMatte).toBeFalsy();
  });
  it("match cut alinha o rosto que entra, sem tweens sobrepostos", () => {
    const h = htmlIndex({ duracao, video, segmentos, estilo: ESTILO_PADRAO, titulo: "x", fx: ligar(["match-cut"]),
      rostosNasTrocas: [{ i: 1, saida: rosto, entrada: { x: 0.35, y: 0.25, w: 0.2, h: 0.15 } }] });
    expect(h).toContain("power2.out");
  });
  it("sem medidas, match cut não escreve nada", () => {
    const h = htmlIndex({ duracao, video, segmentos, estilo: ESTILO_PADRAO, titulo: "x", fx: ligar(["match-cut"]) });
    expect(h).not.toContain("power2.out\" }, ");
  });
  it("track matte põe o vídeo dentro das letras", () => {
    const cartoes: Cartao[] = [{ id: "t1", tipo: "titulo", bloco: "Gancho", textos: ["OI MUNDO"], inicio: 0.2, fim: 3, entradas: [] }];
    const h = htmlTelas(cartoes, ESTILO_PADRAO, 10, ligar(["track-matte"]), undefined, video);
    expect(h).toContain("<clipPath");
    expect(h).toContain('id="t1v"');
    expect(htmlTelas(cartoes, ESTILO_PADRAO, 10, efeitosDeRender(EFEITOS_PADRAO), undefined, video)).not.toContain("<clipPath");
  });
});

describe("B-roll no HTML", () => {
  const plano = [bloco("Gancho", [{ arquivo: "a.mp4", inicio: 0, fim: 3 }]), bloco("Prova", [{ arquivo: "a.mp4", inicio: 4, fim: 12 }])];
  const { segmentos, duracao } = montarTimeline(plano);
  const video = enquadrar(480, 1068, ESTILO_PADRAO);
  const br = [
    { id: "br1", asset: "broll-1.png", tipo: "imagem" as const, inicio: 5, duracao: 2.5, bloco: "Prova", arquivo: "t.png", caixa: { x: 120, y: 468, w: 840, h: 600 }, motivo: "m", desfocadas: 2 },
    { id: "br2", asset: "broll-2.mp4", tipo: "video" as const, inicio: 8, duracao: 2, bloco: "Prova", arquivo: "v.mp4", caixa: { x: 120, y: 468, w: 840, h: 600 }, motivo: "m", desfocadas: null },
  ];
  it("põe a mídia na zona segura, entre a câmera e os textos, e tira os textos enquanto cobre", () => {
    const h = htmlIndex({ duracao, video, segmentos, estilo: ESTILO_PADRAO, titulo: "x", broll: br });
    expect(h).toContain('<img id="br1m" class="clip" src="assets/broll-1.png" data-start="5" data-duration="2.5"');
    expect(h).toContain('<video id="br2m" class="clip" src="assets/broll-2.mp4" muted');
    expect(h.indexOf('id="br1"')).toBeLessThan(h.indexOf('id="telas"'));
    expect(h).toContain('tl.set("#telas", { opacity: 0 }, 5)');
    expect(h).toContain('tl.set("#telas", { opacity: 1 }, 7.5)');
    expect((h.match(/tl\.fromTo\("#br1"/g) ?? []).length).toBe(1);
  });
  it("sem B-roll nada muda", () => {
    const h = htmlIndex({ duracao, video, segmentos, estilo: ESTILO_PADRAO, titulo: "x" });
    expect(h).not.toContain('class="brw"');
    expect(h).not.toContain('"#telas", { opacity');
  });
});

describe("quadro (retrato ou paisagem)", () => {
  const plano = [bloco("Gancho", [{ arquivo: "a.mp4", inicio: 0, fim: 3 }]), bloco("Prova", [{ arquivo: "a.mp4", inicio: 4, fim: 12 }])];
  const { segmentos, duracao } = montarTimeline(plano);
  const paisagem = { largura: 1920, altura: 1080 };
  const fx = efeitosDeRender(EFEITOS_PADRAO.map((e) => (e.id === "wipe" ? { ...e, ativo: true } : e)));

  it("sem informar o quadro vale o retrato de sempre", () => {
    const h = htmlIndex({ duracao, video: enquadrar(480, 1068, ESTILO_PADRAO), segmentos, estilo: ESTILO_PADRAO, titulo: "x", fx });
    expect(h).toContain('data-resolution="portrait"');
    expect(h).toContain("width: 1080px; height: 1920px");
    expect(h).toContain('data-width="1080" data-height="1920"');
    expect(h).toContain("{ x: 1100, duration");
    expect(h).toContain("{ x: 2200, duration");
  });
  it("em paisagem o índice, os textos, as legendas e a capa usam 1920×1080", () => {
    const video = enquadrar(1920, 1080, ESTILO_PADRAO, paisagem);
    expect(video).toMatchObject({ largura: 1920, altura: 1080 });
    const h = htmlIndex({ duracao, video, segmentos, estilo: ESTILO_PADRAO, titulo: "x", fx, quadro: paisagem });
    expect(h).toContain('data-resolution="landscape"');
    expect(h).toContain("width=1920, height=1080");
    expect(h).toContain("{ x: 1940, duration");
    expect(h).not.toContain("height: 1920px");
    const cartoes: Cartao[] = [{ id: "t1", tipo: "titulo", bloco: "Gancho", textos: ["OI"], inicio: 0.2, fim: 3, entradas: [] }];
    expect(htmlTelas(cartoes, ESTILO_PADRAO, 10, fx, undefined, video, paisagem)).toContain('data-width="1920" data-height="1080"');
    expect(htmlLegendas(montarGrupos([], 10, ESTILO_PADRAO), ESTILO_PADRAO, fx, paisagem)).toContain('data-width="1920" data-height="1080"');
  });
  it("enquadramento: cada combinação de gravação e quadro", () => {
    const retrato = { largura: 1080, altura: 1920 };
    // retrato em retrato: como sempre (largura toda, topo do estilo)
    expect(enquadrar(480, 1068, ESTILO_PADRAO)).toEqual({ largura: 1080, altura: 2403, topo: -440 });
    // paisagem em paisagem: cobre o quadro
    expect(enquadrar(1920, 1080, ESTILO_PADRAO, paisagem)).toEqual({ largura: 1920, altura: 1080, topo: 0 });
    // paisagem em retrato: cobre a altura e corta os lados, centrado
    const p = enquadrar(1920, 1080, ESTILO_PADRAO, retrato);
    expect(p.altura).toBe(1920);
    expect(p.largura).toBeGreaterThan(1080);
    expect(p.esquerda).toBe(Math.round((1080 - p.largura) / 2));
    expect(p.largura + (p.esquerda ?? 0)).toBeGreaterThanOrEqual(1080);
    // retrato em paisagem: cabe inteiro na altura, centrado (os lados ficam vazios)
    const v = enquadrar(480, 1068, ESTILO_PADRAO, paisagem);
    expect(v).toMatchObject({ altura: 1080, topo: 0 });
    expect(v.largura).toBe(Math.round((1080 * 480) / 1068));
    expect(v.esquerda).toBe(Math.round((1920 - v.largura) / 2));
  });
  it("origem do zoom: a do estilo em retrato, o centro em paisagem", () => {
    expect(origemDaCamera(ESTILO_PADRAO)).toEqual({ x: ESTILO_PADRAO.video.origemX, y: ESTILO_PADRAO.video.origemY });
    expect(origemDaCamera(ESTILO_PADRAO, paisagem)).toEqual({ x: 960, y: 486 });
  });
});
