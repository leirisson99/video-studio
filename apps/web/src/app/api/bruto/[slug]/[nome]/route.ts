import { basename } from "node:path";
import { listarBrutos, lerEpisodio } from "@videos-studio/core";
import { servirArquivo } from "@/lib/servir";
import { paths, RAIZ } from "@/lib/workspace";
import { existsSync } from "node:fs";

/** Serve um bruto de um episódio, só se ele estiver na lista de brutos daquele episódio. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; nome: string }> }) {
  const { slug, nome } = await params;
  if (!/^[a-z0-9-]+$/.test(slug) || !existsSync(paths().manifesto(slug))) return new Response("não encontrado", { status: 404 });
  const ep = lerEpisodio(slug, RAIZ);
  if (!ep.bruto || !existsSync(ep.bruto)) return new Response("não encontrado", { status: 404 });
  const arquivo = listarBrutos(ep.bruto).find((a) => basename(a) === decodeURIComponent(nome));
  return arquivo ? servirArquivo(req, arquivo) : new Response("não encontrado", { status: 404 });
}
