import type { Segmento } from "./legendas.js";

/** Gravação de tela enviada junto com a câmera: o nome tem "tela" ou "screen" separado por - _ . ou espaço (ex.: take1-tela.mp4). */
const MARCA = /(^|[-_. ])(tela|screen|screencast)(?=$|[-_. ])/i;
export const ehGravacaoDeTela = (nome: string) => MARCA.test(nome.replace(/\.[^.]+$/, ""));

const sem = (s: string) => s.replace(/\.[^.]+$/, "").replace(MARCA, "$1").replace(/[-_. ]+/g, " ").trim().toLowerCase();

/**
 * Casa cada gravação de tela com o seu take de câmera: o nome sem a marca "tela" tem de ser igual ao do take.
 * Com um só take e uma só gravação de tela, elas se casam mesmo com nomes diferentes.
 * Devolve nome do take → nome da gravação de tela.
 */
export function parearTelas(takes: string[], telas: string[]): Map<string, string> {
  const r = new Map<string, string>();
  const livres = new Set(telas);
  for (const t of takes) {
    const achada = telas.find((x) => livres.has(x) && sem(x) === sem(t));
    if (achada) { r.set(t, achada); livres.delete(achada); }
  }
  if (!r.size && takes.length === 1 && telas.length === 1) r.set(takes[0], telas[0]);
  return r;
}

const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Tamanho da gravação cortada: o da primeira, limitado a 1920 de largura, com medidas pares. */
export function tamanhoDaTela(largura: number, altura: number): { largura: number; altura: number } {
  const e = Math.min(1, 1920 / largura);
  return { largura: par(largura * e), altura: par(altura * e) };
}

/**
 * Filtro que corta a gravação de tela nos mesmos trechos do vídeo da câmera, quadro a quadro igual. Trecho de um take
 * sem gravação de tela vira preto da mesma duração. `entradas` = arquivos de tela na ordem do -i; `deslocamentos` em segundos
 * (positivo: a tela começou depois da câmera).
 */
export function montarFiltroDeTela(segmentos: Segmento[], telaDoTake: Map<string, string>, entradas: string[], tam: { largura: number; altura: number }, deslocamentos: Record<string, number> = {}, fps = 30): string {
  const partes: string[] = [];
  segmentos.forEach((s, i) => {
    const quadros = s.quadros ?? Math.max(1, Math.round((s.origemFim - s.origemInicio) * fps));
    const dur = quadros / fps;
    const arquivo = telaDoTake.get(s.arquivo);
    if (!arquivo) {
      partes.push(`color=c=black:s=${tam.largura}x${tam.altura}:r=${fps}:d=${(dur + 0.2).toFixed(3)},trim=end_frame=${quadros},setpts=PTS-STARTPTS,setsar=1[v${i}]`);
      return;
    }
    const k = entradas.indexOf(arquivo);
    if (k < 0) throw new Error(`Gravação de tela sem entrada: ${arquivo}`);
    const inicio = Math.max(0, s.origemInicio - (deslocamentos[s.arquivo] ?? 0)).toFixed(3);
    partes.push(
      `[${k}:v]trim=start=${inicio}:duration=${(dur + 0.2).toFixed(3)},setpts=PTS-STARTPTS,scale=${tam.largura}:${tam.altura}:force_original_aspect_ratio=decrease,pad=${tam.largura}:${tam.altura}:(ow-iw)/2:(oh-ih)/2:black,fps=${fps},trim=end_frame=${quadros},setpts=PTS-STARTPTS,setsar=1[v${i}]`,
    );
  });
  partes.push(`${segmentos.map((_, i) => `[v${i}]`).join("")}concat=n=${segmentos.length}:v=1:a=0[v]`);
  return partes.join(";");
}

export interface JanelaDeTela { bloco: string; inicio: number; duracao: number }

/**
 * Trechos do vídeo final em que há gravação de tela, por bloco: segmentos seguidos do mesmo bloco cujo take tem tela.
 * (Trechos de menos de 1 s não valem a troca de layout.)
 */
export function janelasDeTela(segmentos: Segmento[], telaDoTake: Map<string, string>, fps = 30): JanelaDeTela[] {
  const r: JanelaDeTela[] = [];
  let atual: JanelaDeTela | null = null;
  for (const s of segmentos) {
    const dur = (s.quadros ?? Math.round((s.origemFim - s.origemInicio) * fps)) / fps;
    if (!telaDoTake.has(s.arquivo)) { atual = null; continue; }
    if (atual && atual.bloco === s.bloco && Math.abs(atual.inicio + atual.duracao - s.destinoInicio) < 0.05) atual.duracao += dur;
    else { atual = { bloco: s.bloco, inicio: s.destinoInicio, duracao: dur }; r.push(atual); }
  }
  return r.filter((j) => j.duracao >= 1).map((j) => ({ ...j, inicio: Math.round(j.inicio * 100) / 100, duracao: Math.floor(j.duracao * 100) / 100 }));
}
