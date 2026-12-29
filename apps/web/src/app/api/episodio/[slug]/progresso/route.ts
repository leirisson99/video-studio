import { existsSync } from "node:fs";
import { edicaoAoVivo, lerAnalise, lerEpisodio, planoAprovado, resumoDoVisual, EFEITOS_PADRAO, visualDoEpisodio } from "@videos-studio/core";
import { statusTarefa } from "@/lib/tarefas";
import { paths, RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug) || !existsSync(paths().manifesto(slug))) return new Response("não encontrado", { status: 404 });
  const ep = lerEpisodio(slug, RAIZ);
  const v = visualDoEpisodio(slug, RAIZ);
  const nome = (id: string) => EFEITOS_PADRAO.find((e) => e.id === id)?.nome ?? id;
  const visual = v ? { estilo: v.nome, itens: resumoDoVisual(v.visual, nome) } : null;
  let aoVivo = null;
  try { aoVivo = edicaoAoVivo(slug, RAIZ); } catch { /* arquivo sendo escrito: vem na próxima leitura */ }
  return Response.json({ visual, aoVivo, dicas: lerAnalise(slug, RAIZ)?.dicas ?? [], titulo: ep.titulo ?? slug, etapas: ep.etapas, aprovado: planoAprovado(ep), tarefa: statusTarefa(slug, "novo-episodio") });
}
