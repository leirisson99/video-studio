import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { criarCarrossel, criarEpisodio, adicionarSkill } from "@videos-studio/core";
import { iniciarEpisodio, listarDeCarrosseis, listarEpisodios, mostrarCarrossel, resumoDoEpisodio, skillsDoUsuario, verTarefa } from "./ferramentas.js";

const novo = () => {
  const raiz = mkdtempSync(join(tmpdir(), "mcp-"));
  return { raiz, repo: raiz };
};

describe("ferramentas do MCP", () => {
  it("lista episódios e nunca marca como aprovado sem aprovação", () => {
    const c = novo();
    expect(listarEpisodios(c)).toEqual([]);
    criarEpisodio("ep01-teste", { titulo: "Teste" }, c.raiz);
    const [e] = listarEpisodios(c) as { slug: string; planoAprovado: boolean; proximaEtapa: string; situacao: string }[];
    expect(e.slug).toBe("ep01-teste");
    expect(e.planoAprovado).toBe(false);
    expect(e.proximaEtapa).toBe("transcricao");
    expect(resumoDoEpisodio("ep01-teste", c).situacao).toBe("em preparo");
  });
  it("carrosséis e skills", () => {
    const c = novo();
    criarCarrossel("meu", { titulo: "Meu" }, c.raiz);
    expect(listarDeCarrosseis(c)).toHaveLength(1);
    expect(mostrarCarrossel("meu", c).titulo).toBe("Meu");
    adicionarSkill({ conteudo: "# Estilo\ntexto" }, c.raiz);
    expect(skillsDoUsuario(c)).toEqual([{ id: "estilo", nome: "Estilo", ligada: false, etapas: ["plano", "capa", "carrossel"] }]);
  });
  it("iniciar_episodio recusa caminhos que não existem ou de tipo errado", () => {
    const c = novo();
    expect(() => iniciarEpisodio({ roteiro: "/nao/existe.md", bruto: "/x" }, c)).toThrow(/não encontrado/);
    writeFileSync(join(c.raiz, "r.pdf"), "x");
    expect(() => iniciarEpisodio({ roteiro: join(c.raiz, "r.pdf"), bruto: c.raiz }, c)).toThrow(/\.md/);
  });
  it("ver_tarefa rejeita ids com caminho", () => {
    const c = novo();
    expect(() => verTarefa("../../etc/passwd", c)).toThrow(/inválido/);
    mkdirSync(join(c.raiz, "workspace", "tarefas-mcp"), { recursive: true });
    writeFileSync(join(c.raiz, "workspace", "tarefas-mcp", "t1.log"), "oi\n__FIM__0\n");
    expect(verTarefa("t1", c).situacao).toBe("terminou");
  });
});
