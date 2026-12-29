import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sondar } from "./corte.js";
import { adicionarCue, arquivoDoSomGerado, editarCue, filtroDeMistura, lerSons, misturarSons, removerCue, SONS_GERADOS, cuesParaMisturar } from "./sons.js";
import { criarEpisodio } from "./workspace.js";

const temFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const duracaoAudio = (f: string) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout);
const raiz = () => mkdtempSync(join(tmpdir(), "sons-"));

describe("cues", () => {
  it("adiciona, edita e remove, sempre em ordem de tempo", () => {
    const r = raiz();
    criarEpisodio("ep01-x", {}, r);
    const b = adicionarCue("ep01-x", { tempo: 5, fonte: { tipo: "gerado", id: "ding" } }, r);
    adicionarCue("ep01-x", { tempo: 1.234, fonte: { tipo: "gerado", id: "pop" }, volumeDb: -25 }, r);
    expect(lerSons("ep01-x", r).map((c) => c.tempo)).toEqual([1.23, 5]);
    editarCue("ep01-x", b.id, { volumeDb: -100, tempo: -3 }, r);
    expect(lerSons("ep01-x", r).find((c) => c.id === b.id)).toMatchObject({ volumeDb: -40, tempo: 0 });
    removerCue("ep01-x", b.id, r);
    expect(lerSons("ep01-x", r)).toHaveLength(1);
    expect(() => removerCue("ep01-x", "nada", r)).toThrow(/não encontrado/);
  });
  it("recusa som desconhecido, tempo inválido e arquivo fora da biblioteca", () => {
    const r = raiz();
    criarEpisodio("ep01-x", {}, r);
    expect(() => adicionarCue("ep01-x", { tempo: 1, fonte: { tipo: "gerado", id: "inexistente" } }, r)).toThrow(/desconhecido/);
    expect(() => adicionarCue("ep01-x", { tempo: -1, fonte: { tipo: "gerado", id: "pop" } }, r)).toThrow(/instante/);
    expect(() => adicionarCue("ep01-x", { tempo: 1, fonte: { tipo: "biblioteca", caminho: "../perfil.json" } }, r)).toThrow();
    expect(() => adicionarCue("ep01-x", { tempo: 1, fonte: { tipo: "biblioteca", caminho: "nao-existe.mp3" } }, r)).toThrow();
  });
  it("monta o filtro de mistura sem baixar a voz", () => {
    const f = filtroDeMistura([{ tempo: 1.5, volumeDb: -20 }, { tempo: 3, volumeDb: -22 }]);
    expect(f).toContain("adelay=1500|1500");
    expect(f).toContain("amix=inputs=3:normalize=0");
    expect(f).toContain("volume=-22dB");
  });
});

describe.skipIf(!temFfmpeg)("sons gerados e mistura (ffmpeg)", () => {
  it("gera todos os sons do catálogo, com duração e em cache", () => {
    const r = raiz();
    for (const s of SONS_GERADOS) {
      const f = arquivoDoSomGerado(s.id, r);
      expect(existsSync(f)).toBe(true);
      const d = duracaoAudio(f);
      expect(d).toBeGreaterThan(0.03);
      expect(d).toBeLessThan(1.2);
    }
    expect(arquivoDoSomGerado("pop", r)).toBe(arquivoDoSomGerado("pop", r));
  });

  it("mistura o efeito no instante certo e mantém a duração e o vídeo", () => {
    const r = raiz();
    const dir = mkdtempSync(join(tmpdir(), "mix-"));
    const base = join(dir, "base.mp4");
    // 4 s de vídeo com áudio mudo (voz de teste bem baixa) para o efeito se destacar
    const g = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=180x320:d=4:r=30", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "4", "-pix_fmt", "yuv420p", "-c:a", "aac", base]);
    expect(g.status).toBe(0);
    const saida = join(dir, "mix.mp4");
    misturarSons(base, [{ arquivo: arquivoDoSomGerado("ding", r), tempo: 2, volumeDb: -6 }], saida);
    expect(Math.abs(sondar(saida).duracao - sondar(base).duracao)).toBeLessThan(0.15);
    const nivel = (ss: number) => {
      const v = spawnSync("ffmpeg", ["-v", "info", "-ss", String(ss), "-t", "0.5", "-i", saida, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
      return Number(/max_volume: (-?[\d.]+) dB/.exec(v.stderr)?.[1] ?? -91);
    };
    expect(nivel(0.2)).toBeLessThan(-80); // antes do efeito: silêncio
    expect(nivel(2.0)).toBeGreaterThan(-20); // no efeito
  });

  it("cuesParaMisturar ignora sons que sumiram e avisa", () => {
    const r = raiz();
    criarEpisodio("ep01-x", {}, r);
    mkdirSync(join(r, "workspace", "sons"), { recursive: true });
    writeFileSync(join(r, "workspace", "sons", "meu.mp3"), "x");
    adicionarCue("ep01-x", { tempo: 1, fonte: { tipo: "biblioteca", caminho: "meu.mp3" } }, r);
    adicionarCue("ep01-x", { tempo: 2, fonte: { tipo: "gerado", id: "pop" } }, r);
    const saiu = join(r, "workspace", "sons", "meu.mp3");
    spawnSync("rm", [saiu]);
    const x = cuesParaMisturar("ep01-x", r);
    expect(x.cues).toHaveLength(1);
    expect(x.avisos).toHaveLength(1);
  });
});
