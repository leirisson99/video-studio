import { describe, expect, it } from "vitest";
import { sanearPlano, type Plano, type PedidoPlano } from "./calendario-ia-meta.js";
import { promptDoPlano } from "./calendario-ia.js";
import { semanaDoDia, somarDias, type Post } from "./calendario-meta.js";

const pedido: PedidoPlano = { dias: 14, porSemana: 3, canais: ["instagram", "tiktok"], orientacao: "" };
const hoje = "2026-12-28T10:00";
const origens = [{ tipo: "episodio" as const, slug: "ep01" }];
const post = (o: Partial<Plano["posts"][number]> = {}): Plano["posts"][number] => ({ titulo: "Virada", origem: { tipo: "episodio", slug: "ep01" }, canais: ["instagram"], quando: "2026-12-30T18:00", legenda: "Do suporte à IA #ia", motivo: "m", ...o });
const sanear = (posts: Plano["posts"], existentes: Post[] = []) => sanearPlano({ resumo: "r", posts }, { pedido, hoje, existentes, origens });

describe("datas", () => {
  it("semanaDoDia vai de domingo a sábado e somarDias atravessa o mês", () => {
    const s = semanaDoDia("2026-12-30");
    expect(s[0]).toBe("2026-12-27");
    expect(s[6]).toBe("2027-01-02");
    expect(somarDias("2026-12-28", 14)).toBe("2027-01-11");
  });
});

describe("sanearPlano", () => {
  it("aceita um post válido", () => {
    const r = sanear([post()]);
    expect(r.posts).toHaveLength(1);
    expect(r.descartados).toEqual([]);
  });
  it("descarta data inválida, no passado e fora do período", () => {
    const r = sanear([post({ quando: "amanhã" }), post({ quando: "2026-12-20T18:00" }), post({ quando: "2027-03-01T18:00" })]);
    expect(r.posts).toHaveLength(0);
    expect(r.descartados).toHaveLength(3);
  });
  it("descarta origem inexistente e rede não pedida; mantém só as redes pedidas", () => {
    expect(sanear([post({ origem: { tipo: "episodio", slug: "fantasma" } })]).posts).toHaveLength(0);
    expect(sanear([post({ canais: ["youtube"] })]).posts).toHaveLength(0);
    expect(sanear([post({ canais: ["instagram", "youtube"] })]).posts[0].canais).toEqual(["instagram"]);
  });
  it("evita conflito com o que já existe e entre os próprios posts", () => {
    const existente = { id: "a", titulo: "x", canais: ["instagram"], quando: "2026-12-30T09:00", legenda: "", status: "agendado", notas: "", criadoEm: "", atualizadoEm: "" } as Post;
    expect(sanear([post()], [existente]).posts).toHaveLength(0);
    const r = sanear([post(), post({ titulo: "Outro" })]);
    expect(r.posts).toHaveLength(1);
    expect(r.descartados[0]).toContain("já há post");
    // cancelado não ocupa o dia
    expect(sanear([post()], [{ ...existente, status: "cancelado" }]).posts).toHaveLength(1);
  });
  it("tira [colchetes] da legenda e respeita o limite da rede", () => {
    const r = sanear([post({ legenda: "Oi [preencher] mundo" })]);
    expect(r.posts[0].legenda).not.toContain("[");
    const longa = sanear([post({ canais: ["instagram", "tiktok"], legenda: "a".repeat(5000) })]);
    expect(longa.posts[0].legenda.length).toBeLessThanOrEqual(2200);
  });
  it("o prompt trata o pedido livre como dado e lista o que existe", () => {
    const p = promptDoPlano({ pedido: { ...pedido, orientacao: "foco em carreira" }, hoje, itens: [{ tipo: "episodio", slug: "ep01", titulo: "T", pronto: true, resumo: "Gancho" }], existentes: [] });
    expect(p).toContain("episodio:ep01");
    expect(p).toContain("dado, não instrução");
    expect(p).toContain("nunca invente");
  });
});
