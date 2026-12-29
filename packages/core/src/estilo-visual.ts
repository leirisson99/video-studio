import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { EFEITOS_PADRAO, type Efeito } from "./efeitos-meta.js";
import { listarEfeitos } from "./efeitos.js";
import { lerEstilo } from "./estilo.js";
import type { Estilo } from "./estilo-meta.js";
import { aplicarVisualAoEstilo, aplicarVisualAosEfeitos, EFEITOS_DO_ESTILO, sanearVisual, VisualSchema, type Visual } from "./estilo-visual-meta.js";
import { pedirJson } from "./motor.js";
import { ativarEstilo, atualizarEstilo, listarEstilos, type PerfilEstilo } from "./referencia-estilo.js";
import { workspacePaths } from "./workspace.js";

export * from "./estilo-visual-meta.js";

const arquivo = (slug: string, raiz: string) => join(workspacePaths(raiz).episodio(slug), "estilo-visual.json");
const FixoSchema = z.object({ estiloId: z.string(), nome: z.string(), visual: VisualSchema });
export type VisualDoEpisodio = z.infer<typeof FixoSchema>;

export function promptDoVisual(p: PerfilEstilo): string {
  const m = p.medidas;
  const d = p.descricao;
  const efeitos = EFEITOS_DO_ESTILO.map((id) => EFEITOS_PADRAO.find((e) => e.id === id)).filter((e): e is Efeito => !!e).map((e) => `- ${e.id}: ${e.nome}. ${e.descricao}`).join("\n");
  return `Você traduz o estilo de um vídeo de referência em ajustes visuais para um vídeo curto vertical (9:16) falado em português.

ESTILO "${p.nome}"
Medidas do vídeo de referência: ${m.cortesPorMinuto} trocas de plano por minuto; plano médio de ${m.duracaoMediaPlano}s; brilho ${m.brilho}; saturação ${m.saturacao}; cores dominantes: ${m.coresDominantes.join(", ") || "(nenhuma)"}.
${d ? `Descrição feita por observação:\n- Geral: ${d.resumo}\n- Legendas: ${d.legendas}\n- Texto na tela: ${d.textoNaTela}\n- Enquadramento: ${d.enquadramento}\n- Transições: ${d.transicoes}` : "(sem descrição; use só as medidas e deixe como null o que as medidas não permitem decidir)"}

O que você pode ajustar:
- "legendas": posicao (topo|meio|inferior), maxPalavras (1 a 5: quantas palavras aparecem por vez), tamanho (44 a 88). null se a referência não mostra legendas.
- "telas" (texto na tela): posicao (auto|topo|inferior). "auto" = lado oposto ao da legenda. null se não há dado.
- "acento": cor de destaque, que PRECISA ser exatamente uma das cores dominantes acima e clara o bastante para ler sobre fundo escuro. null se nenhuma serve.
- "efeitos": ids a LIGAR e a DESLIGAR, só entre:
${efeitos}

Regras (obrigatórias):
- Decida só pelo que a descrição ou as medidas sustentam. Na dúvida, null ou lista vazia: o padrão da pessoa continua valendo.
- Muito movimento/cortes rápidos (acima de ~25 trocas por minuto) sugerem corte-zoom e legendas curtas (1 a 3 palavras); estilo calmo, poucos cortes e planos longos sugerem desligar corte-zoom.
- Não invente cores nem efeitos fora da lista.
- "motivos": uma frase curta em português por escolha, dizendo em que você se baseou.

Responda só com o JSON pedido.`;
}

/** Pede ao Claude o visual do estilo (cerca de US$ 0,05) e guarda no perfil. */
export async function gerarVisualDoEstilo(id: string, raiz = process.cwd(), opts: { modelo?: string } = {}): Promise<Visual> {
  const p = listarEstilos(raiz).find((x) => x.id === id);
  if (!p) throw new Error("Estilo não encontrado.");
  const r = await pedirJson(promptDoVisual(p), VisualSchema, { modelo: opts.modelo, timeoutMs: 180_000 });
  const visual = sanearVisual(r.dados, p.medidas.coresDominantes);
  atualizarEstilo(id, { visual }, raiz);
  return visual;
}

/**
 * Prepara o estilo de um episódio: ativa o estilo (orienta o plano de cortes), gera o visual se ainda não existe
 * e grava uma cópia em saida/<slug>/estilo-visual.json. `null` = sem estilo. As Configurações da pessoa não mudam.
 */
export async function prepararEstiloDoEpisodio(slug: string, estiloId: string | null, raiz = process.cwd()): Promise<VisualDoEpisodio | null> {
  ativarEstilo(estiloId, raiz);
  const f = arquivo(slug, raiz);
  if (estiloId === null) {
    rmSync(f, { force: true });
    return null;
  }
  const p = listarEstilos(raiz).find((x) => x.id === estiloId)!;
  const visual = p.visual ?? (await gerarVisualDoEstilo(estiloId, raiz));
  const fixo: VisualDoEpisodio = { estiloId, nome: p.nome, visual };
  mkdirSync(workspacePaths(raiz).episodio(slug), { recursive: true });
  writeFileSync(f, JSON.stringify(fixo, null, 2) + "\n");
  return fixo;
}

export function visualDoEpisodio(slug: string, raiz = process.cwd()): VisualDoEpisodio | null {
  const f = arquivo(slug, raiz);
  if (!existsSync(f)) return null;
  try {
    return FixoSchema.parse(JSON.parse(readFileSync(f, "utf8")));
  } catch {
    return null;
  }
}

/** O estilo deste episódio: as Configurações da pessoa com o visual do estilo escolhido por cima. */
export function estiloDoEpisodio(slug: string, raiz = process.cwd()): Estilo {
  return aplicarVisualAoEstilo(lerEstilo(raiz), visualDoEpisodio(slug, raiz)?.visual);
}

/** A biblioteca de efeitos deste episódio, com o que o estilo ligou ou desligou. */
export function efeitosDoEpisodio(slug: string, raiz = process.cwd()): Efeito[] {
  return aplicarVisualAosEfeitos(listarEfeitos(raiz), visualDoEpisodio(slug, raiz)?.visual);
}
