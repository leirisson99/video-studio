import { basename } from "node:path";
import { montarTimeline, type Segmento } from "./legendas.js";
import type { Roteiro } from "./roteiro.js";
import type { Episodio } from "./schemas.js";
import type { Transcricao } from "./transcricao.js";

/* ───────────── diagnóstico da transcrição usada ───────────── */

export interface PalavraSuspeita {
  texto: string;
  /** Instante no vídeo final. */
  tempo: number;
  arquivo: string;
  duracao: number;
  prob?: number;
}

export interface Diagnostico {
  /** Palavras muito longas: o Whisper pode ter esticado a palavra ou deixado fala sem transcrever. */
  longas: PalavraSuspeita[];
  /** Palavras que o Whisper marcou com pouca confiança: viram legenda, então vale conferir. */
  incertas: PalavraSuspeita[];
}

/** Olha só as palavras que ficaram no vídeo final (dentro dos cortes). */
export function diagnosticar(segmentos: Segmento[], transcricoes: Transcricao[], { longa = 1.0, probMin = 0.3, max = 8 } = {}): Diagnostico {
  const porArquivo = new Map(transcricoes.map((t) => [basename(t.arquivo), t]));
  const longas: PalavraSuspeita[] = [];
  const incertas: PalavraSuspeita[] = [];
  for (const s of segmentos) {
    const t = porArquivo.get(s.arquivo);
    if (!t) continue;
    for (const p of t.palavras) {
      const sobra = Math.min(p.fim, s.origemFim) - Math.max(p.inicio, s.origemInicio);
      if (sobra < Math.min(0.15, (p.fim - p.inicio) * 0.4)) continue;
      const tempo = s.destinoInicio + Math.max(p.inicio, s.origemInicio) - s.origemInicio;
      const base = { texto: p.palavra, tempo, arquivo: s.arquivo, duracao: p.fim - p.inicio, prob: p.prob };
      if (p.fim - p.inicio > longa) longas.push(base);
      const letras = p.palavra.replace(/[^\p{L}]/gu, "");
      if (p.prob !== undefined && p.prob < probMin && letras.length >= 2) incertas.push(base);
    }
  }
  incertas.sort((a, b) => (a.prob ?? 1) - (b.prob ?? 1));
  longas.sort((a, b) => b.duracao - a.duracao);
  return { longas: longas.slice(0, max), incertas: incertas.slice(0, max) };
}

/* ───────────── relatório ───────────── */

export interface Entregavel {
  nome: string;
  caminho: string;
  existe: boolean;
}

export interface EntradaRelatorio {
  ep: Episodio;
  roteiro: Roteiro;
  transcricoes: Transcricao[];
  entregaveis: Entregavel[];
  sons?: { nome: string; tempo: number; volumeDb: number; origem: string }[];
  /** B-roll da pasta broll/ que entrou no vídeo. */
  broll?: { arquivo: string; bloco: string; inicio: number; duracao: number; desfocadas: number | null }[];
  agora?: Date;
}

const fmt = (s: number) => {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${String(m).padStart(2, "0")}:${r.toFixed(1).padStart(4, "0")}`;
};
const seg = (n: number) => `${(Math.round(n * 10) / 10).toString().replace(".", ",")}s`;

/** B-roll sugerido no roteiro: ignora instruções de enquadramento ("você olhando pra câmera"). */
export function visuaisDeBroll(roteiro: Roteiro): { bloco: string; visual: string }[] {
  return roteiro.blocos
    .filter((b) => !b.incompleto && b.visual && !/c[aâ]mera|\bvoc[eê]\b|corte seco/i.test(b.visual))
    .map((b) => ({ bloco: b.nome, visual: b.visual! }));
}

export function sugestoesParaProximaGravacao(ep: Episodio, d: Diagnostico, brutoSeg: number, finalSeg: number): string[] {
  const s: string[] = [];
  const pulados = ep.plano.filter((b) => b.pulado && !/colchetes/.test(b.motivoPulo ?? ""));
  if (pulados.length) s.push(`Gravar o(s) bloco(s) que faltaram: ${pulados.map((b) => b.nome).join(", ")}.`);

  const emPartes = ep.plano.filter((b) => !b.pulado && (b.take ?? "").includes(" + "));
  for (const b of emPartes) s.push(`O bloco "${b.nome}" foi montado com ${(b.take ?? "").split(" + ").length} takes diferentes: gravar de uma vez, num take só, evita emendas.`);

  const lufs = ep.execucao.projeto?.loudnessAntes;
  if (lufs !== undefined && lufs < -30) {
    s.push(`Áudio original muito baixo (${lufs.toFixed(1)} LUFS, ${Math.abs(Math.round(-14 - lufs))} dB abaixo do alvo): chegar mais perto do microfone ou subir o ganho. O tratamento levanta a voz, mas levanta o ruído junto.`);
  }
  if (d.longas.length) s.push(`Há palavras arrastadas ou fala sem transcrição (ex.: "${d.longas[0].texto}" em ${fmt(d.longas[0].tempo)}): conferir ouvindo e, se for hesitação, regravar a frase.`);
  if (d.incertas.length >= 3) s.push("Várias palavras com baixa confiança no reconhecimento: falar um pouco mais devagar e articular siglas e termos técnicos. Termos recorrentes podem entrar em `perfil.vocabulario`.");
  const descartes = ep.plano.reduce((n, b) => n + b.descartes.length, 0);
  if (descartes >= 3) s.push(`${descartes} trechos foram descartados por tropeço ou repetição: ensaiar o roteiro uma vez antes de gravar reduz o retrabalho.`);
  if (brutoSeg > 0 && finalSeg / brutoSeg < 0.5) s.push(`Só ${Math.round((finalSeg / brutoSeg) * 100)}% do bruto usado entrou no vídeo (o resto: pausas, hesitações e repetições). Gravar já no ritmo final economiza edição.`);
  return s.slice(0, 6);
}

export function gerarRelatorio({ ep, roteiro, transcricoes, entregaveis, sons = [], broll = [], agora = new Date() }: EntradaRelatorio): string {
  const { segmentos, duracao } = montarTimeline(ep.plano);
  const alvoFim = Math.max(0, ...roteiro.blocos.map((b) => b.fim));
  const d = diagnosticar(segmentos, transcricoes);
  const usados = new Set(segmentos.map((x) => x.arquivo));
  const brutoSeg = transcricoes.filter((t) => usados.has(basename(t.arquivo))).reduce((n, t) => n + t.duracao, 0);
  const x = ep.execucao;
  const L: string[] = [];

  L.push(`# Relatório — ${roteiro.titulo ?? ep.slug}`, ``);
  L.push(`- Episódio: \`${ep.slug}\``);
  L.push(`- Gerado em: ${agora.toISOString().slice(0, 16).replace("T", " ")}`);
  L.push(`- Plano aprovado: ${ep.aprovadoEm ? `sim, em ${ep.aprovadoEm.slice(0, 16).replace("T", " ")}` : "**ainda não**"}`);
  L.push(`- Render final: ${ep.etapas.render === "concluida" ? "feito" : "**pendente**"}`, ``);

  L.push(`## Takes escolhidos por bloco`, ``);
  L.push(`| Bloco | Alvo | Final | Take(s) | Por quê |`, `| --- | --- | --- | --- | --- |`);
  for (const b of ep.plano) {
    if (b.pulado) {
      L.push(`| ${b.nome} | ${b.alvo ? `${b.alvo.inicio}–${b.alvo.fim}s` : ""} | — | — | **pulado**: ${b.motivoPulo} |`);
      continue;
    }
    const alvo = b.alvo ? `${b.alvo.inicio}–${b.alvo.fim}s (${b.alvo.fim - b.alvo.inicio}s)` : "";
    L.push(`| ${b.nome} | ${alvo} | ${seg(b.duracao)} | ${(b.take ?? "").replaceAll(" + ", "<br>+ ")} | ${(b.motivoTake ?? "").replaceAll("|", "/").replaceAll("\n", " ")} |`);
  }
  L.push(``);
  const naoUsados = transcricoes.map((t) => basename(t.arquivo)).filter((n) => !usados.has(n));
  if (naoUsados.length) L.push(`Takes gravados e **não usados**: ${naoUsados.map((n) => `\`${n}\``).join(", ")}.`, ``);

  L.push(`## Duração final`, ``);
  const dentro = !alvoFim || Math.abs(duracao - alvoFim) <= 10;
  L.push(`- **${seg(duracao)}** (roteiro: ${alvoFim}s ±10s) — ${dentro ? "dentro do alvo" : "**fora do alvo**"}.`);
  if (brutoSeg > 0) L.push(`- Do bruto usado (${seg(brutoSeg)}) ficaram ${Math.round((duracao / brutoSeg) * 100)}%: o resto foram pausas, "éé"/"hum" e repetições.`);
  L.push(``);

  L.push(`## Blocos pulados ou com problema`, ``);
  const problemas: string[] = [];
  for (const b of ep.plano.filter((b) => b.pulado)) problemas.push(`**${b.nome}** foi pulado: ${b.motivoPulo}. Não foi preenchido nem inventado.`);
  for (const b of ep.plano.filter((b) => !b.pulado && b.descartes.length)) {
    for (const dd of b.descartes) problemas.push(`Em **${b.nome}** foi descartado "${dd.texto}" — ${dd.motivo}.`);
  }
  for (const p of d.longas) problemas.push(`Palavra longa: "${p.texto}" dura ${seg(p.duracao)} em ${fmt(p.tempo)} (\`${p.arquivo}\`). Pode ser fala não transcrita ou palavra arrastada — **conferir ouvindo**.`);
  if (d.incertas.length) {
    problemas.push(`Palavras com baixa confiança do Whisper (viram legenda, conferir): ${d.incertas.map((p) => `"${p.texto}" ${fmt(p.tempo)}`).join(", ")}.`);
  }
  if (!dentro) problemas.push(`A duração (${seg(duracao)}) ficou fora do alvo do roteiro.`);
  L.push(...(problemas.length ? problemas.map((p) => `- ${p}`) : ["- Nenhum."]), ``);

  L.push(`## Skills e ferramentas por etapa`, ``);
  L.push(`| Etapa | O que foi usado | Alternativa |`, `| --- | --- | --- |`);
  L.push(`| Transcrição | faster-whisper${x.transcricao ? `, modelo \`${x.transcricao.modelo}\`${x.transcricao.glossario ? `, glossário: ${x.transcricao.glossario}` : ""}` : ""} | \`hyperframes transcribe\` (whisper.cpp); modelo maior (\`large-v3\`) erra menos |`);
  L.push(`| Alinhamento e plano de cortes | Claude Code${x.plano ? ` (custo US$ ${x.plano.custoUsd.toFixed(3)})` : ""} — escolhe takes, trechos, descartes e quando cada texto entra; o código gera os cortes | — |`);
  L.push(`| Cortes | ffmpeg + energia do áudio (ajusta bordas e palavras esticadas) | — |`);
  L.push(`| Composição e render | HyperFrames${x.projeto ? ` ${x.projeto.hyperframes}` : ""} (skills hyperframes e hyperframes-cli) | — |`);
  L.push(`| Texto na tela e legendas | HTML próprio no padrão do EP01 (guia \`serie-estilo\`) | bloco \`caption-pill-karaoke\` do registry |`);
  L.push(`| Áudio | ffmpeg direto: graves 80 Hz, \`afftdn\` e \`loudnorm\` em 2 passadas${x.projeto ? ` (${x.projeto.loudnessAntes.toFixed(1)} → ${x.projeto.loudnessDepois} LUFS)` : ""} | skill media-use (\`normalize-audio\`) — não acionada |`);
  L.push(`| Capa | ${x.capa ? `frame de ${seg(x.capa.tempo)} (${x.capa.escolhidoPor === "claude" ? "escolhido pelo Claude olhando os frames" : x.capa.escolhidoPor === "manual" ? "escolhido por você" : "escolhido sem análise"}) + cartão via \`hyperframes snapshot\`` : "não gerada"} | vox (foto → colagem) |`);
  L.push(``);

  L.push(`## Blocos do registry usados`, ``, `Nenhum. As telas e as legendas são HTML próprio, derivado do \`caption-pill-karaoke\` usado no EP01.`, ``);

  L.push(`## B-rolls gerados`, ``, `Nenhum (a geração por frase, com a skill collage-broll-explainers, ainda não está integrada).`, ``);
  L.push(`## B-roll usado (arquivos da sua pasta broll/)`, ``);
  if (!broll.length) L.push(`Nenhum.`, ``);
  else {
    for (const b of broll) L.push(`- ${b.inicio.toFixed(1)}s (${b.duracao.toFixed(1)}s), ${b.bloco}: \`${b.arquivo}\` — ${b.desfocadas === null ? "vídeo, não é inspecionado para dados sensíveis" : b.desfocadas > 0 ? `${b.desfocadas} região(ões) com dados sensíveis desfocada(s)` : "nenhum dado sensível encontrado"}`);
    L.push(``, `O desfoque é feito pelo Claude olhando a imagem: **confira o B-roll na prévia** antes de publicar.`, ``);
  }

  L.push(`## Efeitos sonoros`, ``);
  if (!sons.length) L.push(`Nenhum.`, ``);
  else {
    L.push(`${sons.length} efeito(s), misturados sem alterar a voz. Os "gerados no computador" são sintetizados pelo ffmpeg (sem direitos autorais); os da sua biblioteca são arquivos seus.`, ``);
    for (const e of sons) L.push(`- ${e.tempo.toFixed(2)}s — ${e.nome} (${e.volumeDb} dB, ${e.origem})`);
    L.push(``);
  }

  L.push(`## O que não foi possível e por quê`, ``);
  const naoFeito: string[] = [];
  const brolls = visuaisDeBroll(roteiro);
  if (brolls.length && !broll.length) naoFeito.push(`**B-roll:** nenhum arquivo de \`broll/\` foi usado. O roteiro sugeria: ${brolls.map((b) => `${b.bloco} — "${b.visual}"`).join("; ")}. Nada foi gerado nem inventado.`);
  naoFeito.push("**B-roll gerado a partir de frase:** a skill collage-broll-explainers ainda não está integrada.");
  naoFeito.push("**Correção de cor leve:** ainda não aplicada (a skill media-use tem `media-treatment`, mas não foi integrada).");
  naoFeito.push(broll.some((b) => b.desfocadas !== null) ? "**Desfoque de dados sensíveis:** feito só em imagens do B-roll (o Claude marca as regiões); vídeos e o resto do vídeo não são inspecionados." : "**Desfoque de dados sensíveis:** não houve prints neste episódio; em imagens da pasta `broll/` ele é automático, em vídeos não.");
  if (ep.etapas.render !== "concluida") naoFeito.push("**Render final:** só a prévia em baixa qualidade foi feita; o final exige a aprovação do plano.");
  L.push(...naoFeito.map((p) => `- ${p}`), ``);

  L.push(`## Sugestões para a próxima gravação`, ``);
  const sug = sugestoesParaProximaGravacao(ep, d, brutoSeg, duracao);
  L.push(...(sug.length ? sug.map((p) => `- ${p}`) : ["- Nenhuma: a gravação rendeu sem problemas visíveis."]), ``);

  L.push(`## Entregáveis`, ``);
  for (const e of entregaveis) L.push(`- [${e.existe ? "x" : " "}] \`${e.nome}\``);
  L.push(``);
  return L.join("\n");
}
