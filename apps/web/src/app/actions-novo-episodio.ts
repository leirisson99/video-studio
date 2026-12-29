"use server";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { adotarRascunho, escolherFormato, lerFormato, sugerirFormato, prepararEstiloDoEpisodio, criarEpisodio, criarWorkspace, parseRoteiro, slugDoRoteiro, workspacePaths } from "@videos-studio/core";
import { iniciarTarefa } from "@/lib/tarefas";
import { RAIZ } from "@/lib/workspace";

const aspas = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const EXT_VIDEO = /\.(mp4|mov|webm|mkv)$/i;

/**
 * Inicia o episódio do bruto à prévia, em segundo plano: transcrição, plano de cortes, legendas, projeto, capa e prévia.
 * Para no checkpoint: a aprovação e o render final continuam sendo seus.
 */
export async function iniciarEpisodioAction(f: { roteiro: string; bruto: string; estilo: string | null; slug?: string; /** formato escolhido já na criação; sem isso vale o retrato e o Claude só sugere depois */ formato?: "retrato" | "paisagem" | null }): Promise<{ slug: string } | { erro: string }> {
  try {
    const roteiro = resolve(f.roteiro.trim());
    const bruto = resolve(f.bruto.trim());
    if (!f.roteiro.trim() || !existsSync(roteiro)) return { erro: "Não encontrei o arquivo do roteiro. Confira o caminho." };
    if (!f.bruto.trim() || !existsSync(bruto)) return { erro: "Não encontrei o vídeo bruto. Confira o caminho." };
    // o bruto é um vídeo ou uma pasta com os takes (vários vídeos)
    const ehPasta = statSync(bruto).isDirectory();
    if (ehPasta ? !readdirSync(bruto).some((n) => EXT_VIDEO.test(n)) : !EXT_VIDEO.test(bruto)) return { erro: ehPasta ? "Não há vídeos (mp4, mov, webm ou mkv) nessa pasta." : "O bruto precisa ser um vídeo (mp4, mov, webm ou mkv) ou uma pasta com os takes." };
    criarWorkspace(RAIZ);
    const parsed = parseRoteiro(readFileSync(roteiro, "utf8"));
    const slug = (f.slug?.trim() || slugDoRoteiro(basename(roteiro), parsed.titulo, basename(dirname(roteiro)))).toLowerCase();
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { erro: "O nome do episódio deve ter só minúsculas, números e hífens." };
    if (!existsSync(workspacePaths(RAIZ).manifesto(slug))) criarEpisodio(slug, { roteiro, bruto, titulo: parsed.titulo }, RAIZ);
    // o estilo escolhido orienta o plano de cortes e o visual (legendas, texto da tela, efeitos) só deste episódio
    await prepararEstiloDoEpisodio(slug, f.estilo, RAIZ);
    // o briefing aceito no chat do videomaker vem por cima do estilo e orienta o plano de cortes
    adotarRascunho(slug, RAIZ);
    if (f.formato === "retrato" || f.formato === "paisagem") {
      if (!lerFormato(slug, RAIZ)) await sugerirFormato(slug, RAIZ, { semClaude: true });
      escolherFormato(slug, f.formato, RAIZ);
    }
    iniciarTarefa(slug, "novo-episodio", [`pnpm videos episodio ${aspas(roteiro)} ${aspas(bruto)} --slug ${slug}`]);
    return { slug };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
