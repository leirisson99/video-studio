import { describe, expect, it } from "vitest";
import { montarTimeline } from "./legendas.js";
import { diagnosticar, gerarRelatorio, sugestoesParaProximaGravacao, visuaisDeBroll } from "./relatorio.js";
import { parseRoteiro } from "./roteiro.js";
import { EpisodioSchema, type BlocoPlano } from "./schemas.js";
import type { Palavra, Transcricao } from "./transcricao.js";

const w = (palavra: string, inicio: number, fim: number, prob = 0.9): Palavra => ({ palavra, inicio, fim, prob });
const t = (arquivo: string, palavras: Palavra[], duracao = 20): Transcricao => ({ arquivo: `/b/${arquivo}`, idioma: "pt", duracao, modelo: "m", palavras, segmentos: [], silencios: [] });

const roteiro = parseRoteiro(`# Roteiro T
**Capa:** "X"
## Gancho (0–3s)
**Fala:** "Oi."
**Visual:** você olhando pra câmera, corte seco.
## Contexto (3–12s)
**Fala:** "Contexto."
**Visual (B-roll opcional):** cabo de rede, terminal.
## Promessa (12–30s)
**Fala:** "Promessa."
`);

const bloco = (nome: string, cortes: BlocoPlano["cortes"], extra: Partial<BlocoPlano> = {}): BlocoPlano => ({
  nome, pulado: false, cortes, tela: [], descartes: [], take: "a.mp4", motivoTake: "único take", duracao: cortes.reduce((s, c) => s + c.fim - c.inicio, 0), alvo: { inicio: 0, fim: 3 }, ...extra,
});

const ep = EpisodioSchema.parse({
  slug: "ep-t", criadoEm: "2026-12-28T10:00:00.000Z",
  plano: [
    bloco("Gancho", [{ arquivo: "a.mp4", inicio: 0, fim: 3 }]),
    bloco("Contexto", [{ arquivo: "a.mp4", inicio: 4, fim: 8 }], { take: "a.mp4 + b.mp4", descartes: [{ texto: "erro aqui", motivo: "tropeço" }], alvo: { inicio: 3, fim: 12 } }),
    { nome: "Promessa", pulado: true, motivoPulo: "não encontrado na gravação", cortes: [], tela: [], descartes: [], duracao: 0, alvo: { inicio: 12, fim: 30 } },
  ],
  etapas: { plano: "concluida" },
  execucao: {
    transcricao: { modelo: "medium", glossario: "Termos: IA.", arquivos: 2 },
    plano: { custoUsd: 0.033, em: "2026-12-28T10:00:00.000Z" },
    projeto: { hyperframes: "0.10.80", duracao: 7, cortes: 2, loudnessAntes: -38.8, loudnessDepois: -14 },
    capa: { tempo: 0.5, escolhidoPor: "claude" },
  },
});
const trans = [t("a.mp4", [w("Oi", 0.2, 0.5), w("vaga.", 4.5, 6.2), w("ia", 6.5, 6.7, 0.12), w("fim", 7, 7.4)])];

describe("diagnosticar", () => {
  const { segmentos } = montarTimeline(ep.plano);
  const d = diagnosticar(segmentos, trans);
  it("acha palavra esticada dentro dos cortes, com o tempo no vídeo final", () => {
    expect(d.longas).toHaveLength(1);
    expect(d.longas[0].texto).toBe("vaga.");
    expect(d.longas[0].tempo).toBeCloseTo(3.5, 1); // 3s do gancho + 0.5 dentro do 2º corte
  });
  it("acha palavra de baixa confiança", () => {
    expect(d.incertas.map((p) => p.texto)).toEqual(["ia"]);
  });
  it("ignora palavras que foram cortadas", () => {
    const fora = diagnosticar(segmentos, [t("a.mp4", [w("longa", 9, 11, 0.1)])]);
    expect(fora.longas).toEqual([]);
    expect(fora.incertas).toEqual([]);
  });
});

describe("visuaisDeBroll", () => {
  it("separa B-roll de instrução de enquadramento", () => {
    expect(visuaisDeBroll(roteiro)).toEqual([{ bloco: "Contexto", visual: "cabo de rede, terminal." }]);
  });
});

describe("gerarRelatorio", () => {
  const md = gerarRelatorio({
    ep, roteiro, transcricoes: trans, agora: new Date("2026-12-28T12:00:00Z"),
    entregaveis: [{ nome: "ep-t-final.mp4", caminho: "x", existe: false }, { nome: "ep-t-capa.png", caminho: "y", existe: true }],
  });
  it("tem todas as seções que o CLAUDE.md pede", () => {
    for (const s of ["Takes escolhidos por bloco", "Skills e ferramentas por etapa", "Blocos do registry usados", "B-rolls gerados", "Duração final", "Blocos pulados ou com problema", "O que não foi possível e por quê", "Sugestões para a próxima gravação"]) {
      expect(md).toContain(`## ${s}`);
    }
  });
  it("registra o que cada etapa fez, sem inventar", () => {
    expect(md).toContain("modelo `medium`");
    expect(md).toContain("HyperFrames 0.10.80");
    expect(md).toContain("-38.8 → -14 LUFS");
    expect(md).toContain("escolhido pelo Claude");
  });
  it("avisa o que está pendente ou foi pulado", () => {
    expect(md).toContain("**Promessa** foi pulado");
    expect(md).toContain("Plano aprovado: **ainda não**");
    expect(md).toContain("Render final: **pendente**");
    expect(md).toContain("**fora do alvo**"); // 7s contra 30s
  });
  it("admite o que o sistema ainda não faz", () => {
    expect(md).toContain("**B-roll:**");
    expect(md).toContain("cabo de rede, terminal");
    expect(md).not.toContain("você olhando");
    expect(md).toContain("**Correção de cor leve:**");
  });
  it("lista os takes gravados que ficaram de fora", () => {
    const sobra = gerarRelatorio({ ep, roteiro, transcricoes: [...trans, t("sobrou.mp4", [w("x", 0, 1)])], entregaveis: [], agora: new Date("2026-12-28T12:00:00Z") });
    expect(sobra).toContain("não usados**: `sobrou.mp4`");
    expect(md).not.toContain("não usados");
  });
  it("marca os entregáveis", () => {
    expect(md).toContain("- [ ] `ep-t-final.mp4`");
    expect(md).toContain("- [x] `ep-t-capa.png`");
  });
});

describe("sugestões", () => {
  it("só sugere o que os dados mostram", () => {
    const d = diagnosticar(montarTimeline(ep.plano).segmentos, trans);
    const s = sugestoesParaProximaGravacao(ep, d, 20, 7);
    expect(s.some((x) => x.includes("Promessa"))).toBe(true);
    expect(s.some((x) => x.includes("2 takes diferentes"))).toBe(true);
    expect(s.some((x) => x.includes("-38.8 LUFS"))).toBe(true);
    expect(sugestoesParaProximaGravacao(EpisodioSchema.parse({ slug: "x", criadoEm: "2026-12-28T10:00:00.000Z" }), { longas: [], incertas: [] }, 0, 0)).toEqual([]);
  });
});
