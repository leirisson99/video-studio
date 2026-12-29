import { basename, join } from "node:path";
import { servirArquivo } from "@/lib/servir";
import { paths } from "@/lib/workspace";

/** Serve os entregáveis do episódio. Só arquivos da pasta do episódio. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; nome: string }> }) {
  const { slug, nome } = await params;
  if (!/^[a-z0-9-]+$/.test(slug) || nome !== basename(nome)) return new Response("não encontrado", { status: 404 });
  return servirArquivo(req, join(paths().episodio(slug), nome));
}
