"use server";
import { revalidatePath } from "next/cache";
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { basename, extname, isAbsolute, join, relative, resolve } from "node:path";
import { criarGuiaDetalhado, adicionarEstiloPronto, baixarReferenciaDeLink, ehLinkDeVideo, workspacePaths, gerarVisualDoEstilo, sugerirEfeitosDoEstilo, ativarEstilo, criarEstiloDeReferencia, excluirEstilo, resolverItem } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type R = { erro?: string; aviso?: string };
async function rodar(fn: () => Promise<R | void> | R | void): Promise<R> {
  try {
    const r = (await fn()) ?? {};
    revalidatePath("/estilos");
    return r;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Mede um vídeo da pasta Referências. Só essa pasta é aceita. */
export async function medirEstiloAction(caminho: string, nome: string, descrever: boolean): Promise<R> {
  return rodar(async () => {
    const arquivo = resolverItem("referencias", caminho, RAIZ);
    const p = await criarEstiloDeReferencia({ arquivo, nome, descrever }, RAIZ);
    if (descrever && !p.descricao) return { aviso: "Medido, mas o Claude não conseguiu descrever o vídeo. Ficaram só as medidas." };
  });
}
export async function ativarEstiloAction(id: string | null): Promise<R> {
  return rodar(() => void ativarEstilo(id, RAIZ));
}
export async function excluirEstiloAction(id: string): Promise<R> {
  return rodar(() => excluirEstilo(id, RAIZ));
}

/** Pede ao Claude ideias de efeito vistas nessa referência. Chama o Claude (centavos de dólar). */
export async function sugerirEfeitosAction(id: string): Promise<R & { total?: number }> {
  try {
    const r = await sugerirEfeitosDoEstilo(id, { raiz: RAIZ });
    revalidatePath("/efeitos");
    return { total: r.sugestoes.length, aviso: r.motivo };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Pede ao Claude como o estilo muda o visual dos episódios (legendas, texto da tela, destaque, efeitos). */
export async function gerarVisualAction(id: string): Promise<R> {
  return rodar(async () => void (await gerarVisualDoEstilo(id, RAIZ)));
}

const EXT_VIDEO = /\.(mp4|mov|webm|mkv)$/i;

/**
 * "Copiar estilo" em um clique: guarda uma cópia do vídeo em Referências (o original não é tocado), mede ritmo, pausas,
 * volume e cor e, se `completo`, pede ao Claude a descrição e o visual do estilo (legendas, texto da tela, destaque, efeitos).
 * O estilo nasce inativo; ele só passa a valer quando você o escolhe ao criar um episódio.
 */
export async function copiarEstiloAction(origem: string, nome: string, completo: boolean): Promise<R & { id?: string; nome?: string }> {
  try {
    const pastaRef = resolve(workspacePaths(RAIZ).raiz, "referencias");
    // caminho absoluto = arquivo escolhido no computador; relativo = item da pasta Referências
    // link http(s) = baixa o vídeo para Referências (só para medir o estilo) e segue como arquivo
    const src = ehLinkDeVideo(origem) ? await baixarReferenciaDeLink(origem, RAIZ) : isAbsolute(origem) ? resolve(origem) : resolverItem("referencias", origem, RAIZ);
    if (!existsSync(src) || !statSync(src).isFile()) return { erro: "Não encontrei o vídeo. Escolha o arquivo de novo." };
    if (!EXT_VIDEO.test(src)) return { erro: "A referência precisa ser um vídeo (mp4, mov, webm ou mkv)." };
    let arquivo = src;
    if (relative(pastaRef, src).startsWith("..")) {
      mkdirSync(pastaRef, { recursive: true });
      const ext = extname(src);
      const base = basename(src, ext);
      arquivo = join(pastaRef, basename(src));
      for (let i = 2; existsSync(arquivo); i++) arquivo = join(pastaRef, `${base}-${i}${ext}`);
      copyFileSync(src, arquivo);
    }
    const p = await criarEstiloDeReferencia({ arquivo, nome, descrever: completo }, RAIZ);
    let aviso: string | undefined;
    if (completo) {
      if (!p.descricao) aviso = "Medi o vídeo, mas o Claude não conseguiu descrevê-lo. Ficaram só as medidas.";
      else {
        // estuda a referência: guia, receita visual e lições para a Memória
        try { await criarGuiaDetalhado(p.id, RAIZ); } catch { aviso = "Estilo copiado, mas não consegui estudar a referência agora. Use “Gerar guia detalhado” no cartão do estilo."; }
        try { await gerarVisualDoEstilo(p.id, RAIZ); } catch { aviso = "Estilo copiado, mas não consegui gerar o visual agora. Ele é gerado quando você usar o estilo em um episódio."; }
      }
    }
    revalidatePath("/estilos");
    return { id: p.id, nome: p.nome, aviso };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Adiciona um estilo da galeria aos estilos do projeto (inativo; só vale quando você o escolhe em um episódio). */
export async function adicionarEstiloProntoAction(id: string): Promise<R & { id?: string }> {
  try {
    const p = adicionarEstiloPronto(id, RAIZ);
    revalidatePath("/estilos");
    return { id: p.id };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
