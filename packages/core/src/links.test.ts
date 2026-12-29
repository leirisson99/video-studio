import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lerMeta } from "./biblioteca.js";
import { adicionarLinkComPrevia, atualizarPrevia, buscarMetadados, colarLink, detectarPlataforma, ehMidiaDireta, extrairMetadadosHtml, importarMidiaDireta, ipPrivado } from "./links.js";
import { criarWorkspace } from "./workspace.js";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const publico = async () => [{ address: "93.184.216.34" }];
type Rota = (url: string) => Response | undefined;
const rede = (...rotas: Rota[]) => ({
  lookup: publico,
  fetchFn: (async (u: string | URL | Request) => {
    const url = String(u);
    for (const r of rotas) {
      const res = r(url);
      if (res) return res;
    }
    return new Response("nada", { status: 404 });
  }) as typeof fetch,
});
const html = (corpo: string) => new Response(`<html><head>${corpo}</head></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
const imagem = () => new Response(PNG, { headers: { "content-type": "image/png" } });

let raiz: string;
beforeEach(() => {
  raiz = mkdtempSync(join(tmpdir(), "vs-links-"));
  criarWorkspace(raiz);
});
afterEach(() => rmSync(raiz, { recursive: true, force: true }));

describe("plataformas", () => {
  it("reconhece as redes pelo endereço, sem se enganar com imitações", () => {
    expect(detectarPlataforma("https://www.instagram.com/reel/abc/")).toBe("instagram");
    expect(detectarPlataforma("https://youtu.be/xyz")).toBe("youtube");
    expect(detectarPlataforma("https://www.youtube.com/shorts/xyz")).toBe("youtube");
    expect(detectarPlataforma("https://br.pinterest.com/pin/1/")).toBe("pinterest");
    expect(detectarPlataforma("https://pin.it/abc")).toBe("pinterest");
    expect(detectarPlataforma("https://vm.tiktok.com/x")).toBe("tiktok");
    expect(detectarPlataforma("https://instagram.com.evil.com/x")).toBe("outro");
    expect(detectarPlataforma("https://notinstagram.com/x")).toBe("outro");
  });
  it("link direto para arquivo", () => {
    expect(ehMidiaDireta("https://x.com/a/b.JPG?w=1")).toBe(true);
    expect(ehMidiaDireta("https://x.com/pagina")).toBe(false);
  });
});

describe("rede interna é bloqueada", () => {
  it("ipPrivado", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "192.168.1.2", "172.16.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0"]) expect(ipPrivado(ip)).toBe(true);
    for (const ip of ["93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:4700::1"]) expect(ipPrivado(ip)).toBe(false);
  });
  it("não busca localhost nem nomes que resolvem para a rede interna", async () => {
    await expect(buscarMetadados("http://127.0.0.1:3100/x", rede(() => html("")))).rejects.toThrow(/rede local/);
    await expect(buscarMetadados("https://interno.exemplo/x", { ...rede(() => html("")), lookup: async () => [{ address: "10.0.0.8" }] })).rejects.toThrow(/rede local/);
  });
  it("redirecionamento para a rede interna também é barrado", async () => {
    const o = {
      fetchFn: (async (u: string | URL | Request) => (String(u).includes("bom") ? new Response(null, { status: 302, headers: { location: "http://localhost/segredo" } }) : html(""))) as typeof fetch,
      lookup: async (h: string) => [{ address: h === "localhost" ? "127.0.0.1" : "93.184.216.34" }],
    };
    await expect(buscarMetadados("https://bom.exemplo/x", o)).rejects.toThrow(/rede local/);
  });
});

describe("metadados", () => {
  it("lê Open Graph, decodifica entidades e resolve a imagem relativa", () => {
    const m = extrairMetadadosHtml(`<meta property="og:title" content="Reel &amp; dicas"><meta property='og:image' content='/capa.jpg'><meta name="author" content="Ana"><meta property="og:site_name" content="Pinterest">`, "https://site.com/pin/1");
    expect(m).toMatchObject({ titulo: "Reel & dicas", imagem: "https://site.com/capa.jpg", autor: "Ana", site: "Pinterest" });
  });
  it("sem Open Graph usa o <title>", () => {
    expect(extrairMetadadosHtml("<title> Minha página </title>", "https://a.com").titulo).toBe("Minha página");
  });
  it("YouTube usa o oEmbed", async () => {
    const o = rede((u) => (u.includes("youtube.com/oembed") ? Response.json({ title: "Vídeo X", author_name: "Canal", thumbnail_url: "https://i.ytimg.com/vi/x/hq.jpg" }) : undefined));
    expect(await buscarMetadados("https://youtu.be/xyz", o)).toMatchObject({ titulo: "Vídeo X", autor: "Canal", imagem: "https://i.ytimg.com/vi/x/hq.jpg" });
  });
  it("erro do site vira mensagem, não exceção solta", async () => {
    await expect(buscarMetadados("https://login.exemplo/x", rede(() => new Response("", { status: 403 })))).rejects.toThrow(/403/);
    await expect(buscarMetadados("https://a.com/x.pdf", rede(() => new Response("x", { headers: { "content-type": "application/pdf" } })))).rejects.toThrow(/não é uma página/);
  });
});

describe("guardar link com prévia", () => {
  const o = rede(
    (u) => (u.endsWith("/capa.png") ? imagem() : undefined),
    (u) => (u.startsWith("https://pin.exemplo/") ? html('<meta property="og:title" content="Pin bonito"><meta property="og:image" content="https://pin.exemplo/capa.png">') : undefined),
  );
  it("guarda título, plataforma e miniatura local", async () => {
    const r = await adicionarLinkComPrevia({ url: "https://pin.exemplo/pin/1", tags: ["Ideia"] }, raiz, o);
    expect(r.aviso).toBeUndefined();
    expect(r.link).toMatchObject({ titulo: "Pin bonito", tags: ["ideia"], plataforma: "outro" });
    expect(existsSync(join(raiz, "workspace", "referencias", r.link.miniatura))).toBe(true);
    expect(readFileSync(join(raiz, "workspace", "referencias", r.link.miniatura)).equals(PNG)).toBe(true);
  });
  it("o título que você escreveu não é trocado pelo do site", async () => {
    const r = await adicionarLinkComPrevia({ url: "https://pin.exemplo/pin/1", titulo: "Meu título" }, raiz, o);
    expect(r.link.titulo).toBe("Meu título");
  });
  it("prévia falhou: o link fica guardado, com aviso, e dá para tentar de novo", async () => {
    const r = await adicionarLinkComPrevia({ url: "https://login.exemplo/reel/1" }, raiz, rede(() => new Response("", { status: 403 })));
    expect(r.aviso).toMatch(/403/);
    expect(lerMeta(raiz).links).toHaveLength(1);
    const de_novo = await atualizarPrevia(r.link.id, raiz, rede((u) => (u.startsWith("https://login.exemplo") ? html('<meta property="og:title" content="Agora foi">') : undefined)));
    expect(de_novo.link.titulo).toBe("Agora foi");
  });
});

describe("link direto para arquivo", () => {
  it("baixa a imagem para a pasta, com nome seguro", async () => {
    const c = await importarMidiaDireta("https://cdn.exemplo/Foto%20Legal.PNG", "imagens", raiz, rede(imagem));
    expect(c).toBe("enviados/foto-legal.png");
    expect(existsSync(join(raiz, "workspace", "imagens", c))).toBe(true);
  });
  it("recusa o que não é imagem/vídeo, o grande demais e o formato errado para a pasta", async () => {
    await expect(importarMidiaDireta("https://cdn.exemplo/a.png", "imagens", raiz, rede(() => new Response("<html>", { headers: { "content-type": "text/html" } })))).rejects.toThrow(/não devolveu/);
    await expect(importarMidiaDireta("https://cdn.exemplo/a.png", "imagens", raiz, rede(() => new Response(PNG, { headers: { "content-type": "image/png", "content-length": String(30 * 1024 * 1024) } })))).rejects.toThrow(/grande demais/);
    await expect(importarMidiaDireta("https://cdn.exemplo/a.mp4", "imagens", raiz, rede(imagem))).rejects.toThrow(/Formato/);
    await expect(importarMidiaDireta("https://cdn.exemplo/pagina", "imagens", raiz, rede(imagem))).rejects.toThrow(/direto/);
    await expect(importarMidiaDireta("https://cdn.exemplo/a.png", "bruto", raiz, rede(imagem))).rejects.toThrow(/não aceita/);
  });
  it("não deixa arquivo pela metade quando o limite estoura no meio do envio", async () => {
    const grande = new Response(new ReadableStream({ start(c) { for (let i = 0; i < 30; i++) c.enqueue(new Uint8Array(1024 * 1024)); c.close(); } }), { headers: { "content-type": "image/png" } });
    await expect(importarMidiaDireta("https://cdn.exemplo/b.png", "imagens", raiz, rede(() => grande))).rejects.toThrow();
    expect(existsSync(join(raiz, "workspace", "imagens", "enviados", "b.png"))).toBe(false);
  });
});

describe("colar link", () => {
  it("rede social fora de Referências é recusada com explicação", async () => {
    await expect(colarLink("imagens", "https://www.instagram.com/reel/abc/", raiz, rede(() => html("")))).rejects.toThrow(/aba Referências/);
  });
  it("arquivo direto vira arquivo; página em Referências vira link", async () => {
    expect((await colarLink("imagens", "https://cdn.exemplo/x.png", raiz, rede(imagem))).tipo).toBe("arquivo");
    const r = await colarLink("referencias", "https://www.instagram.com/reel/abc/", raiz, rede(() => html('<meta property="og:title" content="Reel">')));
    expect(r.tipo).toBe("link");
  });
  it("lixo não é aceito", async () => {
    await expect(colarLink("referencias", "isso não é link", raiz)).rejects.toThrow(/válido/);
  });
});
