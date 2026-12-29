import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { workspacePaths } from "./workspace.js";

export const ehLinkDeVideo = (s: string) => {
  try {
    const u = new URL(s.trim());
    return (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname.includes(".");
  } catch {
    return false;
  }
};

/** yt-dlp no PATH ou no lugar onde o pip --user o instala. */
export function localizarYtDlp(): string | null {
  const candidatos = ["yt-dlp", join(homedir(), ".local", "bin", "yt-dlp"), "/usr/local/bin/yt-dlp", "/usr/bin/yt-dlp"];
  for (const c of candidatos) {
    if (c.includes("/") && !existsSync(c)) continue;
    if (spawnSync(c, ["--version"], { stdio: "ignore" }).status === 0) return c;
  }
  return null;
}

/** Argumentos fixos: um vídeo só (sem playlist), até 1080p, MP4, no máximo 300 MB. O link vai depois de `--`, nunca como opção. */
export function argsDoYtDlp(url: string, pasta: string): string[] {
  return [
    "--no-playlist", "--no-warnings", "--restrict-filenames",
    // IPv4 e prazo curto de rede: em redes com IPv6 quebrado o download ficava parado sem erro
    "-4", "--socket-timeout", "20",
    "-f", "bv*[height<=1080]+ba/b[height<=1080]/b",
    "--merge-output-format", "mp4",
    "--max-filesize", "300M",
    "--no-overwrites",
    "-o", join(pasta, "%(title).60B-%(id)s.%(ext)s"),
    "--print", "after_move:filepath",
    "--", url.trim(),
  ];
}

/** Resume o erro do yt-dlp em uma frase útil para a pessoa. */
export function explicarErroDoYtDlp(saida: string): string {
  const linha = saida.split("\n").map((l) => l.trim()).filter((l) => /^ERROR/i.test(l)).pop() ?? "";
  if (/not a bot|confirm you.re not/i.test(linha)) return "O YouTube pediu para confirmar que você não é um robô e bloqueou o download. Baixe o vídeo e arraste o arquivo.";
  if (/login|sign in|cookies|private|age/i.test(linha)) return "Esse vídeo exige login ou é privado (comum no Instagram e no TikTok).";
  if (/unsupported url/i.test(linha)) return "Esse site não é suportado.";
  if (/larger than max-filesize|max-filesize/i.test(saida)) return "O vídeo é grande demais (máximo 300 MB).";
  if (/unable to download|http error|network|resolve/i.test(linha)) return "Não consegui acessar o link (sem internet ou o site bloqueou).";
  return linha ? `O download falhou: ${linha.replace(/^ERROR:\s*/i, "").slice(0, 160)}` : "O download falhou.";
}

/**
 * Baixa o vídeo de um link para workspace/referencias/ (só para medir o estilo; nunca entra em um episódio).
 * Devolve o caminho do arquivo. Quem usa é responsável por respeitar os termos da plataforma.
 */
export function baixarReferenciaDeLink(url: string, raiz = process.cwd(), opts: { timeoutMs?: number } = {}): Promise<string> {
  if (!ehLinkDeVideo(url)) return Promise.reject(new Error("Cole um link http:// ou https:// válido."));
  const bin = localizarYtDlp();
  if (!bin) return Promise.reject(new Error("O yt-dlp não está instalado. Instale com `pip install --user yt-dlp` ou baixe o vídeo e arraste o arquivo."));
  const pasta = join(workspacePaths(raiz).raiz, "referencias");
  mkdirSync(pasta, { recursive: true });
  return new Promise((ok, falha) => {
    const p = spawn(bin, argsDoYtDlp(url, pasta), { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const t = setTimeout(() => { p.kill(); falha(new Error("O download demorou demais. Baixe o vídeo e arraste o arquivo.")); }, opts.timeoutMs ?? 300_000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(t); falha(e); });
    p.on("close", (code) => {
      clearTimeout(t);
      const arquivo = out.trim().split("\n").pop()?.trim() ?? "";
      if (code === 0 && arquivo && existsSync(arquivo)) ok(arquivo);
      else falha(new Error(explicarErroDoYtDlp(err + out)));
    });
  });
}
