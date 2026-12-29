import type { BlocoPlano, Episodio } from "./schemas.js";
import { invalidarAPartirDe } from "./pipeline.js";

/** Menor trecho que vale manter: abaixo disso é só um estalo. */
export const CORTE_MINIMO = 0.1;

const ms = (n: number) => Math.round(n * 1000) / 1000;

function achar(plano: BlocoPlano[], bloco: string, indice: number) {
  const i = plano.findIndex((b) => b.nome === bloco);
  if (i < 0 || plano[i].pulado) throw new Error(`Bloco "${bloco}" não está no plano ou foi pulado.`);
  const corte = plano[i].cortes[indice];
  if (!corte) throw new Error(`O bloco "${bloco}" não tem o trecho ${indice + 1}.`);
  return { i, corte };
}

function comCortes(plano: BlocoPlano[], i: number, cortes: BlocoPlano["cortes"]): BlocoPlano[] {
  const duracao = ms(cortes.reduce((s, c) => s + (c.fim - c.inicio), 0));
  return plano.map((b, k) => (k === i ? { ...b, cortes, duracao } : b));
}

/** Muda início e/ou fim de um trecho (segundos do bruto). `duracaoArquivo` limita o fim, quando conhecida. */
export function ajustarCorte(plano: BlocoPlano[], bloco: string, indice: number, novo: { inicio?: number; fim?: number }, duracaoArquivo?: number): BlocoPlano[] {
  const { i, corte } = achar(plano, bloco, indice);
  const inicio = ms(novo.inicio ?? corte.inicio);
  const fim = ms(novo.fim ?? corte.fim);
  if (![inicio, fim].every(Number.isFinite)) throw new Error("Início e fim precisam ser números.");
  if (inicio < 0) throw new Error("O início não pode ser negativo.");
  if (duracaoArquivo !== undefined && fim > duracaoArquivo + 1e-6) throw new Error(`O fim passa do fim do vídeo (${duracaoArquivo.toFixed(2)}s).`);
  if (fim - inicio < CORTE_MINIMO) throw new Error(`O trecho precisa ter pelo menos ${CORTE_MINIMO}s.`);
  const cortes = plano[i].cortes.map((c, k) => (k === indice ? { ...c, inicio, fim } : c));
  return comCortes(plano, i, cortes);
}

/** Tira um trecho. Não deixa o bloco vazio: para pular o bloco inteiro, use o plano. */
export function removerCorte(plano: BlocoPlano[], bloco: string, indice: number): BlocoPlano[] {
  const { i } = achar(plano, bloco, indice);
  if (plano[i].cortes.length === 1) throw new Error(`"${bloco}" ficaria sem nenhum trecho. Para tirar o bloco, refaça o plano.`);
  return comCortes(plano, i, plano[i].cortes.filter((_, k) => k !== indice));
}

/** Divide um trecho em dois no instante `t` (segundos do bruto), para depois ajustar ou remover um dos lados. */
export function dividirCorte(plano: BlocoPlano[], bloco: string, indice: number, t: number): BlocoPlano[] {
  const { i, corte } = achar(plano, bloco, indice);
  const ponto = ms(t);
  if (ponto - corte.inicio < CORTE_MINIMO || corte.fim - ponto < CORTE_MINIMO) {
    throw new Error(`Divida com pelo menos ${CORTE_MINIMO}s de cada lado (trecho ${corte.inicio.toFixed(2)}–${corte.fim.toFixed(2)}s).`);
  }
  const cortes = plano[i].cortes.flatMap((c, k) => (k === indice ? [{ ...c, fim: ponto }, { ...c, inicio: ponto }] : [c]));
  return comCortes(plano, i, cortes);
}

/**
 * Grava um plano editado à mão: a aprovação perde a validade (o plano mudou) e o que depende dele
 * (legendas, projeto, prévia, render) precisa ser refeito. A capa é mantida; refaça se mudou o gancho.
 */
export function aplicarPlanoEditado(ep: Episodio, plano: BlocoPlano[]): Episodio {
  const capa = ep.etapas.capa;
  const novo = invalidarAPartirDe({ ...ep, plano }, "legendas");
  novo.etapas.capa = capa;
  return novo;
}

/**
 * Tira um intervalo [de, ate] (segundos do bruto) de dentro de um trecho: nas pontas é um ajuste;
 * no meio, o trecho vira dois (antes e depois do intervalo).
 */
export function cortarIntervalo(plano: BlocoPlano[], bloco: string, indice: number, de: number, ate: number, duracaoArquivo?: number): BlocoPlano[] {
  const { corte } = achar(plano, bloco, indice);
  const a = ms(de);
  const b = ms(ate);
  if (!(b - a >= 0.05)) throw new Error("O trecho a tirar precisa ter ao menos 0,05s.");
  if (a < corte.inicio - 1e-6 || b > corte.fim + 1e-6) throw new Error(`O intervalo ${a}–${b}s está fora do trecho (${corte.inicio}–${corte.fim}s).`);
  const folga = CORTE_MINIMO;
  const sobraAntes = a - corte.inicio;
  const sobraDepois = corte.fim - b;
  if (sobraAntes < folga && sobraDepois < folga) return removerCorte(plano, bloco, indice);
  if (sobraAntes < folga) return ajustarCorte(plano, bloco, indice, { inicio: b }, duracaoArquivo);
  if (sobraDepois < folga) return ajustarCorte(plano, bloco, indice, { fim: a }, duracaoArquivo);
  return ajustarCorte(dividirCorte(plano, bloco, indice, a), bloco, indice + 1, { inicio: b }, duracaoArquivo);
}
