import { describe, expect, it } from "vitest";
import { argsDoYtDlp, ehLinkDeVideo, explicarErroDoYtDlp } from "./baixar-link.js";

describe("baixar link", () => {
  it("aceita só http(s) com domínio", () => {
    expect(ehLinkDeVideo("https://www.youtube.com/watch?v=abc")).toBe(true);
    expect(ehLinkDeVideo("javascript:alert(1)")).toBe(false);
    expect(ehLinkDeVideo("file:///etc/passwd")).toBe(false);
    expect(ehLinkDeVideo("texto solto")).toBe(false);
  });

  it("o link vai depois de -- (nunca vira opção) e só baixa um vídeo", () => {
    const a = argsDoYtDlp("--exec rm -rf ~", "/tmp/x");
    expect(a.slice(-2)).toEqual(["--", "--exec rm -rf ~"]);
    expect(a).toContain("--no-playlist");
    expect(a).toContain("--max-filesize");
  });

  it("explica os erros mais comuns", () => {
    expect(explicarErroDoYtDlp("ERROR: [Instagram] x: login required")).toMatch(/login/);
    expect(explicarErroDoYtDlp("ERROR: [youtube] x: Sign in to confirm you’re not a bot.")).toMatch(/robô/);
    expect(argsDoYtDlp("https://a.b", "/t")).toContain("-4");
    expect(explicarErroDoYtDlp("ERROR: Unsupported URL: https://a.b")).toMatch(/não é suportado/);
    expect(explicarErroDoYtDlp("")).toBe("O download falhou.");
  });
});
