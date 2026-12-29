import { createWriteStream, rmSync } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { destinoDeUpload } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

/** Recebe um arquivo cru (PUT) e grava em disco aos poucos, para aguentar vídeos grandes sem carregar tudo na memória. */
export async function PUT(req: Request, { params }: { params: Promise<{ pasta: string }> }) {
  const { pasta } = await params;
  const nome = new URL(req.url).searchParams.get("nome") ?? "";
  const declarado = Number(req.headers.get("content-length")) || undefined;
  let d;
  try {
    d = destinoDeUpload(pasta, nome, declarado, RAIZ);
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
  if (!req.body) return Response.json({ erro: "Arquivo vazio." }, { status: 400 });
  let bytes = 0;
  const limite = new Transform({
    transform(chunk, _, cb) {
      bytes += chunk.length;
      cb(bytes > d.maxBytes ? new Error("limite") : null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(req.body as never), limite, createWriteStream(d.abs));
  } catch {
    rmSync(d.abs, { force: true });
    return Response.json({ erro: "O envio falhou ou passou do limite de tamanho." }, { status: 413 });
  }
  return Response.json({ caminho: d.caminho });
}
