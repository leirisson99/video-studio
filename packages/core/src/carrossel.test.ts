import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { slideNovo, avisosDoCarrossel, CarrosselSchema, comDestaque, htmlPdf, htmlSlide, tamanhoDoTitulo, type OpcoesHtml } from "./carrossel.js";
import { caminhoDaImagem, criarCarrossel, lerCarrossel, listarCarrosseis, promptDoRascunho, salvarCarrossel, slugDeCarrossel } from "./carrossel-io.js";
import { criarWorkspace } from "./workspace.js";
import { ESTILO_PADRAO } from "./estilo.js";

const o: OpcoesHtml = { fonte800: "f.woff2", urlDaImagem: (r) => `/img/${r}`, estilo: ESTILO_PADRAO };
const agora = new Date().toISOString();
const base = () =>
  CarrosselSchema.parse({
    slug: "meu-tema",
    criadoEm: agora,
    atualizadoEm: agora,
    marca: "De suporte a dev de IA",
    slides: [
      { tipo: "capa", titulo: "Eu era **suporte**", texto: "e agora construo IA" },
      { tipo: "lista", titulo: "3 coisas", itens: ["um", "dois", "três"] },
      { tipo: "cta", titulo: "Quer ver a parte 2?", destaque: "Siga" },
    ],
  });

describe("htmlSlide", () => {
  it("destaca só o que está entre ** e escapa o resto", () => {
    expect(comDestaque("a <b> **c** & d")).toBe('a &lt;b&gt; <span class="a">c</span> &amp; d');
  });
  it("tem o tamanho exato do formato e numera as páginas", () => {
    const c = base();
    expect(htmlSlide(c, 1, o)).toContain("width:1080px;height:1350px");
    expect(htmlSlide(c, 1, o)).toContain("02 / 03");
    expect(htmlSlide({ ...c, formato: "1:1" }, 0, o)).toContain("height:1080px");
  });
  it("a seta de arrastar não aparece no último slide", () => {
    const c = base();
    expect(htmlSlide(c, 0, o)).toContain('class="seta"');
    expect(htmlSlide(c, 2, o)).not.toContain('class="seta"');
  });
  it("lista numera os itens; cta mostra o botão; imagem entra como fundo", () => {
    const c = base();
    expect(htmlSlide(c, 1, o)).toContain('<div class="num">3</div>');
    expect(htmlSlide(c, 2, o)).toContain('class="botao"');
    c.slides[0].imagem = "foto.png";
    const h = htmlSlide(c, 0, o);
    expect(h).toContain("com-imagem");
    expect(h).toContain("/img/foto.png");
  });
  it("HTML malicioso no texto não vira tag", () => {
    const c = base();
    c.slides[0].titulo = '<img src=x onerror=alert(1)>';
    expect(htmlSlide(c, 0, o)).not.toContain("<img src=x");
  });
  it("o título encolhe quando é longo", () => {
    expect(tamanhoDoTitulo("curto", 100)).toBeGreaterThan(tamanhoDoTitulo("um título bem mais comprido que o outro, de verdade", 100));
  });
  it("o PDF tem uma página por slide", () => {
    expect(htmlPdf(base(), o).match(/class="pg"/g)).toHaveLength(3);
  });
});

describe("layouts com imagem", () => {
  const com = (layout: "imagem-topo" | "imagem-cheia" | "exemplo", extra = {}) => {
    const c = base();
    c.slides[1] = { ...c.slides[1], tipo: "conteudo", titulo: "Veja", texto: "legenda", layout, imagem: "print.png", ...extra };
    return htmlSlide(c, 1, o);
  };
  it("imagem no topo: foto em cima e o texto embaixo", () => {
    const h = com("imagem-topo");
    expect(h).toContain('class="slide imagem-topo"');
    expect(h).toContain('<div class="foto">');
    expect(h).toContain("/img/print.png");
  });
  it("imagem cheia usa a imagem como fundo e o texto por cima", () => {
    expect(com("imagem-cheia")).toContain('class="slide imagem-cheia"');
  });
  it("exemplo emoldura a imagem com a etiqueta (padrão ou personalizada)", () => {
    expect(com("exemplo")).toContain('<div class="etiqueta">Exemplo</div>');
    expect(com("exemplo", { rotulo: "Antes" })).toContain('<div class="etiqueta">Antes</div>');
  });
  it("sem imagem, o layout cai para texto e o aviso pede a imagem", () => {
    const c = base();
    c.slides[1] = { ...c.slides[1], tipo: "conteudo", layout: "exemplo", imagem: undefined };
    expect(htmlSlide(c, 1, o)).not.toContain(`class="moldura"`);
    expect(avisosDoCarrossel(c).join()).toMatch(/precisa de uma imagem/);
  });
  it("lista ignora o layout de imagem", () => {
    const c = base();
    c.slides[1].layout = "exemplo";
    c.slides[1].imagem = "x.png";
    expect(htmlSlide(c, 1, o)).not.toContain('class="moldura"');
  });
});

describe("avisosDoCarrossel", () => {
  it("avisa de slide vazio, colchetes e lista curta", () => {
    const c = base();
    c.slides.push(slideNovo());
    c.slides[0].texto = "[preencher]";
    c.slides[1].itens = ["só um"];
    const a = avisosDoCarrossel(c).join("\n");
    expect(a).toMatch(/Slide 4 está vazio/);
    expect(a).toMatch(/Slide 1 ainda tem \[colchetes\]/);
    expect(a).toMatch(/Slide 2 é uma lista/);
  });
  it("carrossel sem problemas não gera aviso", () => {
    expect(avisosDoCarrossel(base())).toEqual([]);
  });
});

describe("armazenamento", () => {
  let raiz: string;
  beforeEach(() => {
    raiz = mkdtempSync(join(tmpdir(), "vs-car-"));
    criarWorkspace(raiz);
  });
  afterEach(() => rmSync(raiz, { recursive: true, force: true }));

  it("cria, salva, lê e lista", () => {
    criarCarrossel("a", { titulo: "A" }, raiz);
    const c = lerCarrossel("a", raiz);
    salvarCarrossel({ ...c, titulo: "B" }, raiz);
    expect(lerCarrossel("a", raiz).titulo).toBe("B");
    expect(listarCarrosseis(raiz).map((x) => x.slug)).toEqual(["a"]);
    expect(() => criarCarrossel("a", {}, raiz)).toThrow(/já existe/);
  });
  it("slug a partir do tema, sem colidir", () => {
    expect(slugDeCarrossel("Ação Rápida: 5 dicas!", raiz)).toBe("acao-rapida-5-dicas");
    criarCarrossel("acao-rapida-5-dicas", {}, raiz);
    expect(slugDeCarrossel("Ação Rápida: 5 dicas!", raiz)).toBe("acao-rapida-5-dicas-2");
  });
  it("só entrega imagens de dentro de workspace/imagens", () => {
    mkdirSync(join(raiz, "workspace", "imagens"), { recursive: true });
    writeFileSync(join(raiz, "workspace", "imagens", "ok.png"), "x");
    writeFileSync(join(raiz, "workspace", "perfil.json"), "{}");
    expect(caminhoDaImagem("ok.png", raiz)).toBeTruthy();
    expect(caminhoDaImagem("../perfil.json", raiz)).toBeUndefined();
    expect(caminhoDaImagem("nao-existe.png", raiz)).toBeUndefined();
  });
});

describe("promptDoRascunho", () => {
  it("proíbe inventar e usa só o material dado", () => {
    const p = promptDoRascunho({ tema: "IA no suporte", slides: 6, formato: "4:5" });
    expect(p).toMatch(/SOMENTE o que está no material/);
    expect(p).toContain("IA no suporte");
    expect(p).toContain("6 slides");
  });
});

import { criarCarrosselNovo } from "./carrossel-io.js";
describe("criarCarrosselNovo", () => {
  let raiz2: string;
  beforeEach(() => {
    raiz2 = mkdtempSync(join(tmpdir(), "vs-car2-"));
    criarWorkspace(raiz2);
  });
  afterEach(() => rmSync(raiz2, { recursive: true, force: true }));
  it("em branco: capa, conteúdo e chamada final, sem chamar o Claude", async () => {
    const c = await criarCarrosselNovo({ titulo: "Meu Tema", modo: "branco", formato: "1:1" }, raiz2);
    expect(c.slug).toBe("meu-tema");
    expect(c.formato).toBe("1:1");
    expect(c.slides.map((s) => s.tipo)).toEqual(["capa", "conteudo", "cta"]);
  });
  it("rascunho sem tema nem roteiro é recusado antes de chamar o Claude", async () => {
    await expect(criarCarrosselNovo({ modo: "rascunho" }, raiz2)).rejects.toThrow(/tema ou o caminho/);
  });
  it("roteiro inexistente ou de tipo errado é recusado", async () => {
    await expect(criarCarrosselNovo({ modo: "rascunho", roteiro: "/nao/existe.md" }, raiz2)).rejects.toThrow(/Roteiro não encontrado/);
    await expect(criarCarrosselNovo({ modo: "rascunho", roteiro: "/etc/passwd" }, raiz2)).rejects.toThrow(/Roteiro não encontrado/);
  });
});
