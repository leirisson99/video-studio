import { z } from "zod";
import { CATEGORIAS_EFEITO, PREVIAS, ROTULO_CATEGORIA_EFEITO, type SugestaoEfeito } from "./efeitos-meta.js";
import { listarEfeitos, listarSugestoesDeEfeito, sugerirEfeito } from "./efeitos.js";
import { lerMemoria } from "./memoria.js";
import { pedirJson } from "./motor.js";
import { listarEstilos, type PerfilEstilo } from "./referencia-estilo.js";
import { slugDeSkill } from "./skills-meta.js";

const MAX_SUGESTOES = 4;

export const EfeitosLLMSchema = z.object({
  efeitos: z
    .array(
      z.object({
        nome: z.string().describe("nome curto do efeito, em português"),
        categoria: z.enum(CATEGORIAS_EFEITO),
        descricao: z.string().describe("como o efeito aparece, em uma ou duas frases"),
        uso: z.string().describe("onde usar, em uma frase"),
        parametros: z
          .array(z.object({ chave: z.string(), rotulo: z.string(), valor: z.number(), unidade: z.enum(["", "ms", "px", "x", "dB"]), min: z.number(), max: z.number() }))
          .describe("de 0 a 4 números ajustáveis"),
        previa: z.enum(PREVIAS).describe("a animação de prévia mais parecida"),
        motivo: z.string().describe("o que, na descrição da referência, levou a essa sugestão"),
      }),
    )
    .describe(`de 0 a ${MAX_SUGESTOES} efeitos novos`),
});
export type EfeitosLLM = z.infer<typeof EfeitosLLMSchema>;

export function promptDeEfeitos(p: PerfilEstilo, existentes: { nome: string; descricao: string }[], regras: string[], pendentes: string[]): string {
  const d = p.descricao!;
  const m = p.medidas;
  return `Uma pessoa edita vídeos curtos verticais e mantém uma biblioteca de efeitos (movimentos de texto, câmera, transições, acabamento). Ela analisou um vídeo de referência. Abaixo, o que foi OBSERVADO nele.

Referência: ${p.nome}
- Resumo: ${d.resumo}
- Legendas: ${d.legendas}
- Texto na tela: ${d.textoNaTela}
- Enquadramento: ${d.enquadramento}
- Transições: ${d.transicoes}
- Ritmo medido: ~${m.cortesPorMinuto} trocas de plano por minuto, plano médio de ${m.duracaoMediaPlano}s.

Tarefa: proponha de 0 a ${MAX_SUGESTOES} efeitos que aparecem nessa referência e que AINDA NÃO existem na biblioteca.
- Só proponha o que a descrição acima sustenta. Sem evidência clara, devolva poucos efeitos ou nenhum. Não invente.
- Cada efeito deve ser um efeito de edição reutilizável (ex.: "Tremida na batida", "Flash branco no corte"), nunca conteúdo, fala ou marca da referência.
- Parâmetros: números que a pessoa ajusta (duração em ms, deslocamento em px, escala em x). valor deve ficar entre min e max.
- "motivo": cite o trecho da observação que justifica.
- O sistema JÁ faz sempre estas coisas básicas, então não as sugira: legenda em caixa escura arredondada com a palavra atual em destaque, cartões de título em vidro escuro, lista numerada que entra um item por vez e esmaece os anteriores, fade simples de entrada e saída, jump cut.
- Não repita nem renomeie estes, que já existem:
${existentes.map((e) => `  - ${e.nome}: ${e.descricao}`).join("\n")}
${pendentes.length ? `- Já há sugestões pendentes, também não repita: ${pendentes.join("; ")}\n` : ""}${regras.length ? `Regras de edição que a pessoa já definiu (respeite o espírito delas):\n${regras.map((r) => `  - ${r}`).join("\n")}\n` : ""}Categorias possíveis: ${CATEGORIAS_EFEITO.map((c) => `${c} (${ROTULO_CATEGORIA_EFEITO[c]})`).join(", ")}.
Responda só com o JSON.`;
}

/** Limpa o que o Claude devolveu: números dentro dos limites, chaves em slug, nada duplicado. */
export function converterSugestoes(llm: EfeitosLLM, fonte: string): Omit<SugestaoEfeito, "id" | "criadoEm">[] {
  const out: Omit<SugestaoEfeito, "id" | "criadoEm">[] = [];
  const nomes = new Set<string>();
  for (const x of llm.efeitos) {
    if (out.length >= MAX_SUGESTOES) break;
    const nome = x.nome.trim().slice(0, 80);
    if (!nome || nomes.has(nome.toLowerCase())) continue;
    nomes.add(nome.toLowerCase());
    const chaves = new Set<string>();
    const parametros = x.parametros
      .slice(0, 4)
      .map((p) => {
        const min = Math.min(p.min, p.max);
        const max = Math.max(p.min, p.max);
        return { chave: slugDeSkill(p.chave).replace(/-/g, "_").slice(0, 40) || "valor", rotulo: p.rotulo.trim().slice(0, 60) || "Valor", valor: Math.min(Math.max(p.valor, min), max), unidade: p.unidade, min, max };
      })
      .filter((p) => Number.isFinite(p.valor) && !chaves.has(p.chave) && chaves.add(p.chave));
    out.push({
      efeito: { nome, categoria: x.categoria, descricao: x.descricao.trim().slice(0, 400), uso: x.uso.trim().slice(0, 200), parametros, previa: x.previa, status: "planejado", fonte: `Referência: ${fonte}`.slice(0, 200) },
      motivo: x.motivo.trim().slice(0, 400) || "Aparece no vídeo de referência.",
    });
  }
  return out;
}

export interface ResultadoSugestaoEfeitos {
  sugestoes: SugestaoEfeito[];
  custoUsd?: number;
  motivo?: string;
}

/** Pede ao Claude ideias de efeito a partir do que foi observado no estilo de referência. Nada entra na biblioteca sem aceite. */
export async function sugerirEfeitosDoEstilo(estiloId: string, opts: { raiz?: string; modelo?: string } = {}): Promise<ResultadoSugestaoEfeitos> {
  const raiz = opts.raiz ?? process.cwd();
  const perfil = listarEstilos(raiz).find((p) => p.id === estiloId);
  if (!perfil) throw new Error("Estilo não encontrado.");
  if (!perfil.descricao) throw new Error("Esse estilo só tem as medidas. Crie-o de novo com a descrição do Claude ligada: é ela que mostra os efeitos do vídeo.");

  const regras = lerMemoria(raiz).regras.filter((r) => r.ativa).map((r) => r.texto);
  const pendentes = listarSugestoesDeEfeito(raiz).map((s) => s.efeito.nome);
  const existentes = listarEfeitos(raiz).map((e) => ({ nome: e.nome, descricao: e.descricao }));
  const r = await pedirJson(promptDeEfeitos(perfil, existentes, regras, pendentes), EfeitosLLMSchema, { modelo: opts.modelo, timeoutMs: 180_000 });

  const novas: SugestaoEfeito[] = [];
  for (const s of converterSugestoes(r.dados, perfil.nome)) {
    try {
      novas.push(sugerirEfeito(s, raiz));
    } catch {
      /* já existe efeito ou sugestão com esse nome */
    }
  }
  return { sugestoes: novas, custoUsd: r.custoUsd, motivo: novas.length ? undefined : "O Claude não viu nessa referência nada que a biblioteca ainda não tenha." };
}
