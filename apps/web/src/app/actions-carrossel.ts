"use server";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { revalidatePath } from "next/cache";
import {
  CarrosselSchema,
  carrosselPaths,
  criarCarrosselNovo,
  exportarCarrossel,
  gerarTextoDoSlide,
  gerarIlustracao,
  FORMATOS,
  lerEstilo,
  type AcaoTexto,
  type TextoDoSlide,
  lerCarrossel,
  salvarCarrossel,
  type Formato,
} from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

type Resultado<T> = { erro: string } | T;
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function novoCarrossel(f: { titulo: string; tema: string; roteiro: string; modo: "branco" | "rascunho"; slides: number; formato: Formato }): Promise<Resultado<{ slug: string }>> {
  try {
    const c = await criarCarrosselNovo(f, RAIZ);
    revalidatePath("/carrosseis");
    return { slug: c.slug };
  } catch (e) {
    return { erro: msg(e) };
  }
}

export async function salvarCarrosselAction(slug: string, dados: unknown): Promise<Resultado<{ atualizadoEm: string }>> {
  try {
    const atual = lerCarrossel(slug, RAIZ);
    const novo = CarrosselSchema.parse({ ...atual, ...(dados as object), slug, criadoEm: atual.criadoEm, atualizadoEm: atual.atualizadoEm, origem: atual.origem });
    const salvo = salvarCarrossel(novo, RAIZ);
    revalidatePath(`/carrosseis/${slug}`);
    return { atualizadoEm: salvo.atualizadoEm };
  } catch (e) {
    return { erro: msg(e) };
  }
}

export async function exportarCarrosselAction(slug: string): Promise<Resultado<{ slides: number; em: number }>> {
  try {
    const r = exportarCarrossel(lerCarrossel(slug, RAIZ), RAIZ);
    return { slides: r.png.length, em: Date.now() };
  } catch (e) {
    return { erro: msg(e) };
  }
}

const EXT_IMAGEM = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const MAX_IMAGEM = 20 * 1024 * 1024;

/** Recebe uma imagem enviada pela tela e guarda em workspace/imagens/carrosseis/. Devolve o caminho relativo a workspace/imagens. */
export async function enviarImagem(fd: FormData): Promise<Resultado<{ caminho: string }>> {
  try {
    const arq = fd.get("arquivo");
    if (!(arq instanceof File) || !arq.size) return { erro: "Escolha uma imagem." };
    const ext = extname(arq.name).toLowerCase();
    if (!EXT_IMAGEM.has(ext)) return { erro: "Formato não aceito. Use PNG, JPG, WEBP ou GIF." };
    if (arq.size > MAX_IMAGEM) return { erro: "Imagem grande demais (máximo 20 MB)." };
    const dir = join(carrosselPaths("x", RAIZ).imagens, "carrosseis");
    mkdirSync(dir, { recursive: true });
    const base = arq.name.slice(0, -ext.length).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "imagem";
    let nome = `${base}${ext}`;
    for (let n = 2; existsSync(join(dir, nome)); n++) nome = `${base}-${n}${ext}`;
    writeFileSync(join(dir, nome), Buffer.from(await arq.arrayBuffer()));
    return { caminho: `carrosseis/${nome}` };
  } catch (e) {
    return { erro: msg(e) };
  }
}

/** Pede ao Claude o texto de um slide (gerar, encurtar, etc.). Não grava: a tela mostra e a pessoa aceita ou descarta. */
export async function gerarTextoAction(slug: string, dados: unknown, indice: number, acao: AcaoTexto, pedido?: string): Promise<Resultado<{ texto: TextoDoSlide; custoUsd?: number }>> {
  try {
    // usa o estado atual da tela (pode ter alterações não salvas), validado como no salvar
    const atual = lerCarrossel(slug, RAIZ);
    const c = CarrosselSchema.parse({ ...atual, ...(dados as object), slug, criadoEm: atual.criadoEm, atualizadoEm: atual.atualizadoEm, origem: atual.origem });
    const r = await gerarTextoDoSlide(c, indice, acao, pedido, RAIZ);
    return { texto: r.texto, custoUsd: r.custoUsd };
  } catch (e) {
    return { erro: msg(e) };
  }
}

/** Desenha uma ilustração (sem texto) com o Claude para o slide e guarda na biblioteca de imagens. */
export async function gerarImagemAction(slug: string, descricao: string, contexto: string, imagemCheia: boolean): Promise<Resultado<{ caminho: string; resumo: string; custoUsd?: number }>> {
  try {
    const c = lerCarrossel(slug, RAIZ);
    const { largura, altura } = imagemCheia ? FORMATOS[c.formato] : { largura: 1080, altura: 720 };
    const cores = lerEstilo(RAIZ).cores;
    return await gerarIlustracao({ descricao, contexto: contexto.replace(/\*\*/g, ""), largura, altura, cores: { fundo: "#0b0d12", acento: cores.acento, texto: cores.texto } }, RAIZ);
  } catch (e) {
    return { erro: msg(e) };
  }
}
