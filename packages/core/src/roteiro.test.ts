import { describe, expect, it } from "vitest";
import { parseRoteiro, promptDoWhisper, temColchetes, textoDaTela, vocabularioDoRoteiro } from "./roteiro.js";

const MD = `# Roteiro 1 — Tema de exemplo

**Capa (texto na thumbnail):** "Antes → Depois"

---

## Gancho (0–3s)
**Fala:** "Frase do gancho."
**Tela:** texto grande "A → B"
**Visual:** olhando pra câmera.

## Virada (12–35s)
**Fala:** "Introdução."
**Tela (aparecem uma por vez):**
1. "Primeiro item"
2. "Segundo item"

**Fala (cobrindo cada item):**
1. "Fala do primeiro."
2. "Fala do segundo."

## Prova (35–50s)
**Fala:** [ainda não escrito]
**Tela:** "Resultado"

## Legenda
Texto de legenda com [[Nota]] e [ ] checkbox.
`;

describe("parseRoteiro", () => {
  const r = parseRoteiro(MD);

  it("lê título e capa", () => {
    expect(r.titulo).toBe("Roteiro 1 — Tema de exemplo");
    expect(r.capa).toBe("Antes → Depois");
  });

  it("só considera blocos com tempo-alvo", () => {
    expect(r.blocos.map((b) => b.nome)).toEqual(["Gancho", "Virada", "Prova"]);
    expect(r.blocos[1]).toMatchObject({ inicio: 12, fim: 35 });
  });

  it("separa itens numerados de Tela e Fala", () => {
    const v = r.blocos[1];
    expect(v.tela).toEqual(["Primeiro item", "Segundo item"]);
    expect(v.falas).toEqual(["Introdução.", "Fala do primeiro.", "Fala do segundo."]);
  });

  it("marca bloco com [colchetes] como incompleto", () => {
    expect(r.blocos[0].incompleto).toBe(false);
    expect(r.blocos[2].incompleto).toBe(true);
  });

  it("não confunde wikilink nem checkbox com placeholder", () => {
    expect(temColchetes("[[Nota]]")).toBe(false);
    expect(temColchetes("[ ] item")).toBe(false);
    expect(temColchetes("[x] item")).toBe(false);
    expect(temColchetes("diga [algo]")).toBe(true);
  });
});

describe("vocabulário do Whisper", () => {
  const r = parseRoteiro(`# T
## Gancho (0–3s)
**Fala:** "Hoje eu construo IA com RAG e falo do Obsidian. Depois, Claude ajuda."
**Tela:** "SUPORTE → IA"
## Prova (3–9s)
**Fala:** [pendente com SECRETO]
`);
  it("pega siglas e nomes próprios no meio da frase, não início de frase", () => {
    expect(vocabularioDoRoteiro(r)).toEqual(["IA", "RAG", "Obsidian", "Claude"]);
  });
  it("ignora blocos incompletos", () => {
    expect(vocabularioDoRoteiro(r)).not.toContain("SECRETO");
  });
  it("monta prompt só com termos, nunca com as falas", () => {
    expect(promptDoWhisper(["IA", "IA", "dev"])).toBe("Vídeo em português do Brasil. Termos: IA, dev.");
    expect(promptDoWhisper([])).toBeUndefined();
  });
});

describe("textoDaTela", () => {
  it("extrai o texto entre aspas quando há instrução antes", () => {
    expect(textoDaTela('texto grande "SUPORTE → IA"')).toBe("SUPORTE → IA");
    expect(textoDaTela('Título em destaque "Olá, mundo"')).toBe("Olá, mundo");
  });
  it("não mexe em texto comum, mesmo com aspas", () => {
    expect(textoDaTela("5 anos de suporte e infra")).toBe("5 anos de suporte e infra");
    expect(textoDaTela("'Não funciona' é o começo")).toBe("'Não funciona' é o começo");
    expect(textoDaTela('Ele disse "oi"')).toBe('Ele disse "oi"');
  });

  it("aceita campos em lista (- **Fala:** …)", () => {
    const r = parseRoteiro('# T\n\n## Gancho (0–3s)\n- **Fala:** "Oi."\n- **Tela:** Olá\n- **Visual:** câmera\n');
    expect(r.blocos[0]).toMatchObject({ falas: ["Oi."], tela: ["Olá"], visual: "câmera" });
  });
});
