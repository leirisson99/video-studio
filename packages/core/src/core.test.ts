import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { criarEpisodio, criarWorkspace, EpisodioSchema, lerEpisodio, lerPerfil, PerfilSchema, salvarPerfil } from "./index.js";

describe("schemas", () => {
  it("aplica padrões no perfil", () => {
    const p = PerfilSchema.parse({ nome: "Ana" });
    expect(p.idioma).toBe("pt-BR");
    expect(p.codexImages).toBe(false);
  });

  it("rejeita slug inválido", () => {
    expect(() => EpisodioSchema.parse({ slug: "Ep 01", criadoEm: new Date().toISOString() })).toThrow();
  });
});

describe("workspace", () => {
  it("cria perfil e episódio e lê de volta", () => {
    const raiz = mkdtempSync(join(tmpdir(), "vs-"));
    criarWorkspace(raiz);
    salvarPerfil(PerfilSchema.parse({ nome: "Ana" }), raiz);
    expect(lerPerfil(raiz)?.nome).toBe("Ana");
    criarEpisodio("ep01-teste", {}, raiz);
    const ep = lerEpisodio("ep01-teste", raiz);
    expect(ep.etapas.aprovacao).toBe("pendente");
    expect(() => criarEpisodio("ep01-teste", {}, raiz)).toThrow();
  });
});
