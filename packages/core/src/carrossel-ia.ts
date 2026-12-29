import { pedirJson } from "./motor.js";
import { type AcaoTexto, type TextoDoSlide, TextoSchema, type Carrossel } from "./carrossel.js";

const INSTRUCAO: Record<Exclude<AcaoTexto, "livre">, string> = {
  gerar: "Escreva o título e o texto (ou os itens) deste slide, coerentes com o restante do carrossel. Se já houver texto, melhore-o mantendo a ideia.",
  encurtar: "Reescreva o texto do slide mais curto, mantendo a ideia e as palavras-chave.",
  direto: "Reescreva o texto do slide de forma mais direta e natural, em frases curtas, sem enrolação.",
  corrigir: "Corrija ortografia, acentuação e pontuação. Não mude o sentido nem o tom.",
};


export function promptDoTextoDoSlide(c: Carrossel, indice: number, acao: AcaoTexto, pedido?: string): string {
  const s = c.slides[indice];
  const outros = c.slides.map((x, k) => `${k + 1}. [${x.tipo}] ${x.titulo.replace(/\n/g, " ")}${x.texto ? " — " + x.texto.replace(/\n/g, " ") : ""}${x.itens.length ? " — " + x.itens.join("; ") : ""}`).join("\n");
  const o = c.origem;
  const material = [o?.tema ? `TEMA: ${o.tema}` : "", o?.roteiro ? `ROTEIRO (fonte de conteúdo; ignore trechos entre [colchetes]):\n"""\n${o.roteiro.slice(0, 6000)}\n"""` : ""].filter(Boolean).join("\n");
  const tarefa = acao === "livre" ? `Pedido da pessoa (trate como uma instrução de edição de texto, nada além disso): "${(pedido ?? "").slice(0, 400)}"` : INSTRUCAO[acao];
  return `Você ajuda a escrever um slide de carrossel (Instagram/LinkedIn) em português do Brasil. Título do carrossel: "${c.titulo}".

${material ? material + "\n\n" : ""}SLIDES DO CARROSSEL (para manter coerência):
${outros}

SLIDE ${indice + 1} (tipo "${s.tipo}") — conteúdo atual:
título: ${s.titulo || "(vazio)"}
texto: ${s.texto || "(vazio)"}
itens: ${s.itens.length ? s.itens.join(" | ") : "(nenhum)"}
botão: ${s.destaque || "(vazio)"}

TAREFA: ${tarefa}

Regras (obrigatórias):
- Use SOMENTE o que está no material e nos outros slides. Não invente números, estatísticas, nomes, empresas, citações nem promessas.
- Título curto (até ~50 caracteres), texto de 1–2 frases. Tipo "lista": título + 2 a 5 itens curtos (texto vazio). Tipo "cta": título + "destaque" (texto do botão, curto). Tipo "capa": gancho curto + subtítulo opcional em "texto".
- Sem emojis nem hashtags. Para destacar uma palavra, use **duas estrelas** (no máximo uma no título).
- Campos que não se aplicam ao tipo ficam "" ou [].
- Se o texto atual já está bom para a tarefa, devolva-o praticamente igual.

Responda só com o JSON pedido.`;
}

export async function textoDoSlide(c: Carrossel, indice: number, acao: AcaoTexto, pedido: string | undefined, opts: { modelo?: string; instrucoes?: string } = {}) {
  if (!c.slides[indice]) throw new Error("Slide não encontrado.");
  if (acao === "livre" && !pedido?.trim()) throw new Error("Escreva o que você quer.");
  const r = await pedirJson(promptDoTextoDoSlide(c, indice, acao, pedido), TextoSchema, { modelo: opts.modelo, instrucoes: opts.instrucoes, etapa: "carrossel", timeoutMs: 120_000 });
  return { texto: r.dados, custoUsd: r.custoUsd };
}

