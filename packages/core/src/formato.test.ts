import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { definirLayoutDoBloco, escolherFormato, formatoEfetivo, lerFormato, registrarEscolhaDeFormato } from "./formato.js";
import { lerMemoria } from "./memoria.js";
import { workspacePaths } from "./workspace.js";

const sug = { formato: "retrato" as const, motivo: "m", blocos: [{ bloco: "Demo", layout: "camera" as const, motivo: "" }, { bloco: "Gancho", layout: "camera" as const, motivo: "" }] };
function raizComFormato(formato: "retrato" | "paisagem") {
  const raiz = mkdtempSync(join(tmpdir(), "fm-"));
  const d = workspacePaths(raiz).episodio("ep");
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, "formato.json"), JSON.stringify({ sugestao: { ...sug, formato }, origem: "regras", escolhido: null, geradoEm: "x" }));
  return raiz;
}

describe("formato do episódio", () => {
  it("sem sugestão guardada vale o retrato de sempre", () => {
    expect(formatoEfetivo("ep", mkdtempSync(join(tmpdir(), "fm-")))).toBe("retrato");
  });
  it("a sugestão sozinha não muda o formato: só a escolha da pessoa", () => {
    const raiz = raizComFormato("paisagem");
    expect(formatoEfetivo("ep", raiz)).toBe("retrato");
    escolherFormato("ep", "paisagem", raiz);
    expect(formatoEfetivo("ep", raiz)).toBe("paisagem");
    escolherFormato("ep", null, raiz);
    expect(formatoEfetivo("ep", raiz)).toBe("retrato");
    expect(lerFormato("ep", raiz)?.escolhido).toBeNull();
  });
  it("escolher diferente da sugestão vira SUGESTÃO de regra, não regra, e sem duplicar", () => {
    const raiz = raizComFormato("retrato");
    escolherFormato("ep", "paisagem", raiz);
    escolherFormato("ep", "paisagem", raiz);
    const m = lerMemoria(raiz);
    expect(m.regras).toHaveLength(0);
    expect(m.sugestoes).toHaveLength(1);
    expect(m.sugestoes[0].texto).toContain("paisagem");
    expect(m.sugestoes[0].evidencia).toContain("sugestão era retrato");
  });
  it("escolher o mesmo que foi sugerido não ensina nada", () => {
    const raiz = raizComFormato("retrato");
    expect(registrarEscolhaDeFormato("ep", sug, "retrato", raiz)).toBeNull();
    expect(lerMemoria(raiz).sugestoes).toHaveLength(0);
  });
  it("layout por bloco: só em paisagem, e gancho/CTA ficam só com a câmera", () => {
    const raiz = raizComFormato("paisagem");
    expect(() => definirLayoutDoBloco("ep", "Demo", "dividido", raiz)).toThrow(/paisagem/);
    escolherFormato("ep", "paisagem", raiz);
    expect(lerFormato("ep", raiz)?.sugestao.blocos[0].layout).toBe("camera");
    definirLayoutDoBloco("ep", "Demo", "camera-pequena", raiz);
    expect(lerFormato("ep", raiz)?.sugestao.blocos[0].layout).toBe("camera-pequena");
    expect(() => definirLayoutDoBloco("ep", "Gancho", "dividido", raiz)).toThrow(/rosto/);
    expect(() => definirLayoutDoBloco("ep", "Outro", "dividido", raiz)).toThrow(/desconhecido/);
  });
});
