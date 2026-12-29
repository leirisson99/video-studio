import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analisarPixels, ativarEstilo, criarEstiloDeReferencia, excluirEstilo, instrucoesDeEstilo, listarEstilos, medirReferencia, parseCenas, parseLufs, parseSilenciosDaMedicao } from "./referencia-estilo.js";

const temFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

describe("leitura dos números do ffmpeg", () => {
  it("cenas", () => {
    expect(parseCenas("pts_time:2.5 x\npts_time:0.01\npts_time:5.0")).toEqual([2.5, 5]);
  });
  it("silêncios, inclusive o que vai até o fim", () => {
    const e = "silence_start: 1\nsilence_end: 2 | silence_duration: 1\nsilence_start: 8";
    expect(parseSilenciosDaMedicao(e, 10)).toEqual({ proporcao: 0.3, pausas: 2 });
  });
  it("volume integrado", () => {
    expect(parseLufs("Integrated loudness:\n    I:         -16.2 LUFS\n    Threshold: -26")).toBe(-16.2);
    expect(parseLufs("nada")).toBeNull();
  });
  it("brilho, saturação e cores", () => {
    const vermelho = new Uint8Array([255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0]);
    const r = analisarPixels(vermelho);
    expect(r.saturacao).toBe(1);
    expect(r.cores[0]).toBe("#ff0000");
    expect(analisarPixels(new Uint8Array([255, 255, 255])).brilho).toBe(1);
  });
});

describe.skipIf(!temFfmpeg)("vídeo de referência sintético", () => {
  // 3 planos de 1 s (vermelho, azul, verde), vertical, com tom de áudio
  const dir = mkdtempSync(join(tmpdir(), "ref-"));
  const arq = join(dir, "ref.mp4");
  const r = spawnSync("ffmpeg", [
    "-y", "-v", "error",
    "-f", "lavfi", "-i", "color=c=red:s=270x480:d=1:r=30", "-f", "lavfi", "-i", "color=c=blue:s=270x480:d=1:r=30", "-f", "lavfi", "-i", "color=c=green:s=270x480:d=1:r=30",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
    "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]", "-map", "[v]", "-map", "3:a", "-pix_fmt", "yuv420p", "-shortest", arq,
  ], { encoding: "utf8" });
  it("o vídeo de teste foi gerado", () => expect(r.status).toBe(0));

  it("mede formato, trocas de plano e cor", () => {
    const m = medirReferencia(arq);
    expect(m.formato).toBe("vertical");
    expect(m.cortes).toBe(2);
    expect(m.duracaoMediaPlano).toBeCloseTo(1, 0);
    expect(m.primeiroCorte).toBeCloseTo(1, 0);
    expect(m.temAudio).toBe(true);
    expect(m.proporcaoSilencio).toBe(0);
    expect(m.coresDominantes.length).toBeGreaterThan(0);
    expect(m.saturacao).toBeGreaterThan(0.9);
  });

  it("cria o perfil, ativa um por vez e gera instruções só quando ativo", async () => {
    const raiz = mkdtempSync(join(tmpdir(), "ws-"));
    const a = await criarEstiloDeReferencia({ arquivo: arq, nome: "Ritmo rápido" }, raiz);
    const b = await criarEstiloDeReferencia({ arquivo: arq, nome: "Ritmo rápido" }, raiz);
    expect(a.id).toBe("ritmo-rapido");
    expect(b.id).toBe("ritmo-rapido-2");
    expect(a.origem).toBe("ref.mp4"); // só o nome, nunca o caminho
    expect(instrucoesDeEstilo(raiz)).toBe("");
    ativarEstilo(a.id, raiz);
    ativarEstilo(b.id, raiz);
    expect(listarEstilos(raiz).filter((p) => p.ativo).map((p) => p.id)).toEqual([b.id]);
    const t = instrucoesDeEstilo(raiz);
    expect(t).toContain("trocas de plano por minuto");
    expect(t).toContain("não invente falas");
    ativarEstilo(null, raiz);
    expect(instrucoesDeEstilo(raiz)).toBe("");
    excluirEstilo(a.id, raiz);
    expect(listarEstilos(raiz)).toHaveLength(1);
    expect(() => ativarEstilo("nao-existe", raiz)).toThrow();
  });

  it("recusa arquivo que não existe", () => {
    expect(() => medirReferencia("/nao/existe.mp4")).toThrow(/não encontrado/);
  });
});
