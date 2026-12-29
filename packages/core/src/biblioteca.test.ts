import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { adicionarLink, atualizarLink, destinoDeUpload, excluirItem, lerMeta, nomeSeguro, normalizarTags, removerLink, resolverItem, salvarMetaItem } from "./biblioteca.js";
import { criarWorkspace } from "./workspace.js";

let raiz: string;
beforeEach(() => {
  raiz = mkdtempSync(join(tmpdir(), "vs-bib-"));
  criarWorkspace(raiz);
});
afterEach(() => rmSync(raiz, { recursive: true, force: true }));
const arquivo = (pasta: string, nome: string) => {
  const p = join(raiz, "workspace", pasta, nome);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, "x");
  return p;
};

describe("nomes e tags", () => {
  it("nome seguro sem acento, espaço ou colisão", () => {
    expect(nomeSeguro("Meu Print (1).PNG", () => false)).toBe("meu-print-1.png");
    expect(nomeSeguro("a.png", (n) => n === "a.png")).toBe("a-2.png");
    expect(nomeSeguro("../../etc/passwd.png", () => false)).toBe("etc-passwd.png");
  });
  it("tags: minúsculas, sem #, sem repetição", () => {
    expect(normalizarTags([" #Gancho ", "gancho", "Tela Cheia", ""])).toEqual(["gancho", "tela-cheia"]);
  });
});

describe("caminhos", () => {
  it("só resolve dentro da pasta", () => {
    expect(resolverItem("imagens", "a/b.png", raiz)).toContain(join("workspace", "imagens", "a", "b.png"));
    expect(() => resolverItem("imagens", "../perfil.json", raiz)).toThrow();
    expect(() => resolverItem("imagens", "/etc/passwd", raiz)).toThrow();
    expect(() => resolverItem("imagens", "", raiz)).toThrow();
  });
});

describe("envio", () => {
  it("aceita imagem em imagens, recusa vídeo e pasta bruto", () => {
    expect(destinoDeUpload("imagens", "Foto Nova.JPG", 1000, raiz).caminho).toBe("enviados/foto-nova.jpg");
    expect(() => destinoDeUpload("imagens", "a.mp4", 10, raiz)).toThrow(/Formato/);
    expect(() => destinoDeUpload("bruto", "a.mp4", 10, raiz)).toThrow(/não aceita/);
  });
  it("recusa arquivo acima do limite da pasta", () => {
    expect(() => destinoDeUpload("imagens", "a.png", 30 * 1024 * 1024, raiz)).toThrow(/grande demais/);
    expect(destinoDeUpload("referencias", "a.mp4", 100 * 1024 * 1024, raiz).maxBytes).toBe(500 * 1024 * 1024);
  });
  it("não sobrescreve um arquivo existente", () => {
    arquivo("imagens", "enviados/foto.png");
    expect(destinoDeUpload("imagens", "foto.png", 10, raiz).caminho).toBe("enviados/foto-2.png");
  });
});

describe("anotações", () => {
  it("guarda e limpa; vazio remove a entrada", () => {
    arquivo("imagens", "a.png");
    salvarMetaItem("imagens", "a.png", { titulo: " Capa ", tags: ["#Capa", "capa"], notas: "boa" }, raiz);
    expect(lerMeta(raiz).itens["imagens/a.png"]).toMatchObject({ titulo: "Capa", tags: ["capa"], notas: "boa" });
    salvarMetaItem("imagens", "a.png", {}, raiz);
    expect(lerMeta(raiz).itens["imagens/a.png"]).toBeUndefined();
  });
  it("recusa anotar arquivo que não existe", () => {
    expect(() => salvarMetaItem("imagens", "nada.png", { titulo: "x" }, raiz)).toThrow(/não encontrado/);
  });
});

describe("excluir", () => {
  it("move para a lixeira e some das anotações; nada é apagado de vez", () => {
    const p = arquivo("broll", "x.mp4");
    salvarMetaItem("broll", "x.mp4", { titulo: "t" }, raiz);
    const lixo = excluirItem("broll", "x.mp4", raiz);
    expect(existsSync(p)).toBe(false);
    expect(existsSync(lixo)).toBe(true);
    expect(lixo).toContain(join("workspace", "lixeira", "broll"));
    expect(lerMeta(raiz).itens["broll/x.mp4"]).toBeUndefined();
  });
  it("recusa excluir fora da pasta", () => {
    arquivo("imagens", "a.png");
    expect(() => excluirItem("broll", "../imagens/a.png", raiz)).toThrow();
  });
});

describe("links de referência", () => {
  it("só aceita http(s)", () => {
    expect(() => adicionarLink({ url: "javascript:alert(1)" }, raiz)).toThrow(/http/);
    expect(() => adicionarLink({ url: "file:///etc/passwd" }, raiz)).toThrow();
    expect(adicionarLink({ url: "https://exemplo.com/reel", titulo: "Reel", tags: ["Gancho"] }, raiz)).toMatchObject({ tags: ["gancho"] });
  });
  it("atualiza e remove", () => {
    const l = adicionarLink({ url: "https://a.com" }, raiz);
    expect(atualizarLink(l.id, { notas: "n" }, raiz).notas).toBe("n");
    expect(() => atualizarLink(l.id, { url: "ftp://x" }, raiz)).toThrow();
    removerLink(l.id, raiz);
    expect(lerMeta(raiz).links).toHaveLength(0);
    expect(() => removerLink(l.id, raiz)).toThrow(/não encontrado/);
  });
});
