import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { sondar } from "@videos-studio/core";
import { servirArquivo } from "@/lib/servir";
import { paths } from "@/lib/workspace";

const MAX_SEG = 600;

/**
 * Imagens da linha do tempo geradas do vídeo de prévia: `quadros` (uma miniatura por segundo)
 * e `onda` (forma de onda do áudio). Ficam em cache na pasta do episódio e são refeitas se a prévia mudar.
 */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; tipo: string }> }) {
  const { slug, tipo } = await params;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !["quadros", "onda"].includes(tipo)) return new Response("não encontrado", { status: 404 });
  const dir = paths().episodio(slug);
  const previa = join(dir, `${slug}-previa.mp4`);
  if (!existsSync(previa)) return new Response("sem prévia", { status: 404 });
  const saida = join(dir, `faixa-${tipo}.png`);
  if (!existsSync(saida) || statSync(saida).mtimeMs < statSync(previa).mtimeMs) {
    const dur = Math.min(sondar(previa).duracao, MAX_SEG);
    const args =
      tipo === "quadros"
        ? ["-vf", `fps=1,scale=-2:56,tile=${Math.max(1, Math.ceil(dur))}x1`, "-frames:v", "1", "-an"]
        : ["-filter_complex", `aformat=channel_layouts=mono,showwavespic=s=${Math.min(8000, Math.ceil(dur * 40))}x64:colors=0x34d399`, "-frames:v", "1", "-vn"];
    const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-t", String(dur), "-i", previa, ...args, saida], { encoding: "utf8" });
    if (r.status !== 0) return new Response(`ffmpeg falhou: ${r.stderr.slice(-300)}`, { status: 500 });
  }
  return servirArquivo(req, saida);
}
