import { pedirJson } from "./motor.js";
import { PropostaSchema, type Operacao } from "./edicao-ia-meta.js";

export interface PalavraDoTrecho { t: string; i: number; f: number }
export interface TrechoParaPrompt { bloco: string; trecho: number; arquivo: string; inicio: number; fim: number; palavras: PalavraDoTrecho[] }

export function promptDeEdicao(pedido: string, trechos: TrechoParaPrompt[]): string {
  const lista = trechos
    .map((t) => `BLOCO "${t.bloco}" · trecho ${t.trecho} · bruto ${t.arquivo} · de ${t.inicio.toFixed(2)}s a ${t.fim.toFixed(2)}s\n${t.palavras.map((w) => `[${w.i.toFixed(2)}-${w.f.toFixed(2)}]${w.t}`).join(" ")}`)
    .join("\n\n");
  return `Você ajuda a editar os CORTES de um vídeo curto falado em português. A pessoa pediu:

"""
${pedido.slice(0, 600)}
"""

Abaixo estão os trechos que hoje ficam no vídeo, com cada palavra e seu instante no vídeo bruto (segundos).

${lista}

Você pode propor só dois tipos de mudança:
- "cortar": tira um intervalo (de, ate) de dentro de um trecho (no começo, no fim ou no meio). Use os instantes das palavras: "de" = início da primeira palavra a sair; "ate" = fim da última palavra a sair (some 0,03s no "ate" se o corte ficar abrupto). Não corte o final de palavras que ficam.
- "remover": tira o trecho inteiro.
"trecho" é o número mostrado acima (começa em 1). Para "remover", "de" e "ate" ficam null.

Regras (obrigatórias):
- Faça somente o que o pedido diz. Se o pedido não se aplica a nenhum trecho, devolva a lista vazia e explique em "resumo".
- Use só instantes que existem nas palavras acima. Não invente falas nem tempos.
- Não remova o único trecho de um bloco. Não proponha mais de 8 mudanças.
- "motivo": uma frase curta em português, dizendo o que sai (cite as palavras).
- "resumo": uma frase curta com o que você vai fazer.

Responda só com o JSON pedido.`;
}

/** Pede ao Claude as mudanças de corte. Não grava nada: a tela mostra a proposta e executa depois que a pessoa aceitar. */
export async function pedirEdicao(pedido: string, trechos: TrechoParaPrompt[], opts: { modelo?: string; instrucoes?: string } = {}) {
  if (!pedido.trim()) throw new Error("Escreva o que você quer mudar.");
  if (!trechos.length) throw new Error("O plano ainda não tem trechos para editar.");
  const r = await pedirJson(promptDeEdicao(pedido, trechos), PropostaSchema, { modelo: opts.modelo, instrucoes: opts.instrucoes, timeoutMs: 180_000 });
  return { resumo: r.dados.resumo, operacoes: r.dados.operacoes as Operacao[], custoUsd: r.custoUsd };
}

