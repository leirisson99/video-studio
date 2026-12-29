import { arquivoDoSomGerado, SONS_GERADOS } from "@videos-studio/core";
import { servirArquivo } from "@/lib/servir";
import { RAIZ } from "@/lib/workspace";

/** Toca um dos sons gerados no computador (criado na primeira vez). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!SONS_GERADOS.some((s) => s.id === id)) return new Response("não encontrado", { status: 404 });
  try {
    return servirArquivo(req, arquivoDoSomGerado(id, RAIZ));
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "erro", { status: 500 });
  }
}
