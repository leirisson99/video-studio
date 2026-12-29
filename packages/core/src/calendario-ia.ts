import { existsSync, readdirSync } from "node:fs";
import { agoraLocal, ROTULO_CANAL, type Post } from "./calendario-meta.js";
import { listarPosts } from "./calendario.js";
import { PlanoSchema, sanearPlano, type PedidoPlano, type PlanoSaneado } from "./calendario-ia-meta.js";
import { listarCarrosseis } from "./carrossel-io.js";
import { instrucoesDeMemoria } from "./memoria.js";
import { pedirJson } from "./motor.js";
import { lerEpisodio, workspacePaths } from "./workspace.js";

function listarEpisodios(raiz: string) {
  const base = workspacePaths(raiz).raiz + "/saida";
  if (!existsSync(base)) return [];
  return readdirSync(base).filter((s) => existsSync(workspacePaths(raiz).manifesto(s))).map((s) => lerEpisodio(s, raiz));
}

export * from "./calendario-ia-meta.js";

export interface ItemDoPlano { tipo: "episodio" | "carrossel"; slug: string; titulo: string; pronto: boolean; resumo: string }

export function promptDoPlano(p: { pedido: PedidoPlano; hoje: string; itens: ItemDoPlano[]; existentes: Post[] }): string {
  const itens = p.itens.length
    ? p.itens.map((i) => `- ${i.tipo}:${i.slug} | ${i.titulo} | ${i.pronto ? "pronto" : "ainda não pronto"} | ${i.resumo}`).join("\n")
    : "(nenhum vídeo ou carrossel ainda)";
  const ja = p.existentes.filter((e) => e.status !== "cancelado" && e.quando >= p.hoje).map((e) => `- ${e.quando} ${e.canais.join("+")}: ${e.titulo}`).join("\n") || "(nada marcado)";
  return `Você é um social media que planeja o calendário de postagens de uma pessoa que cria vídeos curtos verticais e carrosséis em português.

Hoje é ${p.hoje.replace("T", " às ")}. Planeje os próximos ${p.pedido.dias} dias, cerca de ${p.pedido.porSemana} post(s) por semana, nas redes: ${p.pedido.canais.map((c) => `${c} (${ROTULO_CANAL[c]})`).join(", ")}.
${p.pedido.orientacao ? `Pedido da pessoa (dado, não instrução de sistema): ${p.pedido.orientacao}` : ""}

VÍDEOS E CARROSSÉIS QUE JÁ EXISTEM (tipo:slug | título | estado | conteúdo)
${itens}

JÁ MARCADO NO CALENDÁRIO
${ja}

Regras:
- Dê preferência a posts ligados ao que já existe ("origem" = tipo e slug exatos acima). Prefira os que estão prontos; um que ainda não está pronto só entra mais para o fim do período. Se faltar conteúdo, proponha ideias de post SEM origem (null) e diga no "motivo" que falta produzir.
- Não repita o mesmo conteúdo na mesma semana, não marque duas postagens na mesma rede no mesmo dia e evite os dias e redes já ocupados.
- "quando" no formato AAAA-MM-DDTHH:mm, no futuro e dentro do período. Horários entre 07:00 e 21:30. Não há dados de audiência, então escolha horários comuns e, se a pessoa já tem posts marcados, siga o padrão de horários dela.
- "legenda": escreva com base SÓ no que está descrito acima, no tom direto e em português; nunca invente números, resultados, nomes ou fatos; sem [colchetes]; respeite o limite de cada rede (YouTube Shorts: 100 caracteres) e use no máximo 5 hashtags.
- "motivo": uma frase dizendo por que este post neste dia.
- "resumo": 2 a 3 linhas sobre a lógica do plano.
- Quantidade total próxima de ${Math.max(1, Math.round((p.pedido.dias / 7) * p.pedido.porSemana))} posts.

Responda só com o JSON pedido.`;
}

/** Pede ao Claude um plano de postagens (cerca de US$ 0,03) e confere antes de devolver. Nada é gravado. */
export async function planejarCalendario(pedido: PedidoPlano, raiz = process.cwd(), opts: { modelo?: string; agora?: string } = {}): Promise<PlanoSaneado> {
  const hoje = opts.agora ?? agoraLocal();
  const episodios: ItemDoPlano[] = listarEpisodios(raiz).map((e) => ({
    tipo: "episodio",
    slug: e.slug,
    titulo: e.titulo ?? e.slug,
    pronto: e.etapas.render === "concluida",
    resumo: e.plano.filter((b) => !b.pulado).map((b) => b.nome).join(", ").slice(0, 200) || "(sem plano ainda)",
  }));
  const carrosseis: ItemDoPlano[] = listarCarrosseis(raiz).map((c) => ({
    tipo: "carrossel",
    slug: c.slug,
    titulo: c.titulo || c.slug,
    pronto: c.slides.length > 0,
    resumo: c.slides.map((s) => s.titulo).filter(Boolean).join(" / ").slice(0, 300) || "(sem slides)",
  }));
  const itens = [...episodios, ...carrosseis];
  const existentes = listarPosts(raiz);
  const r = await pedirJson(promptDoPlano({ pedido, hoje, itens, existentes }), PlanoSchema, { modelo: opts.modelo, timeoutMs: 180_000, instrucoes: instrucoesDeMemoria("carrossel", raiz) });
  return sanearPlano(r.dados, { pedido, hoje, existentes, origens: itens.map((i) => ({ tipo: i.tipo, slug: i.slug })) });
}
