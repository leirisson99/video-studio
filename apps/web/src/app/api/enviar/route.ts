import { createWriteStream, existsSync, mkdirSync, rmSync } from "node:fs";
import { extname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { paths } from "@/lib/workspace";

const PASTAS = { video: "bruto", referencia: "referencias", exemplo: "referencias" } as const;

/** Recebe o vídeo cru (PUT) e grava em disco aos poucos. O nome no disco é gerado aqui. */
export async function PUT(req: Request) {
  const q = new URL(req.url).searchParams;
  const pasta = PASTAS[q.get("tipo") as keyof typeof PASTAS];
  const nome = q.get("nome") ?? "";
  const ext = extname(nome).toLowerCase();
  const imagem = q.get("tipo") === "exemplo";
  if (!pasta || !(imagem ? /^\.(png|jpe?g|webp)$/ : /^\.(mp4|mov|webm|mkv)$/).test(ext)) return Response.json({ erro: imagem ? "Envie imagens (png, jpg ou webp)." : "Envie um vídeo (mp4, mov, webm ou mkv)." }, { status: 400 });
  if (!req.body) return Response.json({ erro: "Arquivo vazio." }, { status: 400 });
  // vários takes do mesmo vídeo entram numa pasta só (o lote)
  const lote = pasta === "bruto" && /^[a-z0-9]{6,20}$/.test(q.get("lote") ?? "") ? q.get("lote")! : "";
  const dir = join(paths().raiz, pasta, "enviados", lote);
  mkdirSync(dir, { recursive: true });
  const base = nome.slice(0, -ext.length).normalize("NFD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 50) || "video";
  let destino = join(dir, `${base}${ext}`);
  for (let i = 2; existsSync(destino); i++) destino = join(dir, `${base}-${i}${ext}`);
  try {
    await pipeline(Readable.fromWeb(req.body as never), createWriteStream(destino));
  } catch {
    rmSync(destino, { force: true });
    return Response.json({ erro: "O envio falhou." }, { status: 500 });
  }
  return Response.json({ caminho: lote ? dir : destino });
}
