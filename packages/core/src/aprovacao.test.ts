import { describe, expect, it } from "vitest";
import { aprovarPlano, avisosDoPlano, planoAprovado, revogarAprovacao } from "./aprovacao.js";
import { EpisodioSchema, type BlocoPlano } from "./schemas.js";

const bloco = (extra: Partial<BlocoPlano> = {}): BlocoPlano => ({
  nome: "Gancho", pulado: false, cortes: [{ inicio: 0, fim: 3 }], tela: [], descartes: [], duracao: 3, alvo: { inicio: 0, fim: 3 }, ...extra,
});
const episodio = (plano: BlocoPlano[], plan: "concluida" | "pendente" = "concluida") =>
  EpisodioSchema.parse({ slug: "ep", criadoEm: new Date().toISOString(), plano, etapas: { plano: plan } });

describe("aprovação do plano", () => {
  it("aprova e reconhece o plano aprovado", () => {
    const ep = aprovarPlano(episodio([bloco()]));
    expect(ep.etapas.aprovacao).toBe("concluida");
    expect(planoAprovado(ep)).toBe(true);
  });
  it("a aprovação perde a validade se o plano mudar", () => {
    const ep = aprovarPlano(episodio([bloco()]));
    expect(planoAprovado({ ...ep, plano: [bloco({ duracao: 4 })] })).toBe(false);
  });
  it("não aprova sem plano ou só com blocos pulados", () => {
    expect(() => aprovarPlano(episodio([], "pendente"))).toThrow();
    expect(() => aprovarPlano(episodio([bloco({ pulado: true })]))).toThrow();
  });
  it("revoga", () => {
    const ep = revogarAprovacao(aprovarPlano(episodio([bloco()])));
    expect(planoAprovado(ep)).toBe(false);
    expect(ep.etapas.aprovacao).toBe("pendente");
  });
  it("avisa de blocos pulados e duração fora do alvo", () => {
    const av = avisosDoPlano([bloco(), bloco({ nome: "Prova", pulado: true, motivoPulo: "x", duracao: 0, alvo: { inicio: 3, fim: 60 } })]);
    expect(av.some((a) => a.includes("PULADO"))).toBe(true);
    expect(av.some((a) => a.includes("fora do alvo"))).toBe(true);
    expect(avisosDoPlano([bloco()])).toEqual([]);
  });
});
