import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adicionarConexao, atualizarConexao, avisosDaConexao, excluirConexao, instrucoesDeConexoes, listarConexoes, mascarar, mcpParaEtapa, paraTela, slugDeConexao } from "./conexoes.js";

const raiz = () => mkdtempSync(join(tmpdir(), "cx-"));
const stdio = { nome: "Meu Servidor", tipo: "stdio" as const, comando: "node", args: ["servidor.js"], env: { TOKEN: "segredo-123456" } };

/** Simula um teste bem-sucedido, sem abrir processo: grava as ferramentas descobertas. */
function comFerramentas(r: string, id: string) {
  const f = join(r, "workspace", "conexoes", "conexoes.json");
  const j = JSON.parse(readFileSync(f, "utf8"));
  j.conexoes.find((c: { id: string }) => c.id === id).descobertas = [{ nome: "buscar", descricao: "" }, { nome: "apagar", descricao: "" }];
  writeFileSync(f, JSON.stringify(j));
}

describe("conexões MCP", () => {
  it("nasce desligada, sem ferramentas liberadas, com arquivo só do dono", () => {
    const r = raiz();
    const c = adicionarConexao(stdio, r);
    expect(c).toMatchObject({ id: "meu-servidor", ativa: false, permitidas: [] });
    expect(statSync(join(r, "workspace", "conexoes", "conexoes.json")).mode & 0o077).toBe(0);
  });
  it("id repetido ganha sufixo; entradas inválidas são recusadas", () => {
    const r = raiz();
    adicionarConexao(stdio, r);
    expect(adicionarConexao(stdio, r).id).toBe("meu-servidor-2");
    expect(() => adicionarConexao({ nome: "x", tipo: "stdio" }, r)).toThrow(/comando/);
    expect(() => adicionarConexao({ nome: "x", tipo: "http", url: "http://exemplo.com/mcp" }, r)).toThrow(/https/);
    expect(adicionarConexao({ nome: "local", tipo: "http", url: "http://localhost:8080/mcp" }, r).id).toBe("local");
    expect(() => adicionarConexao({ nome: " ", tipo: "stdio", comando: "x" }, r)).toThrow();
  });
  it("só liga com ferramentas testadas e liberadas", () => {
    const r = raiz();
    const c = adicionarConexao(stdio, r);
    expect(() => atualizarConexao(c.id, { ativa: true }, r)).toThrow(/Teste a conexão/);
    expect(() => atualizarConexao(c.id, { permitidas: ["buscar"] }, r)).toThrow(/desconhecida/);
    comFerramentas(r, c.id);
    atualizarConexao(c.id, { permitidas: ["buscar"] }, r);
    expect(atualizarConexao(c.id, { ativa: true, etapas: ["plano", "carrossel"] }, r).ativa).toBe(true);
  });
  it("entrega ao Claude só o que está ligado, para a etapa certa, com as ferramentas liberadas", () => {
    const r = raiz();
    const c = adicionarConexao(stdio, r);
    expect(mcpParaEtapa("plano", r)).toBeNull();
    comFerramentas(r, c.id);
    atualizarConexao(c.id, { permitidas: ["buscar"], ativa: true, etapas: ["plano"] }, r);
    const m = mcpParaEtapa("plano", r)!;
    expect(m.permitidas).toEqual(["mcp__meu-servidor__buscar"]); // "apagar" não foi liberada
    expect(JSON.parse(m.config).mcpServers["meu-servidor"]).toMatchObject({ command: "node", args: ["servidor.js"] });
    expect(mcpParaEtapa("capa", r)).toBeNull();
    expect(instrucoesDeConexoes("plano", r)).toContain("Não envie a elas");
    expect(instrucoesDeConexoes("capa", r)).toBe("");
    atualizarConexao(c.id, { ativa: false }, r);
    expect(mcpParaEtapa("plano", r)).toBeNull();
  });
  it("a tela vê segredos mascarados e avisos do que será executado", () => {
    const r = raiz();
    const c = adicionarConexao(stdio, r);
    expect(paraTela(c).env.TOKEN).toBe(mascarar("segredo-123456"));
    expect(paraTela(c).env.TOKEN).not.toContain("segredo");
    const av = avisosDaConexao(c).join(" | ");
    expect(av).toContain("node servidor.js");
    expect(av).toMatch(/texto/);
    expect(av).toMatch(/Teste a conexão/);
  });
  it("excluir guarda cópia na lixeira", () => {
    const r = raiz();
    const c = adicionarConexao(stdio, r);
    excluirConexao(c.id, r);
    expect(listarConexoes(r)).toHaveLength(0);
    expect(() => excluirConexao(c.id, r)).toThrow(/não encontrada/);
  });
  it("slug do nome", () => {
    expect(slugDeConexao("Treg — Instagram!")).toBe("treg-instagram");
  });
});

import { parsearChaveValor } from "./conexoes-meta.js";
describe("CHAVE=valor", () => {
  it("lê linhas, ignora comentários e recusa lixo", () => {
    expect(parsearChaveValor("A=1\n# nota\n\nB = x=y ")).toEqual({ A: "1", B: "x=y" });
    expect(() => parsearChaveValor("sem igual")).toThrow(/CHAVE=valor/);
  });
});
