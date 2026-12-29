import { describe, expect, it } from "vitest";
import { ajustarBordas, ehEnchimento, gerarCortes, montarPlano, montarPrompt, validarAlinhamento, type AlinhamentoLLM } from "./alinhamento.js";
import { parseRoteiro } from "./roteiro.js";
import type { Palavra, Transcricao } from "./transcricao.js";

const w = (palavra: string, inicio: number, fim: number): Palavra => ({ palavra, inicio, fim });

describe("ehEnchimento", () => {
  it("pega éé/hum/ahn e deixa o 'é' sozinho", () => {
    for (const x of ["éé", "Éé,", "hum", "Hmm", "ahn", "ãh"]) expect(ehEnchimento(x)).toBe(true);
    for (const x of ["é", "e", "hoje", "um"]) expect(ehEnchimento(x)).toBe(false);
  });
});

describe("gerarCortes", () => {
  // 0 Olá 0.5–0.9 | 1 mundo 1.0–1.4 | (pausa de 1s) | 2 hoje 2.4–2.8
  const p = [w("Olá", 0.5, 0.9), w("mundo", 1.0, 1.4), w("hoje", 2.4, 2.8)];

  it("mantém pausas curtas e corta as longas, com folga", () => {
    const c = gerarCortes(p, 0, 2, [], 3);
    expect(c).toEqual([
      { inicio: 0.42, fim: 1.52 },
      { inicio: 2.32, fim: 2.92 },
    ]);
  });

  it("a folga nunca invade a palavra vizinha", () => {
    const colado = [w("a", 0, 0.5), w("b", 0.52, 1), w("c", 1.0, 1.4)];
    const c = gerarCortes(colado, 0, 2, [{ de: 1, ate: 1 }], 2);
    expect(c[0].fim).toBeLessThanOrEqual(0.51);
    expect(c[1].inicio).toBeGreaterThanOrEqual(1.0 - 0.0001);
  });

  it("quebra o trecho onde há descarte, mesmo com pausa curta", () => {
    const q = [w("um", 0, 0.3), w("erro", 0.35, 0.7), w("dois", 0.75, 1.1)];
    const c = gerarCortes(q, 0, 2, [{ de: 1, ate: 1 }], 1.2);
    expect(c).toHaveLength(2);
  });

  it("remove enchimento sozinho", () => {
    const e = [w("oi", 0, 0.3), w("éé", 0.35, 0.8), w("tudo", 0.85, 1.2)];
    expect(gerarCortes(e, 0, 2, [], 1.3)).toHaveLength(2);
  });

  it("não passa de 0 nem da duração", () => {
    const c = gerarCortes([w("oi", 0.02, 0.5)], 0, 0, [], 0.55);
    expect(c[0].inicio).toBe(0);
    expect(c[0].fim).toBe(0.55);
  });
});

const roteiro = parseRoteiro(`# T
## Gancho (0–3s)
**Fala:** "Frase."
**Tela:** "Texto A"
## Prova (3–9s)
**Fala:** [pendente]
## CTA (9–12s)
**Fala:** "Fim."
**Tela:** "Comenta"
`);
const t: Transcricao = {
  arquivo: "/x/take1.mp4",
  idioma: "pt",
  duracao: 6,
  modelo: "medium",
  palavras: [w("Frase", 0.5, 1), w("erro", 1.1, 1.5), w("Frase", 1.6, 2), w("Fim", 4, 4.5)],
  segmentos: [],
  silencios: [],
};

describe("montarPrompt", () => {
  it("não envia blocos incompletos ao Claude", () => {
    const pr = montarPrompt(roteiro, [t]);
    expect(pr).toContain("Gancho");
    expect(pr).toContain("CTA");
    expect(pr).not.toContain("Prova");
    expect(pr).toContain("[0]Frase");
  });
});

const llm: AlinhamentoLLM = {
  blocos: [
    {
      nome: "Gancho", gravado: true,
      trechos: [{ arquivo: 0, palavraInicio: 0, palavraFim: 2 }],
      descartar: [{ arquivo: 0, de: 0, ate: 1, motivo: "recomeço" }],
      tela: [{ item: 0, arquivo: 0, palavra: 2 }],
      motivoTake: "único",
    },
    {
      nome: "CTA", gravado: true,
      trechos: [{ arquivo: 0, palavraInicio: 3, palavraFim: 3 }],
      descartar: [],
      tela: [{ item: 0, arquivo: 0, palavra: 3 }],
      motivoTake: "único",
    },
  ],
};

describe("validarAlinhamento", () => {
  it("aceita resposta coerente", () => {
    expect(validarAlinhamento(llm, roteiro, [t])).toEqual([]);
  });
  it("acusa índice fora do arquivo e bloco ausente", () => {
    const ruim: AlinhamentoLLM = { blocos: [{ ...llm.blocos[0], trechos: [{ arquivo: 0, palavraInicio: 0, palavraFim: 99 }] }] };
    const erros = validarAlinhamento(ruim, roteiro, [t]);
    expect(erros.some((e) => e.includes("inválida"))).toBe(true);
    expect(erros.some((e) => e.includes('"CTA" ausente'))).toBe(true);
  });
  it("acusa sobreposição, arquivo inexistente e gravado sem trechos", () => {
    const sobre: AlinhamentoLLM = { blocos: [llm.blocos[0], { ...llm.blocos[1], trechos: [{ arquivo: 0, palavraInicio: 1, palavraFim: 3 }] }] };
    expect(validarAlinhamento(sobre, roteiro, [t]).some((e) => e.includes("sobrepõe"))).toBe(true);
    const semArq: AlinhamentoLLM = { blocos: [{ ...llm.blocos[0], trechos: [{ arquivo: 7, palavraInicio: 0, palavraFim: 1 }] }, llm.blocos[1]] };
    expect(validarAlinhamento(semArq, roteiro, [t]).some((e) => e.includes("não existe"))).toBe(true);
    const vazio: AlinhamentoLLM = { blocos: [{ ...llm.blocos[0], trechos: [] }, llm.blocos[1]] };
    expect(validarAlinhamento(vazio, roteiro, [t]).some((e) => e.includes("sem trechos"))).toBe(true);
  });
  it("acusa tela e descarte fora dos trechos do bloco", () => {
    const ruim: AlinhamentoLLM = {
      blocos: [{ ...llm.blocos[0], tela: [{ item: 0, arquivo: 0, palavra: 3 }], descartar: [{ arquivo: 0, de: 2, ate: 5, motivo: "x" }] }, llm.blocos[1]],
    };
    expect(validarAlinhamento(ruim, roteiro, [t]).length).toBeGreaterThanOrEqual(2);
  });
});

describe("montarPlano", () => {
  const plano = montarPlano(roteiro, llm, [t]);
  it("mantém a ordem do roteiro e pula o bloco com colchetes", () => {
    expect(plano.map((b) => [b.nome, b.pulado])).toEqual([["Gancho", false], ["Prova", true], ["CTA", false]]);
    expect(plano[1].motivoPulo).toMatch(/colchetes/);
  });
  it("usa o texto da tela do roteiro e o tempo da palavra", () => {
    expect(plano[0].tela).toEqual([{ texto: "Texto A", arquivo: "take1.mp4", entraEm: 1.6 }]);
    expect(plano[0].descartes[0].texto).toBe("Frase erro");
    expect(plano[0].take).toBe("take1.mp4");
  });
  it("calcula a duração depois dos cortes", () => {
    expect(plano[0].duracao).toBeGreaterThan(0.3);
    expect(plano[0].duracao).toBeLessThan(0.6);
  });
  it("monta um bloco a partir de trechos de arquivos diferentes, na ordem dada", () => {
    const t2: Transcricao = { ...t, arquivo: "/x/take2.mp4", palavras: [w("Abertura", 0.3, 0.9)], duracao: 1.2 };
    const dois: AlinhamentoLLM = {
      blocos: [
        {
          ...llm.blocos[0],
          trechos: [{ arquivo: 1, palavraInicio: 0, palavraFim: 0 }, { arquivo: 0, palavraInicio: 2, palavraFim: 2 }],
          descartar: [],
          tela: [{ item: 0, arquivo: 0, palavra: 2 }],
        },
        llm.blocos[1],
      ],
    };
    expect(validarAlinhamento(dois, roteiro, [t, t2])).toEqual([]);
    const p = montarPlano(roteiro, dois, [t, t2])[0];
    expect(p.take).toBe("take2.mp4 + take1.mp4");
    expect(p.cortes.map((c) => c.arquivo)).toEqual(["take2.mp4", "take1.mp4"]);
  });
});

describe("ajustarBordas", () => {
  // passo 0,1s: ruído (-55 dB) até 0,8s; fala (-30 dB) de 0,8 a 2,0s; ruído depois
  const db = Array.from({ length: 30 }, (_, i) => (i >= 8 && i < 20 ? -30 : -55));
  const energia = { passo: 0.1, db };

  it("puxa o início para onde a fala realmente começa, deixando folga", () => {
    const c = ajustarBordas({ inicio: 0, fim: 2.5 }, energia);
    expect(c.inicio).toBeCloseTo(0.7, 2);
  });
  it("puxa o fim para onde a fala termina", () => {
    const c = ajustarBordas({ inicio: 0, fim: 2.5 }, energia);
    expect(c.fim).toBeCloseTo(2.12, 2);
  });
  it("não mexe quando a borda já está na fala", () => {
    expect(ajustarBordas({ inicio: 1, fim: 1.8 }, energia)).toEqual({ inicio: 1, fim: 1.8 });
  });
  it("nunca estende o corte para fora", () => {
    const c = ajustarBordas({ inicio: 0.78, fim: 2.02 }, energia);
    expect(c.inicio).toBeGreaterThanOrEqual(0.78);
    expect(c.fim).toBeLessThanOrEqual(2.02);
  });
  it("ignora um estalo isolado de ruído antes da fala", () => {
    const comEstalo = db.map((v, i) => (i === 3 ? -30 : v));
    expect(ajustarBordas({ inicio: 0, fim: 2.5 }, { passo: 0.1, db: comEstalo }).inicio).toBeCloseTo(0.7, 2);
  });
  it("sem energia suficiente devolve o corte original", () => {
    expect(ajustarBordas({ inicio: 0, fim: 1 }, { passo: 0.1, db: [-30] })).toEqual({ inicio: 0, fim: 1 });
  });
});
