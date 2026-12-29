import { z } from "zod";

/** Formato do vídeo final. Retrato é o que o sistema sempre fez; paisagem é o vídeo "deitado" (16:9). */
export const FORMATOS_DE_SAIDA = {
  retrato: { id: "retrato", rotulo: "Retrato 9:16", largura: 1080, altura: 1920 },
  paisagem: { id: "paisagem", rotulo: "Paisagem 16:9", largura: 1920, altura: 1080 },
} as const;
export type FormatoDeSaida = keyof typeof FORMATOS_DE_SAIDA;
export const IDS_FORMATO = ["retrato", "paisagem"] as const;

/** Como a câmera e o conteúdo (tela, print, demonstração) dividem o quadro num trecho do vídeo. */
export const LAYOUTS_DE_VIDEO = ["camera", "dividido", "camera-pequena"] as const;
export type LayoutDeVideo = (typeof LAYOUTS_DE_VIDEO)[number];
export const ROTULO_LAYOUT: Record<LayoutDeVideo, string> = {
  camera: "Só a câmera",
  dividido: "Câmera de um lado, conteúdo do outro",
  "camera-pequena": "Conteúdo em tela cheia com a câmera pequena",
};

/** Tamanho do quadro de um vídeo, em px. */
export interface Quadro { largura: number; altura: number }
export const QUADRO_RETRATO: Quadro = { largura: 1080, altura: 1920 };
export const quadroDe = (f: FormatoDeSaida): Quadro => ({ largura: FORMATOS_DE_SAIDA[f].largura, altura: FORMATOS_DE_SAIDA[f].altura });
export const resolucaoDe = (q: Quadro) => (q.largura >= q.altura ? "landscape" : "portrait");

export type Orientacao = "retrato" | "paisagem" | "quadrado";
export const orientacaoDe = (largura: number, altura: number): Orientacao => {
  const r = largura / altura;
  return r > 1.15 ? "paisagem" : r < 0.87 ? "retrato" : "quadrado";
};

/** Área onde texto e rosto ficam livres da interface do app (px). Retrato: 288–1248 de altura; paisagem: margem de 5%. */
export function zonaSegura(f: FormatoDeSaida): { x: number; y: number; w: number; h: number } {
  const { largura, altura } = FORMATOS_DE_SAIDA[f];
  if (f === "retrato") return { x: 120, y: 288, w: 768, h: 960 };
  const mx = Math.round(largura * 0.05), my = Math.round(altura * 0.07);
  return { x: mx, y: my, w: largura - 2 * mx, h: altura - 2 * my };
}

/** O que o Claude decide: formato, e o layout de cada bloco (só importa em paisagem). */
export const SugestaoFormatoSchema = z.object({
  formato: z.enum(IDS_FORMATO),
  /** Um por bloco do roteiro; o nome tem de ser o do bloco. */
  blocos: z.array(z.object({ bloco: z.string(), layout: z.enum(LAYOUTS_DE_VIDEO), motivo: z.string() })),
  motivo: z.string(),
});
export type SugestaoFormato = z.infer<typeof SugestaoFormatoSchema>;

/** Dados que sustentam a sugestão. */
export interface PistasDoVideo {
  /** Orientação do bruto gravado. */
  bruto: Orientacao;
  /** Há gravação de tela ou clipes em paisagem em broll/ (conteúdo que pede o lado a lado). */
  temConteudoEmPaisagem: boolean;
  temConteudo: boolean;
  blocos: { nome: string; visual: string; falas: string }[];
}

const CONCEITO = /tela|terminal|c[oó]digo|demonstr|mostr|exemplo|passo|print|painel|dashboard|navegador|site|app|interface|planilha|diagrama|gr[aá]fico/i;

/**
 * Sugestão de partida sem custo, a partir das pistas. O Claude refina (ver `sugerirFormato`); isto é também o plano B
 * quando ele não está disponível. Regras: sem conteúdo para mostrar, o retrato com a câmera é o padrão; com conteúdo e
 * blocos que pedem demonstração, paisagem com a câmera de um lado e o conteúdo do outro nesses blocos.
 */
export function sugestaoInicial(p: PistasDoVideo): SugestaoFormato {
  const pedeConteudo = (b: PistasDoVideo["blocos"][number]) => p.temConteudo && CONCEITO.test(`${b.visual} ${b.falas}`);
  const blocos = p.blocos.map((b) => ({ bloco: b.nome, layout: (/gancho|cta/i.test(b.nome) ? "camera" : pedeConteudo(b) ? "dividido" : "camera") as LayoutDeVideo, motivo: "" }));
  const demonstra = blocos.some((b) => b.layout === "dividido");
  if (demonstra) {
    return { formato: "paisagem", blocos: blocos.map((b) => ({ ...b, motivo: b.layout === "dividido" ? "O bloco mostra algo (tela, código, exemplo): câmera de um lado e o conteúdo do outro." : "Você fala direto com a câmera." })), motivo: "Há conteúdo para mostrar em blocos do roteiro; o lado a lado só cabe bem na paisagem." };
  }
  return { formato: "retrato", blocos: blocos.map((b) => ({ ...b, motivo: "Você fala direto com a câmera." })), motivo: p.temConteudo ? "O conteúdo disponível não combina com os blocos do roteiro; fica o retrato, que é o melhor para Reels e Shorts." : "Sem conteúdo para mostrar ao lado da câmera, o retrato é o melhor para Reels e Shorts." };
}

/** Garante que a sugestão do Claude cobre cada bloco uma vez, só com nomes válidos, e que "câmera pequena/dividido" só vale em paisagem. */
export function sanearSugestao(s: SugestaoFormato, nomesDosBlocos: string[]): SugestaoFormato {
  const por = new Map(s.blocos.filter((b) => nomesDosBlocos.includes(b.bloco)).map((b) => [b.bloco, b]));
  const blocos = nomesDosBlocos.map((nome) => {
    const b = por.get(nome);
    const layout: LayoutDeVideo = s.formato === "retrato" ? "camera" : /gancho|cta/i.test(nome) ? "camera" : b?.layout ?? "camera";
    return { bloco: nome, layout, motivo: b?.motivo ?? "" };
  });
  return { formato: s.formato, blocos, motivo: s.motivo.slice(0, 400) };
}

/** Gancho e CTA ficam sempre só com a câmera (o rosto aparece neles); retrato também não tem lado a lado. */
export const BLOCOS_SO_CAMERA = /gancho|cta/i;
export function layoutPermitido(bloco: string, layout: LayoutDeVideo, formato: FormatoDeSaida): string | null {
  if (layout === "camera") return null;
  if (formato === "retrato") return "O lado a lado só existe na paisagem. Escolha o formato paisagem primeiro.";
  if (BLOCOS_SO_CAMERA.test(bloco)) return `${bloco}: o rosto aparece neste bloco, então ele fica só com a câmera.`;
  return null;
}
