import { z } from "zod";

/** Blocos em que o seu rosto precisa aparecer (CLAUDE.md: gancho e CTA). */
export const BLOCOS_COM_ROSTO = /gancho|cta/i;
export const BROLL_MAX = 3; // segundos por vez
export const BROLL_MIN = 1;

/** Escolha do Claude: um arquivo da sua pasta broll/ para um trecho de um bloco com "Visual". */
export const ColocacaoSchema = z.object({
  bloco: z.string(),
  /** Caminho relativo a workspace/broll. */
  arquivo: z.string(),
  /** Segundos depois do começo do bloco. */
  inicioNoBloco: z.number(),
  duracao: z.number(),
  motivo: z.string(),
});
export type Colocacao = z.infer<typeof ColocacaoSchema>;
export const PropostaBrollSchema = z.object({
  colocacoes: z.array(ColocacaoSchema),
  /** Uma ou duas frases: por que nada foi escolhido, ou o que ficou de fora. */
  observacao: z.string().default(""),
});

export interface BlocoNaTimeline { nome: string; inicio: number; fim: number }
export interface Janela { inicio: number; fim: number }

export interface ColocacaoFinal extends Colocacao { /** segundos na linha do tempo final */ inicio: number }

/**
 * Confere as escolhas do Claude: o arquivo e o bloco existem; nunca no gancho nem no CTA; de 1 a 3 s, dentro do bloco
 * (com folga nas pontas); sem sobrepor outro B-roll nem um texto da tela (empurra para depois do texto se couber).
 * O que não passa é descartado com o motivo.
 */
export function sanearColocacoes(
  colocacoes: Colocacao[],
  p: { blocos: BlocoNaTimeline[]; arquivos: string[]; ocupados: Janela[] },
): { validas: ColocacaoFinal[]; descartadas: string[] } {
  const descartadas: string[] = [];
  const validas: ColocacaoFinal[] = [];
  const usados: Janela[] = [];
  for (const c of colocacoes) {
    const b = p.blocos.find((x) => x.nome === c.bloco);
    if (!b) { descartadas.push(`“${c.bloco}”: bloco não existe.`); continue; }
    if (BLOCOS_COM_ROSTO.test(b.nome)) { descartadas.push(`${b.nome}: seu rosto aparece aqui, sem B-roll.`); continue; }
    if (!p.arquivos.includes(c.arquivo)) { descartadas.push(`${b.nome}: o arquivo “${c.arquivo}” não está em broll/.`); continue; }
    const duracao = Math.min(BROLL_MAX, Math.max(BROLL_MIN, Number.isFinite(c.duracao) ? c.duracao : BROLL_MAX));
    let inicio = b.inicio + Math.max(0.4, Number.isFinite(c.inicioNoBloco) ? c.inicioNoBloco : 0.4);
    const limite = b.fim - 0.3;
    // desvia de textos da tela e de outro B-roll: empurra para o fim do que atrapalha
    for (let volta = 0; volta < 6; volta++) {
      const choque = [...p.ocupados, ...usados].find((j) => inicio < j.fim + 0.2 && inicio + duracao > j.inicio - 0.2);
      if (!choque) break;
      inicio = choque.fim + 0.25;
    }
    const choqueFinal = [...p.ocupados, ...usados].some((j) => inicio < j.fim + 0.2 && inicio + duracao > j.inicio - 0.2);
    if (choqueFinal || inicio + duracao > limite) { descartadas.push(`${b.nome}: não coube sem cobrir outro texto ou passar do bloco.`); continue; }
    const r = Math.round(inicio * 100) / 100;
    usados.push({ inicio: r, fim: r + duracao });
    validas.push({ ...c, inicio: r, duracao });
  }
  validas.sort((a, b) => a.inicio - b.inicio);
  return { validas, descartadas };
}

/** Região de uma imagem, como fração dela (0 a 1). */
export const RegiaoSchema = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number(), o_que: z.string() });
export type Regiao = z.infer<typeof RegiaoSchema>;
export const InspecaoSchema = z.object({ regioes: z.array(RegiaoSchema), resumo: z.string() });

const lim = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/**
 * Regiões sensíveis válidas: dentro da imagem, com uma folga de 1,5% para não deixar o contorno do texto, sem as minúsculas
 * (ruído) e sem as que cobrem mais de 70% da imagem (provável engano). No máximo 16.
 */
export function sanearRegioes(rs: Regiao[]): Regiao[] {
  return rs
    .filter((r) => [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w >= 0.01 && r.h >= 0.004)
    .map((r) => {
      const x = lim(r.x - 0.015, 0, 1), y = lim(r.y - 0.015, 0, 1);
      return { ...r, x, y, w: lim(r.x + r.w + 0.015, 0, 1) - x, h: lim(r.y + r.h + 0.015, 0, 1) - y };
    })
    .filter((r) => r.w * r.h <= 0.7)
    .slice(0, 16);
}

/** Filtro do ffmpeg que desfoca as regiões de uma imagem `largura`×`altura` (entrada 0, saída [out]). */
export function filtroDeDesfoque(rs: Regiao[], largura: number, altura: number): string {
  if (!rs.length) return "[0:v]null[out]";
  const par = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  const partes: string[] = [`[0:v]split=${rs.length + 1}[base]${rs.map((_, i) => `[c${i}]`).join("")}`];
  let atual = "base";
  rs.forEach((r, i) => {
    const w = Math.min(par(r.w * largura), largura), h = Math.min(par(r.h * altura), altura);
    const x = Math.min(Math.round(r.x * largura), largura - w), y = Math.min(Math.round(r.y * altura), altura - h);
    const raio = Math.max(2, Math.floor(Math.min(w, h) / 4)); // o ffmpeg limita o raio a 1/4 do menor lado
    partes.push(`[c${i}]crop=${w}:${h}:${x}:${y},boxblur=${raio}:3[b${i}]`);
    partes.push(`[${atual}][b${i}]overlay=${x}:${y}${i === rs.length - 1 ? "[out]" : `[o${i}]`}`);
    atual = `o${i}`;
  });
  return partes.join(";");
}

/**
 * Caixa do B-roll na tela, mantendo a proporção. Retrato: cabe em 840×800, centrada na zona segura.
 * Paisagem: cabe em 1500×820, centrada no quadro.
 */
export function caixaDoBroll(largura: number, altura: number, quadro: { largura: number; altura: number } = { largura: 1080, altura: 1920 }): { x: number; y: number; w: number; h: number } {
  const razao = altura / largura;
  const deitado = quadro.largura > quadro.altura;
  const maxW = deitado ? 1500 : 840, maxH = deitado ? 820 : 800;
  let w = maxW, h = Math.round(w * razao);
  if (h > maxH) { h = maxH; w = Math.round(h / razao); }
  return { x: Math.round((quadro.largura - w) / 2), y: Math.round((deitado ? quadro.altura / 2 : 768) - h / 2), w, h };
}
