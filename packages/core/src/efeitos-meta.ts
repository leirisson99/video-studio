import { z } from "zod";

/** Biblioteca de efeitos: parte pura (sem acesso a arquivos), usada também pela interface. */

export const CATEGORIAS_EFEITO = ["texto", "titulo", "camera", "transicao", "acabamento", "camadas", "som"] as const;
export type CategoriaEfeito = (typeof CATEGORIAS_EFEITO)[number];
export const ROTULO_CATEGORIA_EFEITO: Record<CategoriaEfeito, string> = {
  texto: "Texto e legenda",
  titulo: "Títulos",
  camera: "Câmera e zoom",
  transicao: "Transições",
  acabamento: "Acabamento",
  camadas: "Camadas",
  som: "Som",
};

/** "aplicado": o render já usa. "parcial": existe uma versão simples. "planejado": está no catálogo, ainda não é aplicado no vídeo. */
export const STATUS_EFEITO = ["aplicado", "parcial", "planejado"] as const;
export const ORIGENS_EFEITO = ["padrao", "manual", "aprendido"] as const;
export const ROTULO_ORIGEM = { padrao: "Padrão", manual: "Seu", aprendido: "Aprendido" } as const;

export const PREVIAS = ["entrada", "mascara", "palavras", "janela", "zoom-in", "zoom-out", "pullback", "paralaxe", "wipe", "corte-zoom", "match", "glitch", "blur", "grain", "glow", "som", "atras", "generico"] as const;

export const ParametroSchema = z.object({
  chave: z.string().min(1).max(40),
  rotulo: z.string().min(1).max(60),
  valor: z.number(),
  unidade: z.string().max(8).default(""),
  min: z.number().optional(),
  max: z.number().optional(),
});
export type Parametro = z.infer<typeof ParametroSchema>;

export const EfeitoSchema = z.object({
  id: z.string().min(1).max(60),
  nome: z.string().min(1).max(80),
  categoria: z.enum(CATEGORIAS_EFEITO),
  descricao: z.string().max(400).default(""),
  /** Onde usar, em uma frase. */
  uso: z.string().max(200).default(""),
  parametros: z.array(ParametroSchema).max(12).default([]),
  previa: z.enum(PREVIAS).default("generico"),
  status: z.enum(STATUS_EFEITO).default("planejado"),
  origem: z.enum(ORIGENS_EFEITO).default("padrao"),
  /** De onde veio, para efeitos aprendidos (ex.: nome do estilo de referência). */
  fonte: z.string().max(200).optional(),
  ativo: z.boolean().default(true),
});
export type Efeito = z.infer<typeof EfeitoSchema>;

export const SugestaoEfeitoSchema = z.object({
  id: z.string(),
  efeito: EfeitoSchema.omit({ id: true, origem: true, ativo: true }),
  motivo: z.string().max(400),
  criadoEm: z.string(),
});
export type SugestaoEfeito = z.infer<typeof SugestaoEfeitoSchema>;

const p = (chave: string, rotulo: string, valor: number, unidade = "", min?: number, max?: number): Parametro => ({ chave, rotulo, valor, unidade, min, max });

type Base = Omit<Efeito, "origem" | "ativo" | "fonte">;
const e = (x: Partial<Base> & Pick<Base, "id" | "nome" | "categoria" | "previa">): Base => ({ descricao: "", uso: "", parametros: [], status: "planejado", ...x });

/** Efeitos novos que mudam bastante o visual: começam desligados, a pessoa (ou um estilo de referência) liga. */
const LIGADOS_SO_POR_PEDIDO = ["wipe", "glitch", "motion-blur", "parallax", "match-cut", "track-matte"];

/** Catálogo padrão (da spec de efeitos). Os números são o ponto de partida; a pessoa muda por efeito. */
export const EFEITOS_PADRAO: Efeito[] = (
  [
    e({ id: "easing", nome: "Easing (sem movimento linear)", categoria: "acabamento", previa: "entrada", status: "aplicado",
      descricao: "Entrada desacelerando no fim, saída acelerando no começo. Nenhum movimento em velocidade constante.",
      uso: "Todo movimento na tela.",
      parametros: [p("entrada", "Duração da entrada", 400, "ms", 150, 800), p("saida", "Duração da saída", 200, "ms", 100, 500)] }),
    e({ id: "legenda-palavra", nome: "Legenda palavra por palavra", categoria: "texto", previa: "palavras", status: "aplicado",
      descricao: "A palavra falada fica em destaque, no tempo da voz.", uso: "Legenda de todo o vídeo.",
      parametros: [p("maxPalavras", "Palavras por vez", 4, "", 1, 6)] }),
    e({ id: "mask-reveal", nome: "Mask reveal", categoria: "titulo", previa: "mascara", status: "aplicado",
      descricao: "O texto sobe de dentro de uma máscara, linha por linha.", uso: "Título e manchete.",
      parametros: [p("duracao", "Duração", 420, "ms", 200, 900), p("atraso", "Atraso entre linhas", 80, "ms", 0, 300)] }),
    e({ id: "split-text", nome: "Split text", categoria: "texto", previa: "palavras", status: "aplicado",
      descricao: "Cada palavra entra deslizando um pouco, no ritmo da fala.", uso: "Legenda no tempo da voz.",
      parametros: [p("duracao", "Duração", 220, "ms", 100, 500), p("deslocamento", "Deslocamento vertical", 18, "px", 0, 60)] }),
    e({ id: "track-matte", nome: "Track matte", categoria: "titulo", previa: "janela", status: "aplicado",
      descricao: "Texto gigante e grosso funciona como janela: a imagem aparece dentro das letras.", uso: "Abertura.",
      parametros: [p("zoom", "Zoom do vídeo nas letras", 1.8, "x", 1.2, 3)] }),
    e({ id: "zoom-in", nome: "Zoom in", categoria: "camera", previa: "zoom-in", status: "aplicado",
      descricao: "Aproxima devagar na frase-chave.", uso: "Frase-chave.",
      parametros: [p("escala", "Escala final", 1.25, "x", 1.05, 2), p("duracao", "Duração", 900, "ms", 300, 2000)] }),
    e({ id: "zoom-out", nome: "Zoom out", categoria: "camera", previa: "zoom-out", status: "aplicado",
      descricao: "Volta ao enquadramento normal, dando respiro.", uso: "Respiro e fecho.",
      parametros: [p("escala", "Escala inicial", 1.25, "x", 1.05, 2), p("duracao", "Duração", 900, "ms", 300, 2000)] }),
    e({ id: "corte-zoom", nome: "Corte com zoom", categoria: "camera", previa: "corte-zoom", status: "aplicado",
      descricao: "A cada corte, alterna entre enquadramento normal e mais aproximado. Parece gravado com duas câmeras.", uso: "Troca de bloco e emendas.",
      parametros: [p("escala", "Escala", 1.07, "x", 1.02, 1.5)] }),
    e({ id: "pullback", nome: "Pullback", categoria: "camera", previa: "pullback", status: "aplicado",
      descricao: "Começa muito perto e recua até o enquadramento normal.", uso: "Abertura e revelação.",
      parametros: [p("escala", "Escala inicial", 1.8, "x", 1.1, 3), p("duracao", "Duração", 800, "ms", 300, 2000)] }),
    e({ id: "parallax", nome: "Parallax", categoria: "camadas", previa: "paralaxe", status: "aplicado",
      descricao: "Fundo, foto e texto andam em velocidades diferentes e dão profundidade.", uso: "Camadas de imagem e texto.",
      parametros: [p("fundo", "Velocidade do fundo", 0.3, "x", 0, 1), p("foto", "Velocidade da foto", 0.6, "x", 0, 1)] }),
    e({ id: "texto-atras", nome: "Texto atrás da pessoa", categoria: "camadas", previa: "atras", status: "aplicado",
      descricao: "A pessoa recortada fica na frente do texto grande, que passa por trás dela.", uso: "Títulos de abertura e frases fortes. Exige recortar a pessoa do vídeo (videos recortar).",
      parametros: [p("maximo", "Títulos atrás da pessoa", 1, "", 1, 5)] }),
    e({ id: "wipe", nome: "Wipe", categoria: "transicao", previa: "wipe", status: "aplicado",
      descricao: "Uma faixa de cor atravessa a tela e troca de cena.", uso: "Problema para solução, checklist.",
      parametros: [p("duracao", "Duração", 420, "ms", 200, 900)] }),
    e({ id: "match-cut", nome: "Match cut", categoria: "transicao", previa: "match", status: "aplicado",
      descricao: "Na troca de bloco, o enquadramento do rosto é alinhado ao do plano anterior (mesmo tamanho e posição) e assenta em seguida. Faz a troca parecer uma continuação.", uso: "Viradas de conceito.",
      parametros: [p("duracao", "Tempo para assentar", 260, "ms", 120, 600)] }),
    e({ id: "glitch", nome: "Glitch", categoria: "transicao", previa: "glitch", status: "aplicado",
      descricao: "Falha curta com cores deslocadas.", uso: "Momento do erro. No máximo 2 por vídeo.",
      parametros: [p("duracao", "Duração", 160, "ms", 80, 400), p("deslocamento", "Deslocamento RGB", 8, "px", 2, 24), p("maximo", "Máximo por vídeo", 2, "", 1, 5)] }),
    e({ id: "motion-blur", nome: "Motion blur", categoria: "acabamento", previa: "blur", status: "aplicado",
      descricao: "Borra o movimento rápido para ficar natural.", uso: "Zoom rápido e wipe.",
      parametros: [p("amostras", "Amostras por frame", 6, "", 2, 16)] }),
    e({ id: "grain", nome: "Grain", categoria: "acabamento", previa: "grain", status: "aplicado",
      descricao: "Granulado sutil em todo o vídeo, tira a cara de digital limpo.", uso: "Vídeo inteiro.",
      parametros: [p("opacidade", "Opacidade", 0.06, "", 0, 0.3)] }),
    e({ id: "glow", nome: "Glow", categoria: "acabamento", previa: "glow", status: "aplicado",
      descricao: "Brilho suave em volta do que importa.", uso: "Número, palavra-chave e CTA.",
      parametros: [p("blur", "Desfoque", 32, "px", 4, 80), p("opacidade", "Opacidade", 0.45, "", 0.1, 1)] }),
    e({ id: "som-movimento", nome: "Som de movimento", categoria: "som", previa: "som", status: "aplicado",
      descricao: "Whoosh, pop e clique acompanhando as entradas e trocas, baixinho sob a voz.", uso: "Movimentos principais. Veja a aba Áudio do editor.",
      parametros: [p("volume", "Volume", -20, "dB", -40, 0)] }),
  ] satisfies Base[]
).map((x) => ({ ...x, origem: "padrao" as const, ativo: !LIGADOS_SO_POR_PEDIDO.includes(x.id) }));

export interface FiltroEfeitos {
  categoria?: CategoriaEfeito | "todas";
  origem?: (typeof ORIGENS_EFEITO)[number] | "todas";
  busca?: string;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function filtrarEfeitos(lista: Efeito[], f: FiltroEfeitos): Efeito[] {
  const b = semAcento((f.busca ?? "").trim());
  return lista.filter(
    (x) =>
      (!f.categoria || f.categoria === "todas" || x.categoria === f.categoria) &&
      (!f.origem || f.origem === "todas" || x.origem === f.origem) &&
      (!b || semAcento(`${x.nome} ${x.descricao} ${x.uso} ${ROTULO_CATEGORIA_EFEITO[x.categoria]}`).includes(b)),
  );
}

export function paginar<T>(lista: T[], pagina: number, porPagina: number): { itens: T[]; pagina: number; paginas: number; total: number } {
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const pg = Math.min(Math.max(1, Math.floor(pagina) || 1), paginas);
  return { itens: lista.slice((pg - 1) * porPagina, pg * porPagina), pagina: pg, paginas, total: lista.length };
}
