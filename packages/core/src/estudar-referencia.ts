/** Uma referência vira, sozinha, tudo o que o editor guarda: estilo, guia, visual, lições, efeitos e skill. */
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { baixarReferenciaDeLink, ehLinkDeVideo } from "./baixar-link.js";
import { gerarVisualDoEstilo } from "./estilo-visual.js";
import { criarGuiaDetalhado, guiaDoEstilo, montagemDaReferencia } from "./guia-detalhado.js";
import { criarEstiloDeReferencia, listarEstilos } from "./referencia-estilo.js";
import { adicionarSkill, listarSkills } from "./skills.js";
import { sugerirEfeitosDoEstilo } from "./sugerir-efeitos.js";
import { workspacePaths } from "./workspace.js";

async function impressao(arquivo: string) {
  const h = createHash("sha1");
  await pipeline(createReadStream(arquivo), h);
  return h.digest("hex");
}

/** Devolve o id do estilo. O mesmo vídeo não é estudado duas vezes. */
export async function estudarReferencia(origem: string, raiz = process.cwd(), aoPasso: (t: string) => void = () => {}): Promise<string> {
  const pastaRef = resolve(workspacePaths(raiz).raiz, "referencias");
  const src = ehLinkDeVideo(origem) ? await baixarReferenciaDeLink(origem, raiz) : resolve(origem);
  if (!existsSync(src)) throw new Error("Não encontrei o vídeo de referência.");
  const marca = await impressao(src);
  const pastaDo = (id: string) => join(workspacePaths(raiz).raiz, "estilos", id);
  const arqMarca = (id: string) => join(pastaDo(id), "origem.sha1");

  let id = listarEstilos(raiz).find((e) => existsSync(arqMarca(e.id)) && readFileSync(arqMarca(e.id), "utf8") === marca)?.id;
  if (!id) {
    let arquivo = src;
    if (relative(pastaRef, src).startsWith("..")) {
      mkdirSync(pastaRef, { recursive: true });
      arquivo = join(pastaRef, basename(src));
      for (let i = 2; existsSync(arquivo); i++) arquivo = join(pastaRef, `${basename(src, extname(src))}-${i}${extname(src)}`);
      copyFileSync(src, arquivo);
    }
    aoPasso("Medindo o ritmo da referência");
    const p = await criarEstiloDeReferencia({ arquivo, nome: basename(src, extname(src)).replace(/[_-]+/g, " ").slice(0, 60), descrever: true }, raiz);
    id = p.id;
    mkdirSync(pastaDo(id), { recursive: true });
    writeFileSync(arqMarca(id), marca);
  }

  if (!guiaDoEstilo(id, raiz) || !montagemDaReferencia(id, raiz)) {
    aoPasso("Aprendendo como a referência foi editada");
    await criarGuiaDetalhado(id, raiz);
  }
  const estilo = listarEstilos(raiz).find((e) => e.id === id)!;

  // o que vem a seguir é um extra: se falhar, o vídeo sai mesmo assim
  const extra = async (rotulo: string, fn: () => unknown) => {
    try { await fn(); } catch (e) { console.warn(`⚠ ${rotulo}: ${e instanceof Error ? e.message : String(e)}`); }
  };
  aoPasso("Salvando o estilo, os efeitos e a skill");
  await extra("visual", () => estilo.visual ?? gerarVisualDoEstilo(id, raiz));
  await extra("efeitos", () => sugerirEfeitosDoEstilo(id, { raiz }));
  await extra("skill", () => {
    const nome = `Estilo: ${estilo.nome}`.slice(0, 80);
    // nasce desligada: o estilo já vale nos vídeos que usam esta referência, sem vazar para os outros
    if (!listarSkills(raiz).some((s) => s.nome === nome)) adicionarSkill({ nome, conteudo: guiaDoEstilo(id, raiz)!, origem: `referência ${basename(src)}` }, raiz);
  });
  return id;
}
