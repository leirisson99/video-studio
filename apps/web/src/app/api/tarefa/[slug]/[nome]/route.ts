import { existsSync } from "node:fs";
import { statusTarefa } from "@/lib/tarefas";
import { paths } from "@/lib/workspace";

export const dynamic = "force-dynamic";

const NOMES = ["aplicar-edicoes", "aplicar-sons", "recortar-pessoa", "novo-episodio", "aplicar-formato", "tipografia"];

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; nome: string }> }) {
  const { slug, nome } = await params;
  if (!/^[a-z0-9-]+$/.test(slug) || !NOMES.includes(nome) || !existsSync(paths().manifesto(slug))) return new Response("não encontrado", { status: 404 });
  return Response.json(statusTarefa(slug, nome));
}
