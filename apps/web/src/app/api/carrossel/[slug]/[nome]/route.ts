import { basename, join } from "node:path";
import { carrosselPaths } from "@videos-studio/core";
import { servirArquivo } from "@/lib/servir";
import { RAIZ } from "@/lib/workspace";

/** Serve os arquivos exportados (slides em PNG e o PDF). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; nome: string }> }) {
  const { slug, nome } = await params;
  if (!/^[a-z0-9-]+$/.test(slug) || nome !== basename(nome)) return new Response("não encontrado", { status: 404 });
  const r = servirArquivo(req, join(carrosselPaths(slug, RAIZ).saida, nome));
  r.headers.set("Cache-Control", "no-store");
  return r;
}
