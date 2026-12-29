import { join } from "node:path";
import { FONTE_800, FONTE_800_EXT, PASTA_FONTES } from "@videos-studio/core";
import { servirArquivo } from "@/lib/servir";

const PERMITIDAS = [FONTE_800, FONTE_800_EXT];

export async function GET(req: Request, { params }: { params: Promise<{ nome: string }> }) {
  const { nome } = await params;
  if (!PERMITIDAS.includes(nome)) return new Response("não encontrado", { status: 404 });
  const r = servirArquivo(req, join(PASTA_FONTES, nome));
  r.headers.set("Cache-Control", "public, max-age=86400");
  return r;
}
