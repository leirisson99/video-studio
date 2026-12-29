import { spawnSync } from "node:child_process";
import { platform } from "node:os";
import { localizarClaude } from "./motor.js";
import { whisperDisponivel } from "./transcricao.js";

export interface Checagem {
  nome: string;
  ok: boolean;
  versao?: string;
  obrigatoria: boolean;
  /** Como instalar, por sistema. */
  instalar: Partial<Record<"linux" | "darwin" | "win32", string>>;
}

function rodar(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  if (r.error || r.status !== 0) return undefined;
  return (r.stdout || r.stderr).split("\n")[0].trim();
}

const ALVOS: Omit<Checagem, "ok" | "versao">[] = [
  { nome: "node", obrigatoria: true, instalar: { linux: "https://nodejs.org (ou nvm)", darwin: "brew install node", win32: "winget install OpenJS.NodeJS" } },
  { nome: "ffmpeg", obrigatoria: true, instalar: { linux: "sudo apt install ffmpeg", darwin: "brew install ffmpeg", win32: "winget install ffmpeg" } },
  { nome: "claude", obrigatoria: true, instalar: { linux: "npm i -g @anthropic-ai/claude-code", darwin: "npm i -g @anthropic-ai/claude-code", win32: "npm i -g @anthropic-ai/claude-code" } },
  { nome: "chrome", obrigatoria: false, instalar: { linux: "sudo apt install chromium", darwin: "brew install --cask google-chrome", win32: "winget install Google.Chrome" } },
  { nome: "whisper", obrigatoria: false, instalar: { linux: "pnpm videos instalar-whisper", darwin: "pnpm videos instalar-whisper", win32: "pnpm videos instalar-whisper" } },
];

const VERSAO: Record<string, () => string | undefined> = {
  node: () => process.version,
  ffmpeg: () => rodar("ffmpeg", ["-version"]),
  claude: () => {
    const bin = localizarClaude();
    return bin ? rodar(bin, ["--version"]) : undefined;
  },
  chrome: () =>
    rodar("google-chrome", ["--version"]) ?? rodar("chromium", ["--version"]) ?? rodar("chromium-browser", ["--version"]),
  whisper: () => (whisperDisponivel() ? "faster-whisper (.venv)" : undefined),
};

export function rodarDoctor(): Checagem[] {
  return ALVOS.map((a) => {
    const versao = VERSAO[a.nome]?.();
    return { ...a, ok: Boolean(versao), versao };
  });
}

export function sistema() {
  const p = platform();
  return p === "darwin" || p === "win32" ? p : "linux";
}
