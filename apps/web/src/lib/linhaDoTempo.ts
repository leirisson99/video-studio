import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { basename, } from "node:path";
import { FPS, estiloDoEpisodio, montarCartoes, montarTimeline, TranscricaoSchema, type Episodio, type Legenda, type Transcricao } from "@videos-studio/core";
import { paths, RAIZ } from "./workspace";

export interface PalavraCorte { t: string; i: number; f: number }
/** Um trecho do bruto que entra na edição, com a posição na linha do tempo e o que é dito nele. */
export interface ClipeCorte {
  bloco: string;
  /** posição do trecho dentro do bloco */
  indice: number;
  arquivo: string;
  /** segundos no bruto (valores do plano) */
  origemInicio: number;
  origemFim: number;
  /** segundos na linha do tempo editada */
  inicio: number;
  fim: number;
  palavras: PalavraCorte[];
  /** duração do bruto (limite do fim), quando conhecida */
  duracaoArquivo?: number;
}
export interface ClipeBloco { nome: string; inicio: number; fim: number; cortes: ClipeCorte[]; indice: number }
export interface ClipeTela { texto: string; inicio: number; fim: number; tipo: "titulo" | "lista" }
export interface ClipeLegenda { texto: string; inicio: number; fim: number }
export interface DadosTimeline {
  duracao: number;
  blocos: ClipeBloco[];
  telas: ClipeTela[];
  legendas: ClipeLegenda[];
  pulados: { nome: string; motivo?: string }[];
}

/** Converte o plano aprovado/proposto em faixas de linha do tempo, nos tempos do vídeo editado. */
export function montarDadosTimeline(ep: Episodio): DadosTimeline {
  const vazio: DadosTimeline = { duracao: 0, blocos: [], telas: [], legendas: [], pulados: [] };
  if (ep.etapas.plano !== "concluida") return vazio;
  const { segmentos, duracao } = montarTimeline(ep.plano);
  const transcricoes = lerTranscricoes(ep.slug);
  const blocos: ClipeBloco[] = [];
  for (const b of ep.plano.filter((x) => !x.pulado)) {
    const segs = segmentos.filter((s) => s.bloco === b.nome);
    if (!segs.length) continue;
    const fim = (s: (typeof segs)[number]) => s.destinoInicio + s.quadros / FPS;
    blocos.push({
      nome: b.nome,
      inicio: segs[0].destinoInicio,
      fim: fim(segs[segs.length - 1]),
      indice: blocos.length,
      cortes: segs.map((sg, k) => {
        const c = b.cortes[k]; // os segmentos saem dos cortes, na mesma ordem
        const t = transcricoes.find((x) => basename(x.arquivo) === basename(c.arquivo ?? ""));
        const palavras = (t?.palavras ?? [])
          .filter((w) => w.fim > c.inicio - 0.8 && w.inicio < c.fim + 0.8)
          .map((w) => ({ t: w.palavra.trim(), i: w.inicio, f: w.fim }));
        return { bloco: b.nome, indice: k, arquivo: basename(c.arquivo ?? ""), origemInicio: c.inicio, origemFim: c.fim, inicio: sg.destinoInicio, fim: fim(sg), palavras, duracaoArquivo: t?.duracao };
      }),
    });
  }
  const telas = montarCartoes(ep.plano, segmentos, duracao, estiloDoEpisodio(ep.slug, RAIZ)).flatMap((c) =>
    c.tipo === "titulo"
      ? [{ texto: c.textos[0], inicio: c.inicio, fim: c.fim, tipo: c.tipo } as ClipeTela]
      : c.textos.map((texto, i) => ({ texto, inicio: c.entradas[i], fim: c.entradas[i + 1] ?? c.fim, tipo: c.tipo }) as ClipeTela),
  );
  const arq = join(paths().episodio(ep.slug), "legendas.json");
  const legendas: ClipeLegenda[] = existsSync(arq)
    ? (JSON.parse(readFileSync(arq, "utf8")) as Legenda[]).map((l) => ({ texto: l.palavras.map((p) => p.texto).join(" "), inicio: l.inicio, fim: l.fim }))
    : [];
  return { duracao, blocos, telas, legendas, pulados: ep.plano.filter((b) => b.pulado).map((b) => ({ nome: b.nome, motivo: b.motivoPulo })) };
}

export function lerTranscricoes(slug: string): Transcricao[] {
  const arq = join(paths().episodio(slug), "transcricao.json");
  return existsSync(arq) ? TranscricaoSchema.array().parse(JSON.parse(readFileSync(arq, "utf8"))) : [];
}
