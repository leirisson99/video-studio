"use server";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { criarEpisodio, criarWorkspace, ehLinkDeVideo, lerEpisodio, lerTipografia, registrarFeedback, salvarEpisodio, salvarTipografia, workspacePaths } from "@videos-studio/core";
import { iniciarRender } from "@/lib/render";
import { iniciarTarefa, statusTarefa } from "@/lib/tarefas";
import { RAIZ } from "@/lib/workspace";
import { aprovar } from "./actions";

const aspas = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function criarVideoAction(f: { video: string; referencia: string; estilo: string }): Promise<{ slug: string } | { erro: string }> {
  try {
    const video = resolve(f.video);
    if (!f.video || !existsSync(video)) return { erro: "Envie o vídeo primeiro." };
    const ref = f.referencia.trim();
    if (ref && !ehLinkDeVideo(ref) && !existsSync(ref)) return { erro: "A referência precisa ser um vídeo enviado ou um link." };
    if (f.estilo && !/^[a-z0-9-]+$/.test(f.estilo)) return { erro: "Estilo inválido." };
    criarWorkspace(RAIZ);
    const agora = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
    const slug = `video-${agora}`;
    criarEpisodio(slug, { bruto: video, titulo: "Meu vídeo" }, RAIZ);
    const origem = ref ? ` --referencia ${aspas(ref)}` : f.estilo ? ` --estilo ${f.estilo}` : "";
    iniciarTarefa(slug, "novo-episodio", [`pnpm videos criar ${slug} ${aspas(video)}${origem}`]);
    return { slug };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

/** Continua de onde parou: o que já foi feito é aproveitado. */
export async function retomarAction(slug: string): Promise<{ erro?: string }> {
  try {
    const ep = lerEpisodio(slug, RAIZ);
    if (!ep.bruto) return { erro: "Não encontrei o vídeo deste pedido." };
    iniciarTarefa(slug, "novo-episodio", [`pnpm videos criar ${slug} ${aspas(ep.bruto)}`]);
    return {};
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

/** "Quer mudar algo?": o editor aprende com o pedido e refaz a prévia. */
export async function pedirMudancaAction(slug: string, texto: string): Promise<{ erro?: string; resumo?: string }> {
  try {
    const ep = lerEpisodio(slug, RAIZ);
    if (statusTarefa(slug, "novo-episodio").rodando) return { erro: "O vídeo ainda está sendo editado." };
    if (!ep.roteiro || !ep.bruto) return { erro: "Este vídeo não pode ser refeito por aqui." };
    const a = await registrarFeedback(slug, texto, RAIZ);
    const tipografia = lerTipografia(slug, RAIZ).montagem === "tipografia";
    if (tipografia) {
      salvarTipografia(slug, { cortes: undefined }, RAIZ);
      const atual = lerEpisodio(slug, RAIZ);
      atual.etapas.previa = atual.etapas.render = "pendente";
      salvarEpisodio(atual, RAIZ);
    }
    iniciarTarefa(slug, "novo-episodio", [`pnpm videos episodio ${aspas(ep.roteiro)} ${aspas(ep.bruto)} --slug ${slug}${tipografia ? "" : " --refazer plano"}`]);
    return { resumo: a.naoAtendido ? `Não consigo fazer sozinho: ${a.naoAtendido}` : "Anotado. Estou refazendo o vídeo." };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

/** A pessoa viu a prévia e gostou: aprova e gera o vídeo final. */
export async function finalizarAction(slug: string): Promise<{ erro?: string }> {
  try {
    if (!existsSync(resolve(workspacePaths(RAIZ).episodio(slug), `${slug}-previa.mp4`))) return { erro: "A prévia ainda não está pronta." };
    await aprovar(slug);
    iniciarRender(slug);
    return {};
  } catch (e) {
    return { erro: mensagem(e) };
  }
}
