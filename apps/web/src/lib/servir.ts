import { createReadStream, existsSync, statSync } from "node:fs";
import { extname } from "node:path";
import { Readable } from "node:stream";

export const TIPOS: Record<string, string> = {
  ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mkv": "video/x-matroska",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".srt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".pdf": "application/pdf", ".woff2": "font/woff2", ".ttf": "font/ttf",
};

/** Serve um arquivo local com suporte a Range (o vídeo precisa disso para avançar). */
export function servirArquivo(req: Request, arquivo: string): Response {
  const tipo = TIPOS[extname(arquivo).toLowerCase()];
  if (!tipo || !existsSync(arquivo) || !statSync(arquivo).isFile()) return new Response("não encontrado", { status: 404 });
  const total = statSync(arquivo).size;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") ?? "");
  const inicio = m?.[1] ? Number(m[1]) : 0;
  const fim = m?.[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  if (m && (inicio > fim || inicio >= total)) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  const corpo = Readable.toWeb(createReadStream(arquivo, { start: inicio, end: fim })) as ReadableStream;
  return new Response(corpo, {
    status: m ? 206 : 200,
    headers: {
      "Content-Type": tipo,
      "Accept-Ranges": "bytes",
      "Content-Length": String(fim - inicio + 1),
      ...(m ? { "Content-Range": `bytes ${inicio}-${fim}/${total}` } : {}),
    },
  });
}
