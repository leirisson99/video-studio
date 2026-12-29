import type { Energia, Palavra } from "./transcricao.js";

const SUSTENTADA = 3;

/** Detector de fala sobre o envelope de energia: limiar relativo ao nível da própria fala. */
export function detectorDeFala(energia: Energia, margemDb = 15) {
  const { passo, db } = energia;
  const ordenado = [...db].sort((a, b) => a - b);
  const limiar = ordenado.length ? ordenado[Math.floor(ordenado.length * 0.9)] - margemDb : -90;
  const acima = (i: number) => (db[i] ?? -90) >= limiar;
  return {
    passo,
    limiar,
    /** Há fala sustentada (3 janelas seguidas) começando em i. Um estalo isolado não conta. */
    desde: (i: number) => Array.from({ length: SUSTENTADA }, (_, k) => acima(i + k)).every(Boolean),
    /** Há fala sustentada terminando em j. */
    ate: (j: number) => Array.from({ length: SUSTENTADA }, (_, k) => acima(j - k)).every(Boolean),
  };
}

/**
 * O Whisper estica palavras sobre silêncio (a última antes de uma pausa, a primeira depois de
 * uma). Isso esconde pausas dentro da palavra e impede o corte. Aperta início e fim de cada
 * palavra longa até onde há fala de verdade. Palavras sem energia clara ficam como estão.
 */
export function refinarPalavras(palavras: Palavra[], energia: Energia, { longa = 0.35, folga = 0.04, minimo = 0.05, tolerancia = 0.15 } = {}): Palavra[] {
  if (energia.db.length < 10) return palavras;
  const f = detectorDeFala(energia);
  const arred = (x: number) => Math.round(x * 1000) / 1000;

  return palavras.map((p) => {
    if (p.fim - p.inicio <= longa) return p;
    const iIni = Math.floor(p.inicio / f.passo);
    const iFim = Math.min(energia.db.length - 1, Math.floor(p.fim / f.passo));

    let inicio = p.inicio;
    for (let i = iIni; i <= iFim; i++) {
      if (f.desde(i)) {
        if (i * f.passo - p.inicio > tolerancia) inicio = i * f.passo - folga;
        break;
      }
    }
    let fim = p.fim;
    for (let j = iFim; j >= iIni; j--) {
      if (f.ate(j)) {
        if (p.fim - (j + 1) * f.passo > tolerancia) fim = (j + 1) * f.passo + folga;
        break;
      }
    }
    return fim - inicio >= minimo ? { ...p, inicio: arred(Math.max(p.inicio, inicio)), fim: arred(Math.min(p.fim, fim)) } : p;
  });
}
