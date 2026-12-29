import { mkdtempSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adicionarSkill, atualizarSkill, excluirSkill, instrucoesDeSkills, lerTextoDaSkill, listarSkills } from "./skills.js";
import { avisosDaSkill, lerSkillMarkdown, MAX_SKILL_CHARS } from "./skills-meta.js";

const raiz = () => mkdtempSync(join(tmpdir(), "skills-"));
const SKILL = `---\nname: Gancho forte\ndescription: Ganchos curtos e diretos\n---\n# Gancho forte\nComece pela promessa em até 8 palavras.`;

describe("skills", () => {
  it("lê o cabeçalho e o corpo", () => {
    const r = lerSkillMarkdown(SKILL);
    expect(r.nome).toBe("Gancho forte");
    expect(r.descricao).toBe("Ganchos curtos e diretos");
    expect(r.corpo).toContain("promessa");
    expect(r.corpo).not.toContain("description:");
  });
  it("usa o primeiro título quando não há cabeçalho", () => {
    expect(lerSkillMarkdown("# Meu estilo\nTexto").nome).toBe("Meu estilo");
  });
  it("nasce desligada e não entra nas instruções até ligar", () => {
    const r = raiz();
    const s = adicionarSkill({ conteudo: SKILL }, r);
    expect(s.ativa).toBe(false);
    expect(s.id).toBe("gancho-forte");
    expect(instrucoesDeSkills("plano", r)).toBe("");
    atualizarSkill(s.id, { ativa: true }, r);
    const t = instrucoesDeSkills("plano", r);
    expect(t).toContain("promessa em até 8 palavras");
    expect(t).toContain("NÃO mudam o formato");
    expect(t).not.toContain("name:"); // cabeçalho não vai para o Claude
  });
  it("respeita as etapas escolhidas", () => {
    const r = raiz();
    const s = adicionarSkill({ conteudo: SKILL }, r);
    atualizarSkill(s.id, { ativa: true, etapas: ["carrossel"] }, r);
    expect(instrucoesDeSkills("plano", r)).toBe("");
    expect(instrucoesDeSkills("carrossel", r)).toContain("promessa");
    expect(() => atualizarSkill(s.id, { etapas: [] }, r)).toThrow(/ao menos uma/);
  });
  it("evita ids repetidos", () => {
    const r = raiz();
    adicionarSkill({ conteudo: SKILL }, r);
    expect(adicionarSkill({ conteudo: SKILL }, r).id).toBe("gancho-forte-2");
  });
  it("recusa vazia ou grande demais", () => {
    const r = raiz();
    expect(() => adicionarSkill({ conteudo: "  " }, r)).toThrow(/vazia/);
    expect(() => adicionarSkill({ conteudo: "---\nname: x\n---\n" }, r)).toThrow(/não tem texto/);
    expect(() => adicionarSkill({ conteudo: "a".repeat(MAX_SKILL_CHARS + 1) }, r)).toThrow(/grande demais/);
  });
  it("avisa quando a skill depende de ferramentas", () => {
    expect(avisosDaSkill("allowed-tools: Bash\n```bash\nrun\n```")).toHaveLength(1);
    expect(avisosDaSkill("só texto")).toEqual([]);
    const r = raiz();
    expect(adicionarSkill({ conteudo: "# X\nuse scripts/gerar.py", nome: "X" }, r).avisos.length).toBe(1);
  });
  it("excluir move para a lixeira", () => {
    const r = raiz();
    const s = adicionarSkill({ conteudo: SKILL }, r);
    excluirSkill(s.id, r);
    expect(listarSkills(r)).toEqual([]);
    expect(() => lerTextoDaSkill(s.id, r)).toThrow();
    expect(readdirSync(join(r, "workspace", "lixeira", "skills"))).toHaveLength(1);
    expect(existsSync(join(r, "workspace", "skills", `${s.id}.md`))).toBe(false);
  });
});
