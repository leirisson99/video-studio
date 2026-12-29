import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { descobrirSkills, instalarSkillsDoGithub, interpretarLinkGithub, type Busca } from "./skills-github.js";
import { listarSkills } from "./skills.js";

const SK = (n: string) => `---\nname: ${n}\ndescription: faz ${n}\n---\n# ${n}\nTexto de ${n}.`;
const falso = (mapa: Record<string, unknown>): Busca =>
  (async (url: string) => {
    const k = String(url);
    if (!(k in mapa)) return new Response("nao", { status: 404 });
    const v = mapa[k];
    return new Response(typeof v === "string" ? v : JSON.stringify(v), { status: 200 });
  }) as Busca;

describe("link do GitHub", () => {
  it("entende repositório, pasta, arquivo e raw", () => {
    expect(interpretarLinkGithub("https://github.com/anthropics/skills")).toEqual({ dono: "anthropics", repo: "skills", caminho: "" });
    expect(interpretarLinkGithub("https://github.com/a/b.git").repo).toBe("b");
    expect(interpretarLinkGithub("https://github.com/a/b/tree/main/skills/x")).toMatchObject({ ref: "main", caminho: "skills/x" });
    expect(interpretarLinkGithub("https://github.com/a/b/blob/main/x/SKILL.md").arquivoRaw).toBe("https://raw.githubusercontent.com/a/b/main/x/SKILL.md");
    expect(interpretarLinkGithub("https://raw.githubusercontent.com/a/b/main/x/SKILL.md").caminho).toBe("x/SKILL.md");
  });
  it("recusa outros sites, http e caminhos estranhos", () => {
    expect(() => interpretarLinkGithub("https://gitlab.com/a/b")).toThrow(/github\.com/);
    expect(() => interpretarLinkGithub("http://github.com/a/b")).toThrow(/https/);
    expect(() => interpretarLinkGithub("https://github.com/a")).toThrow();
    expect(() => interpretarLinkGithub("nada")).toThrow(/link/i);
    expect(() => interpretarLinkGithub("https://github.com.evil.com/a/b")).toThrow(/github\.com/);
  });
});

describe("descobrir e instalar", () => {
  const busca = falso({
    "https://api.github.com/repos/o/r": { default_branch: "main" },
    "https://api.github.com/repos/o/r/git/trees/main?recursive=1": {
      tree: [
        { path: "README.md", type: "blob" },
        { path: "skills/gancho/SKILL.md", type: "blob" },
        { path: "skills/gancho/scripts/x.py", type: "blob" },
        { path: "skills/ritmo/SKILL.md", type: "blob" },
      ],
    },
    "https://raw.githubusercontent.com/o/r/main/skills/gancho/SKILL.md": SK("gancho"),
    "https://raw.githubusercontent.com/o/r/main/skills/ritmo/SKILL.md": SK("ritmo"),
  });
  it("acha as skills do repositório com nome, descrição e arquivos extras", async () => {
    const r = await descobrirSkills("https://github.com/o/r", busca);
    expect(r.skills.map((s) => s.nome)).toEqual(["gancho", "ritmo"]);
    expect(r.skills[0].descricao).toBe("faz gancho");
    expect(r.skills[0].arquivosExtras).toBe(1);
    expect(r.skills[1].arquivosExtras).toBe(0);
  });
  it("repositório sem skill ou inexistente dá erro claro", async () => {
    await expect(descobrirSkills("https://github.com/o/nada", busca)).rejects.toThrow(/Não encontrei/);
  });
  it("instala desligada, com origem e aviso dos arquivos extras", async () => {
    const raiz = mkdtempSync(join(tmpdir(), "gh-"));
    const r = await descobrirSkills("https://github.com/o/r", busca);
    const out = await instalarSkillsDoGithub(r.skills, raiz, busca);
    expect(out.falhas).toEqual([]);
    const l = listarSkills(raiz);
    expect(l).toHaveLength(2);
    expect(l.every((s) => !s.ativa)).toBe(true);
    expect(l[0].origem).toContain("raw.githubusercontent.com");
    expect(l.find((s) => s.id === "gancho")!.avisos.join(" ")).toMatch(/1 outro/);
  });
  it("não baixa de endereços fora do GitHub", async () => {
    const raiz = mkdtempSync(join(tmpdir(), "gh-"));
    const out = await instalarSkillsDoGithub([{ rawUrl: "https://evil.com/SKILL.md" }, { rawUrl: "https://raw.githubusercontent.com/a/b/main/../../x.md" }], raiz, busca);
    expect(out.instaladas).toEqual([]);
    expect(out.falhas).toHaveLength(2);
  });
});
