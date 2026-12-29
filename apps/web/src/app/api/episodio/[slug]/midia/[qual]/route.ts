import { join } from "node:path";
import { servirArquivo } from "@/lib/servir";
import { paths } from "@/lib/workspace";

const ARQUIVOS: Record<string, string[]> = {
  cortado: ["projeto", "assets", "bruto-cortado.mp4"],
  fonte: ["tipografia", "composicao", "assets", "fonte.ttf"],
};

/** O vídeo já cortado e a fonte da montagem, para a tela de edição ao vivo. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; qual: string }> }) {
  const { slug, qual } = await params;
  if (!/^[a-z0-9-]+$/.test(slug) || !Object.hasOwn(ARQUIVOS, qual)) return new Response("não encontrado", { status: 404 });
  return servirArquivo(req, join(paths().episodio(slug), ...ARQUIVOS[qual]));
}
