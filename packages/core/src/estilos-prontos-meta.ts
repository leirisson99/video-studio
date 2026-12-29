import type { Descricao, Medidas } from "./referencia-estilo.js";
import type { Visual } from "./estilo-visual-meta.js";

/** Estilo que já vem no app. Os números de ritmo são alvos de edição, não medidas de um vídeo. */
export interface EstiloPronto {
  id: string;
  nome: string;
  resumo: string;
  tags: string[];
  /** Ritmo-alvo (trocas por minuto, plano médio, pausas) que orienta o plano de cortes. */
  ritmo: { cortesPorMinuto: number; duracaoMediaPlano: number; pausasPorMinuto: number; primeiroCorte: number };
  descricao: Omit<Descricao, "resumo">;
  visual: Visual;
}

const v = (legendas: NonNullable<Visual["legendas"]>, telas: "auto" | "topo" | "inferior", acento: string | null, ligar: string[], desligar: string[], motivos: string[]): Visual => ({
  legendas,
  telas: { posicao: telas },
  acento,
  efeitos: { ligar, desligar },
  motivos,
});

export const ESTILOS_PRONTOS: EstiloPronto[] = [
  {
    id: "direto-ao-ponto",
    nome: "Direto ao ponto",
    resumo: "Fala para a câmera, cortes curtos e legendas claras embaixo. Serve para a maioria dos vídeos.",
    tags: ["padrão", "fala direta", "equilibrado"],
    ritmo: { cortesPorMinuto: 22, duracaoMediaPlano: 2.7, pausasPorMinuto: 3, primeiroCorte: 2.5 },
    descricao: { legendas: "embaixo, 3 palavras por vez, palavra atual em destaque", textoNaTela: "título curto no topo quando o assunto muda", enquadramento: "pessoa de frente, punch-in leve nas emendas", transicoes: "corte seco" },
    visual: v({ posicao: "inferior", maxPalavras: 3, tamanho: 64 }, "auto", "#FFD02E", ["corte-zoom"], ["glitch", "grain"], ["Legendas embaixo, 3 palavras: leitura confortável no celular.", "Um zoom leve esconde as emendas sem chamar atenção."]),
  },
  {
    id: "ritmo-rapido",
    nome: "Ritmo rápido",
    resumo: "Cortes muito curtos, zoom e legendas grandes no meio. Energia de Reels e Shorts virais.",
    tags: ["viral", "energia", "cortes curtos"],
    ritmo: { cortesPorMinuto: 38, duracaoMediaPlano: 1.6, pausasPorMinuto: 1, primeiroCorte: 1.2 },
    descricao: { legendas: "no meio da tela, 2 palavras por vez, grandes, palavra atual em destaque", textoNaTela: "palavras-chave grandes, entram rápido", enquadramento: "pessoa de frente, punch-ins frequentes", transicoes: "corte seco com zoom" },
    visual: v({ posicao: "meio", maxPalavras: 2, tamanho: 80 }, "topo", "#FF5C8A", ["corte-zoom", "zoom-in", "motion-blur"], ["grain"], ["Legendas grandes no meio, 2 palavras, para segurar a atenção.", "Zoom e desfoque de movimento deixam o corte mais dinâmico."]),
  },
  {
    id: "calmo-didatico",
    nome: "Calmo e didático",
    resumo: "Ritmo tranquilo, legendas com mais palavras e quase nenhum efeito. Bom para explicar com clareza.",
    tags: ["didático", "explicação", "calmo"],
    ritmo: { cortesPorMinuto: 10, duracaoMediaPlano: 5.5, pausasPorMinuto: 5, primeiroCorte: 4 },
    descricao: { legendas: "embaixo, 4 palavras por vez, tamanho médio", textoNaTela: "um tópico por vez, estável", enquadramento: "pessoa de frente, enquadramento estável", transicoes: "corte seco, poucos zooms" },
    visual: v({ posicao: "inferior", maxPalavras: 4, tamanho: 56 }, "auto", "#7FD1FF", ["pullback"], ["glitch", "motion-blur", "corte-zoom"], ["Menos cortes e menos efeitos: o foco é a explicação.", "Legendas com 4 palavras acompanham a fala sem pressa."]),
  },
  {
    id: "tech-neon",
    nome: "Tech neon",
    resumo: "Visual de tecnologia: destaque ciano, brilho e textos que entram com animação.",
    tags: ["tecnologia", "IA", "moderno"],
    ritmo: { cortesPorMinuto: 26, duracaoMediaPlano: 2.3, pausasPorMinuto: 2, primeiroCorte: 2 },
    descricao: { legendas: "embaixo, 3 palavras por vez, destaque ciano", textoNaTela: "títulos com texto animado e brilho", enquadramento: "pessoa de frente, zooms rápidos nas virações", transicoes: "corte seco e wipe nas trocas de bloco" },
    visual: v({ posicao: "inferior", maxPalavras: 3, tamanho: 68 }, "auto", "#00E5FF", ["glow", "split-text", "wipe", "corte-zoom"], ["grain"], ["Ciano e brilho dão cara de tecnologia.", "Texto que se divide e wipe marcam a troca de assunto."]),
  },
  {
    id: "minimalista",
    nome: "Minimalista",
    resumo: "Sem efeitos: só a pessoa, cortes limpos e legendas discretas.",
    tags: ["limpo", "sem efeitos", "sóbrio"],
    ritmo: { cortesPorMinuto: 16, duracaoMediaPlano: 3.8, pausasPorMinuto: 4, primeiroCorte: 3 },
    descricao: { legendas: "embaixo, 5 palavras por vez, tamanho discreto", textoNaTela: "apenas o essencial, sem animação extra", enquadramento: "pessoa de frente, sem punch-ins", transicoes: "corte seco" },
    visual: v({ posicao: "inferior", maxPalavras: 5, tamanho: 52 }, "inferior", null, [], ["corte-zoom", "zoom-in", "zoom-out", "glitch", "grain", "glow", "wipe", "motion-blur", "split-text", "mask-reveal"], ["Nada de efeito: o conteúdo fala por si.", "Legendas menores e com mais palavras, discretas."]),
  },
  {
    id: "documentario",
    nome: "Documentário",
    resumo: "Clima de bastidor: grão de filme, cor quente e movimentos suaves de câmera.",
    tags: ["história", "bastidor", "cinematográfico"],
    ritmo: { cortesPorMinuto: 12, duracaoMediaPlano: 4.8, pausasPorMinuto: 5, primeiroCorte: 3.5 },
    descricao: { legendas: "embaixo, 4 palavras por vez, tamanho médio, tom quente", textoNaTela: "títulos sóbrios, entrada suave", enquadramento: "pessoa de frente, movimentos lentos de câmera", transicoes: "corte seco, pullback nas viradas" },
    visual: v({ posicao: "inferior", maxPalavras: 4, tamanho: 58 }, "auto", "#F5C26B", ["grain", "pullback", "parallax"], ["glitch", "motion-blur"], ["Grão e cor quente dão aspecto de documentário.", "Pullback e parallax suaves marcam as viradas da história."]),
  },
];

/** Medidas completas para o perfil do estilo pronto: formato vertical padrão e o ritmo-alvo. */
export function medidasDoPronto(e: EstiloPronto): Medidas {
  return {
    duracao: 45,
    analisado: 45,
    largura: 1080,
    altura: 1920,
    fps: 30,
    formato: "vertical",
    cortes: Math.round((e.ritmo.cortesPorMinuto * 45) / 60),
    cortesPorMinuto: e.ritmo.cortesPorMinuto,
    duracaoMediaPlano: e.ritmo.duracaoMediaPlano,
    primeiroCorte: e.ritmo.primeiroCorte,
    temAudio: true,
    proporcaoSilencio: null,
    pausasPorMinuto: e.ritmo.pausasPorMinuto,
    volumeLufs: -14,
    brilho: 0.5,
    saturacao: 0.5,
    coresDominantes: e.visual.acento ? [e.visual.acento] : [],
  };
}
