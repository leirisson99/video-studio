import { join, relative, resolve } from "node:path";
import { PASTAS } from "@/lib/biblioteca";
import { servirArquivo } from "@/lib/servir";
import { paths } from "@/lib/workspace";

export async function GET(req: Request, { params }: { params: Promise<{ pasta: string; arquivo: string[] }> }) {
  const { pasta, arquivo } = await params;
  if (!PASTAS.some((p) => p.id === pasta)) return new Response("não encontrado", { status: 404 });
  const base = resolve(paths().raiz, pasta);
  const alvo = resolve(join(base, ...arquivo.map(decodeURIComponent)));
  if (relative(base, alvo).startsWith("..")) return new Response("não encontrado", { status: 404 });
  return servirArquivo(req, alvo);
}
