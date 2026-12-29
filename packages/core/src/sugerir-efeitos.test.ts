import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EFEITOS_PADRAO } from "./efeitos-meta.js";
import { converterSugestoes, promptDeEfeitos, sugerirEfeitosDoEstilo } from "./sugerir-efeitos.js";
import type { PerfilEstilo } from "./referencia-estilo.js";

const perfil = {
  id: "ref", nome: "Reel X", ativo: false, criadoEm: "", origem: "x.mp4",
  medidas: { cortesPorMinuto: 40, duracaoMediaPlano: 1.5 },
  descricao: { resumo: "Rápido", legendas: "No topo, 3 palavras", textoNaTela: "Títulos grandes", enquadramento: "Rosto de frente", transicoes: "Flash branco em cada corte" },
} as unknown as PerfilEstilo;

describe("sugestões de efeito", () => {
  it("o prompt traz a observação, os efeitos existentes e proíbe copiar conteúdo", () => {
    const p = promptDeEfeitos(perfil, EFEITOS_PADRAO.map((e) => ({ nome: e.nome, descricao: e.descricao })), ["Corte pausas"], ["Flash branco"]);
    expect(p).toContain("Flash branco em cada corte");
    expect(p).toContain("Mask reveal");
    expect(p).toContain("nunca conteúdo");
    expect(p).toContain("Corte pausas");
    expect(p).toContain("JÁ faz sempre");
  });
  it("limpa a resposta: limites, chaves, duplicados e máximo de 4", () => {
    const base = { categoria: "transicao" as const, descricao: "d", uso: "u", previa: "glitch" as const, motivo: "porque" };
    const out = converterSugestoes(
      {
        efeitos: [
          { ...base, nome: "Flash", parametros: [{ chave: "Duração Total", rotulo: "Duração", valor: 900, unidade: "ms", min: 50, max: 300 }, { chave: "Duração Total", rotulo: "Repetida", valor: 1, unidade: "ms", min: 0, max: 2 }] },
          { ...base, nome: "flash", parametros: [] },
          ...["A", "B", "C", "D", "E"].map((nome) => ({ ...base, nome, parametros: [] })),
        ],
      },
      "Reel X",
    );
    expect(out).toHaveLength(4);
    expect(out[0].efeito.parametros).toHaveLength(1);
    expect(out[0].efeito.parametros[0]).toMatchObject({ chave: "duracao_total", valor: 300 });
    expect(out[0].efeito.fonte).toBe("Referência: Reel X");
    expect(out[0].efeito.status).toBe("planejado");
  });
  it("recusa estilo inexistente ou sem descrição, sem chamar o Claude", async () => {
    const raiz = mkdtempSync(join(tmpdir(), "se-"));
    await expect(sugerirEfeitosDoEstilo("nao", { raiz })).rejects.toThrow(/não encontrado/);
  });
});
