import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  criarEpisodio, criarWorkspace, estudarReferencia, lerEpisodio, listarEstilos, montagemDaReferencia, ativarEstilo, pastaRoteiros,
  roteiroDaFala, salvarEpisodio, salvarTipografia, TranscricaoSchema, workspacePaths,
} from "@videos-studio/core";
import { episodio } from "./episodio.js";
import { transcrever } from "./etapas.js";

const passo = (t: string) => console.log(`PASSO: ${t}`);

export async function criar(slug: string, brutoArg: string, o: { referencia?: string; estilo?: string }) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error("O nome deve ter só minúsculas, números e hífens.");
  const bruto = resolve(brutoArg);
  if (!existsSync(bruto)) throw new Error(`Vídeo não encontrado: ${bruto}`);
  criarWorkspace();
  const roteiro = join(pastaRoteiros(process.cwd()), `${slug}.md`);
  if (!existsSync(workspacePaths().manifesto(slug))) criarEpisodio(slug, { roteiro, bruto });

  // o pedido fica guardado para "tentar de novo" continuar com a mesma referência
  const arqPedido = join(workspacePaths().episodio(slug), "pedido.json");
  const pedido = o.referencia || o.estilo || !existsSync(arqPedido) ? o : (JSON.parse(readFileSync(arqPedido, "utf8")) as typeof o);
  writeFileSync(arqPedido, JSON.stringify(pedido, null, 2) + "\n");
  const estiloId = pedido.referencia ? await estudarReferencia(pedido.referencia, process.cwd(), passo) : pedido.estilo;

  if (!existsSync(roteiro)) {
    passo("Ouvindo o seu vídeo");
    await transcrever(slug, { modelo: "medium" });
    const falado = TranscricaoSchema.array().parse(JSON.parse(readFileSync(join(workspacePaths().episodio(slug), "transcricao.json"), "utf8")))
      .map((t) => t.palavras.map((p) => p.palavra.trim()).join(" ")).join("\n\n");
    passo("Separando o que vale do que foi erro");
    mkdirSync(dirname(roteiro), { recursive: true });
    writeFileSync(roteiro, await roteiroDaFala(falado));
    const ep = lerEpisodio(slug);
    ep.titulo = /^# (.+)$/m.exec(readFileSync(roteiro, "utf8"))?.[1] ?? ep.titulo;
    salvarEpisodio(ep);
  }

  if (estiloId && montagemDaReferencia(estiloId) === "tipografia") {
    if (existsSync(resolve("modelos/rvm.onnx"))) salvarTipografia(slug, { montagem: "tipografia" });
    else console.warn("⚠ A tipografia mista não está instalada (bash scripts/tipografia/instalar.sh). O vídeo sai na montagem padrão.");
  }

  passo("Editando o vídeo");
  // o estilo vale só para este vídeo: o que estava ativo continua ativo
  const ativoAntes = listarEstilos().find((e) => e.ativo)?.id ?? null;
  try {
    await episodio(roteiro, bruto, { slug, aprovar: false, modelo: "medium", estilo: estiloId ?? "nenhum" });
  } finally {
    ativarEstilo(ativoAntes);
  }
}
