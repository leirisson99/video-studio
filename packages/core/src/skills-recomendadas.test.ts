import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RECOMENDADAS, instalarRecomendada, recomendadasComEstado } from "./skills-recomendadas.js";
import { listarSkills } from "./skills.js";

const SKILL = "---\nname: add-zooms\ndescription: Zoom na fala\n---\nUse zoom nas palavras fortes.";

function falsoGithub(): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes("/git/trees/"))
      return new Response(JSON.stringify({ truncated: false, tree: [{ path: "SKILL.md", type: "blob" }, { path: "README.md", type: "blob" }] }), { status: 200 });
    if (u.includes("api.github.com/repos/") && !u.includes("/contents/")) return new Response(JSON.stringify({ default_branch: "main" }), { status: 200 });
    if (u.includes("raw.githubusercontent.com")) return new Response(SKILL, { status: 200 });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
}

describe("skills recomendadas", () => {
  it("tem os 10 itens da lista inicial, com ids únicos", () => {
    expect(RECOMENDADAS).toHaveLength(10);
    expect(new Set(RECOMENDADAS.map((r) => r.id)).size).toBe(10);
  });
  it("avisa a chave da ElevenLabs e o Audacity 3", () => {
    const exige = (id: string) => RECOMENDADAS.find((r) => r.id === id)?.exige?.join(" ") ?? "";
    expect(exige("video-use")).toMatch(/ElevenLabs/);
    expect(exige("suggest-sfx")).toMatch(/ElevenLabs/);
    expect(exige("audacity-mcp")).toMatch(/Audacity 3/);
  });
  it("só instala o que é skill", async () => {
    const raiz = mkdtempSync(join(tmpdir(), "rec-"));
    await expect(instalarRecomendada("yt-dlp", raiz, falsoGithub())).rejects.toThrow(/não é uma skill/);
    await expect(instalarRecomendada("nao-existe", raiz, falsoGithub())).rejects.toThrow(/desconhecida/);
  });
  it("instala desligada e marca como instalada", async () => {
    const raiz = mkdtempSync(join(tmpdir(), "rec-"));
    const s = await instalarRecomendada("add-zooms", raiz, falsoGithub());
    expect(s.ativa).toBe(false);
    expect(listarSkills(raiz)).toHaveLength(1);
    expect(recomendadasComEstado(raiz).find((r) => r.id === "add-zooms")?.instalada).toBe(true);
  });
});
