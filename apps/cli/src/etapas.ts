import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
  alinhar, cuesParaMisturar, misturarSons, resumoDosSons, instrucoesDeSkills, instrucoesDeEstilo, instrucoesDoBriefing, instrucoesDeMemoria, guardarPlanoOriginal, candidatosDaCapa, escolherFrameDaCapa, escreverProjetoCapa, extrairFrame, htmlCapa, montarGrade, sondar, temColchetes,
  cortarVideo, escreverProjeto, recorteValido, recortarPessoa, rostoDoRecorte, efeitosDeRender, estiloDoEpisodio, efeitosDoEpisodio, medirRostosNasTrocas, prepararBroll, lerBrollGuardado, montarCartoes, quadroDoEpisodio, layoutsDoEpisodio, telasDoBruto, deslocamentosDeTela, cortarTela, VERSAO_HYPERFRAMES, gerarLegendas, gerarRelatorio, legendasParaSrt, montarTimeline,
  listarBrutos, lerEpisodio, lerPerfil, montarPlano, parseRoteiro, planoAprovado, planoParaMarkdown, TranscricaoSchema,
  analisarBruto, analiseParaCortes, lerAnalise, corrigirTranscricao, aprenderAposEpisodio, lerTipografia, salvarTipografia, renderizarTipografia, vocabularioDoRoteiro, promptDoWhisper, salvarEpisodio, transcreverArquivo, workspacePaths, hashRoteiro, invalidarAPartirDe,
} from "@videos-studio/core";

/** Palavras por vez vêm da configuração (mínimo 2, ou 1 quando a pessoa pede uma por vez). */
/** Match cut: mede o rosto antes e depois de cada troca de bloco (só se o efeito estiver ligado; leva uns 2 s por medida). */
function rostosDasTrocas(slug: string, projeto: string, segmentos: ReturnType<typeof montarTimeline>["segmentos"]) {
  if (!efeitosDeRender(efeitosDoEpisodio(slug)).matchCut) return undefined;
  console.log("  Match cut: medindo o rosto nas trocas de bloco…");
  return medirRostosNasTrocas(join(projeto, "assets", "bruto-cortado.mp4"), projeto, segmentos);
}

/** B-roll da sua pasta broll/ (escolhido uma vez pelo Claude; prints com dados sensíveis saem desfocados). */
async function brollDoEpisodio(slug: string, projeto: string, duracao: number, refazer = false) {
  const ep = lerEpisodio(slug);
  const { segmentos } = montarTimeline(ep.plano);
  const cartoes = montarCartoes(ep.plano, segmentos, duracao, estiloDoEpisodio(slug));
  const r = await prepararBroll({ slug, projetoDir: projeto, plano: ep.plano, segmentos, duracao, roteiro: ep.roteiro, quadro: quadroDoEpisodio(slug), ocupados: cartoes.flatMap((c) => (c.tipo === "titulo" ? [{ inicio: c.inicio, fim: c.inicio + 1.5 }] : c.entradas.map((e) => ({ inicio: e, fim: e + 0.9 })))), refazer });
  if (r.itens.length) console.log(`  B-roll: ${r.itens.length} (${r.itens.map((b) => `${b.arquivo} em ${b.bloco}${b.desfocadas ? `, ${b.desfocadas} região(ões) desfocada(s)` : ""}`).join("; ")})${r.custoUsd ? ` · US$ ${r.custoUsd.toFixed(3)}` : ""}`);
  if (!r.itens.length && r.observacao) console.log(`  B-roll: nenhum usado. ${r.observacao}`);
  for (const d of r.descartadas) console.log(`  B-roll descartado: ${d}`);
  for (const a of r.avisos) console.log(`  ⚠ ${a}`);
  return r.itens;
}

/** Gravação de tela do episódio (arquivo ao lado dos takes): corta junto com a câmera, só em paisagem com layout lado a lado. */
function telaDoEpisodio(slug: string, projeto: string, refazer: boolean): { asset: string; janelas: import("@videos-studio/core").JanelaDeTela[] } | undefined {
  const ep = lerEpisodio(slug);
  const meta = join(projeto, "assets", "tela.json");
  const saida = join(projeto, "assets", "tela-cortada.mp4");
  if (!ep.bruto) return undefined;
  const layouts = layoutsDoEpisodio(slug);
  if (!Object.values(layouts).some((l) => l !== "camera")) return undefined;
  const takes = listarBrutos(ep.bruto);
  const telas = telasDoBruto(ep.bruto, takes);
  if (!telas.size) return undefined;
  if (!refazer && existsSync(meta) && existsSync(saida)) return { asset: "tela-cortada.mp4", janelas: JSON.parse(readFileSync(meta, "utf8")).janelas };
  const r = cortarTela(montarTimeline(ep.plano).segmentos, telas, saida, deslocamentosDeTela(slug));
  writeFileSync(meta, JSON.stringify({ janelas: r.janelas, largura: r.largura, altura: r.altura }, null, 2) + "\n");
  console.log(`  Gravação de tela: ${r.janelas.length} trecho(s) em ${[...new Set(r.janelas.map((j) => j.bloco))].join(", ") || "nenhum bloco"}`);
  for (const a of r.avisos) console.log(`  ⚠ ${a}`);
  return { asset: "tela-cortada.mp4", janelas: r.janelas };
}

const opcoesDeLegenda = (e: ReturnType<typeof estiloDoEpisodio>) => ({ max: e.legendas.maxPalavras, min: Math.min(2, e.legendas.maxPalavras) });

export async function transcrever(slug: string, opts: { modelo: string; vocabulario?: string }) {
  const ep = lerEpisodio(slug);
  if (!ep.bruto) throw new Error("Episódio sem bruto. Defina `bruto` em episodio.json ou crie com `videos novo --bruto`.");
  const perfil = lerPerfil();
  const idioma = (perfil?.idioma ?? "pt-BR").split("-")[0];
  const videos = listarBrutos(ep.bruto);
  const termos = [
    ...(perfil?.vocabulario ?? []),
    ...(opts.vocabulario ? String(opts.vocabulario).split(",") : []),
    ...(ep.roteiro && existsSync(ep.roteiro) ? vocabularioDoRoteiro(parseRoteiro(readFileSync(ep.roteiro, "utf8"))) : []),
  ];
  const prompt = promptDoWhisper(termos);
  if (prompt) console.log(`Glossário do Whisper: ${prompt}`);
  ep.etapas.transcricao = "em_andamento";
  salvarEpisodio(ep);
  try {
    const resultados = [];
    for (const [i, v] of videos.entries()) {
      console.log(`[${i + 1}/${videos.length}] ${v}`);
      resultados.push(await transcreverArquivo(v, { modelo: opts.modelo, idioma, prompt, aoProgresso: (l) => process.stderr.write(`\r${l.split("\n").pop()}   `) }));
      process.stderr.write("\n");
    }
    const destino = join(workspacePaths().episodio(slug), "transcricao.json");
    const finais = await corrigir(slug, resultados, termos, ep.roteiro);
    writeFileSync(destino, JSON.stringify(finais, null, 2) + "\n");
    ep.etapas.transcricao = "concluida";
    ep.execucao.transcricao = { modelo: opts.modelo, glossario: prompt, arquivos: videos.length };
    salvarEpisodio(ep);
    const palavras = resultados.reduce((n, r) => n + r.palavras.length, 0);
    console.log(`Transcrição salva em ${destino} (${palavras} palavras, ${resultados.reduce((n, r) => n + r.silencios.length, 0)} silêncios > 0,4s)`);
  } catch (e) {
    ep.etapas.transcricao = "erro";
    salvarEpisodio(ep);
    throw e;
  }
}

/** Conserta a transcrição antes de qualquer texto sair dela. A original fica guardada; se o Claude falhar, segue com ela. */
export async function corrigir(slug: string, originais: Parameters<typeof corrigirTranscricao>[0], vocabulario: string[], roteiro?: string) {
  writeFileSync(join(workspacePaths().episodio(slug), "transcricao-original.json"), JSON.stringify(originais, null, 2) + "\n");
  console.log("Conferindo a transcrição (Claude)…");
  try {
    const r = await corrigirTranscricao(originais, { vocabulario, roteiro: roteiro && existsSync(roteiro) ? readFileSync(roteiro, "utf8") : undefined });
    for (const t of r.trocas) console.log(`  corrigido: ${t}`);
    return r.transcricoes;
  } catch (e) {
    console.warn(`⚠ Não consegui conferir a transcrição: ${e instanceof Error ? e.message : String(e)}`);
    return originais;
  }
}

/** Olha as gravações antes de cortar. É um extra: se falhar, a edição segue só com a fala. */
export async function analisar(slug: string, opts: { modelo?: string; refazer?: boolean } = {}) {
  const ep = lerEpisodio(slug);
  if (!ep.bruto) return;
  const brutos = listarBrutos(ep.bruto);
  const feita = lerAnalise(slug);
  if (!opts.refazer && feita && brutos.every((v) => feita.takes.some((t) => t.arquivo === basename(v)))) return;
  console.log("PASSO: Olhando o seu vídeo");
  try {
    const a = await analisarBruto(slug, brutos, process.cwd(), opts);
    for (const t of a.takes) console.log(`  ${t.arquivo}: nota ${t.nota}/10, ${t.problemas.length} trecho(s) com problema`);
    for (const d of a.dicas) console.log(`  Dica: ${d}`);
  } catch (e) {
    console.warn(`⚠ Não consegui analisar o vídeo: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function planejar(slug: string, opts: { modelo?: string }) {
  if (lerTipografia(slug).blocos.length) salvarTipografia(slug, { cortes: "" }); // replanejar refaz também textos e câmera
  const ep = lerEpisodio(slug);
  if (!ep.roteiro) throw new Error("Episódio sem roteiro. Defina `roteiro` em episodio.json ou crie com `videos novo --roteiro`.");
  const arqTranscricao = join(workspacePaths().episodio(slug), "transcricao.json");
  if (!existsSync(arqTranscricao)) throw new Error("Sem transcrição. Rode `videos transcrever` antes.");

  const roteiro = parseRoteiro(readFileSync(ep.roteiro, "utf8"));
  const transcricoes = TranscricaoSchema.array().parse(JSON.parse(readFileSync(arqTranscricao, "utf8")));
  const gravaveis = roteiro.blocos.filter((b) => !b.incompleto).length;
  console.log(`Roteiro: ${roteiro.blocos.length} blocos (${gravaveis} completos). Takes: ${transcricoes.length}. Consultando o Claude…`);

  ep.etapas.alinhamento = "em_andamento";
  salvarEpisodio(ep);
  try {
    const { llm, custoUsd } = await alinhar(roteiro, transcricoes, { modelo: opts.modelo, instrucoes: analiseParaCortes(lerAnalise(slug), transcricoes) + instrucoesDeMemoria("plano") + instrucoesDeEstilo() + instrucoesDoBriefing(slug) + instrucoesDeSkills("plano") });
    Object.assign(ep, invalidarAPartirDe(ep, "legendas")); // plano novo: tudo depois dele e a aprovação perdem a validade
    ep.etapas.alinhamento = "concluida";
    ep.plano = montarPlano(roteiro, llm, transcricoes);
    ep.etapas.plano = "concluida";
    guardarPlanoOriginal(slug, ep.plano);
    ep.execucao.plano = { custoUsd, em: new Date().toISOString(), roteiroHash: hashRoteiro(readFileSync(ep.roteiro, "utf8")) };
    salvarEpisodio(ep);
    const md = join(workspacePaths().episodio(slug), "plano.md");
    writeFileSync(md, planoParaMarkdown(ep.plano));
    console.log(`\n${planoParaMarkdown(ep.plano)}\nPlano salvo em ${md} (custo da IA: US$ ${custoUsd.toFixed(3)})`);
  } catch (e) {
    ep.etapas.alinhamento = "erro";
    salvarEpisodio(ep);
    throw e;
  }
}

export function legendas(slug: string) {
  const ep = lerEpisodio(slug);
  if (ep.etapas.plano !== "concluida") throw new Error("Sem plano. Rode `videos planejar` antes.");
  const dir = workspacePaths().episodio(slug);
  const transcricoes = TranscricaoSchema.array().parse(JSON.parse(readFileSync(join(dir, "transcricao.json"), "utf8")));
  const legendas = gerarLegendas(ep.plano, transcricoes, opcoesDeLegenda(estiloDoEpisodio(slug)));
  const srt = join(dir, `${slug}-legendas.srt`);
  writeFileSync(srt, legendasParaSrt(legendas));
  writeFileSync(join(dir, "legendas.json"), JSON.stringify(legendas, null, 2) + "\n");
  ep.etapas.legendas = "concluida";
  salvarEpisodio(ep);
  console.log(`${legendas.length} legendas em ${srt} (vídeo final: ${montarTimeline(ep.plano).duracao.toFixed(1)}s)`);
}

export async function projeto(slug: string) {
  const ep = lerEpisodio(slug);
  if (ep.etapas.plano !== "concluida") throw new Error("Sem plano. Rode `videos planejar` antes.");
  if (!ep.bruto) throw new Error("Episódio sem bruto.");
  const dir = workspacePaths().episodio(slug);
  const transcricoes = TranscricaoSchema.array().parse(JSON.parse(readFileSync(join(dir, "transcricao.json"), "utf8")));
  const caminhos = new Map(listarBrutos(ep.bruto).map((c) => [basename(c), c]));
  const { segmentos } = montarTimeline(ep.plano);
  const estilo = estiloDoEpisodio(slug);
  const projeto = join(dir, "projeto");

  console.log(`Cortando ${segmentos.length} trechos e tratando o áudio (graves, ruído, ${estilo.audio.lufs} LUFS)…`);
  const r = cortarVideo(segmentos, caminhos, join(projeto, "assets", "bruto-cortado.mp4"), estilo, { dirTmp: join(tmpdir(), `videos-studio-${slug}`) });
  console.log(`  vídeo cortado: ${r.duracao.toFixed(1)}s, ${r.largura}x${r.altura} (loudness de ${r.loudness.antes} para ${r.loudness.alvo} LUFS)`);

  mkdirSync(join(projeto, "assets"), { recursive: true });
  writeFileSync(join(projeto, "assets", "cortes.json"), JSON.stringify(segmentos, null, 2) + "\n");
  const out = escreverProjeto({ dir: projeto, nome: slug, plano: ep.plano, legendas: gerarLegendas(ep.plano, transcricoes, opcoesDeLegenda(estiloDoEpisodio(slug))), estilo, duracao: r.duracao, tamanhoVideo: r, efeitos: efeitosDeRender(efeitosDoEpisodio(slug)), recorte: recorteValido(projeto), rosto: rostoDoRecorte(projeto), rostosNasTrocas: rostosDasTrocas(slug, projeto, montarTimeline(ep.plano).segmentos), broll: await brollDoEpisodio(slug, projeto, r.duracao), quadro: quadroDoEpisodio(slug), layouts: layoutsDoEpisodio(slug), telaGravada: telaDoEpisodio(slug, projeto, true) });
  if (out.alturaAjustada !== undefined) console.log(`  Altura do vídeo ajustada sozinha (${out.alturaAjustada}px) para o título caber acima da cabeça.`);
  for (const a of out.avisos) console.log(`  ⚠ ${a}`);
  ep.execucao.projeto = { hyperframes: VERSAO_HYPERFRAMES, duracao: out.duracao, cortes: segmentos.length, loudnessAntes: r.loudness.antes, loudnessDepois: r.loudness.alvo };
  ep.etapas.projeto = "concluida";
  ep.etapas.previa = ep.etapas.render = "pendente"; // o vídeo mudou: as renderizações antigas não valem mais
  salvarEpisodio(ep);
  if (efeitosDeRender(efeitosDoEpisodio(slug)).textoAtras && !recorteValido(projeto)) console.log(`  Texto atrás da pessoa: falta o recorte. Rode \`videos recortar ${slug}\` (leva uns minutos) e monte o projeto de novo.`);
  console.log(`Projeto em ${projeto}\n  ${out.cartoes.length} cartões de tela, ${out.grupos.length} legendas, ${out.duracao}s`);
  console.log(`Próximo passo: videos renderizar ${slug} --rascunho`);
}

/** Reescreve só o HTML do projeto (telas, legendas, camadas) sem cortar o vídeo de novo. */
async function remontarHtml(slug: string, refazerBroll = false) {
  const ep = lerEpisodio(slug);
  const dir = workspacePaths().episodio(slug);
  const projeto = join(dir, "projeto");
  const transcricoes = TranscricaoSchema.array().parse(JSON.parse(readFileSync(join(dir, "transcricao.json"), "utf8")));
  const info = sondar(join(projeto, "assets", "bruto-cortado.mp4"));
  const estilo = estiloDoEpisodio(slug);
  const out = escreverProjeto({ dir: projeto, nome: slug, plano: ep.plano, legendas: gerarLegendas(ep.plano, transcricoes, opcoesDeLegenda(estilo)), estilo, duracao: info.duracao, tamanhoVideo: info, efeitos: efeitosDeRender(efeitosDoEpisodio(slug)), recorte: recorteValido(projeto), rosto: rostoDoRecorte(projeto), rostosNasTrocas: rostosDasTrocas(slug, projeto, montarTimeline(ep.plano).segmentos), broll: await brollDoEpisodio(slug, projeto, info.duracao, refazerBroll), quadro: quadroDoEpisodio(slug), layouts: layoutsDoEpisodio(slug), telaGravada: telaDoEpisodio(slug, projeto, false) });
  if (out.alturaAjustada !== undefined) console.log(`  Altura do vídeo ajustada sozinha (${out.alturaAjustada}px) para o título caber acima da cabeça.`);
  for (const a of out.avisos) console.log(`  ⚠ ${a}`);
  console.log(`Projeto atualizado: ${out.cartoes.length} cartões, ${out.grupos.length} legendas. Próximo passo: videos renderizar ${slug} --rascunho`);
}

/** Recorta a pessoa do vídeo cortado (para o texto passar atrás dela) e monta o projeto de novo com as camadas. */
export async function recortar(slug: string) {
  const projeto = join(workspacePaths().episodio(slug), "projeto");
  if (!existsSync(join(projeto, "assets", "bruto-cortado.mp4"))) throw new Error(`Rode \`videos projeto ${slug}\` antes.`);
  if (recorteValido(projeto)) {
    console.log("O recorte já existe e vale para este vídeo.");
  } else {
    console.log("Recortando a pessoa no computador. Em CPU leva cerca de 0,5 s por quadro (uns 18 s por segundo de vídeo). A primeira vez baixa o modelo.");
    let ultimo = "";
    const r = await recortarPessoa(projeto, { aoProgresso: (l) => { if (l && l !== ultimo && /Frame \d+\/\d+/.test(l) && /Frame \d+0\//.test(l)) console.log("  " + l); ultimo = l; } });
    console.log(`Recorte pronto em ${r.segundos}s.`);
  }
  await remontarHtml(slug);
}

/** Escolhe o B-roll de novo (ou só mostra/recalcula) e atualiza o HTML do projeto. */
export async function broll(slug: string, opts: { refazer?: boolean } = {}) {
  if (!existsSync(join(workspacePaths().episodio(slug), "projeto", "assets", "bruto-cortado.mp4"))) throw new Error(`Rode \`videos projeto ${slug}\` antes.`);
  await remontarHtml(slug, opts.refazer);
}

/**
 * Mistura os efeitos sonoros do episódio no vídeo renderizado. Guarda uma cópia sem efeitos ao lado
 * ("-sem-efeitos.mp4"), para trocar os efeitos depois sem renderizar tudo de novo.
 */
export function aplicarSons(slug: string, video: string): number {
  if (!existsSync(video)) throw new Error(`Vídeo não encontrado: ${video}`);
  const limpo = video.replace(/\.mp4$/, "-sem-efeitos.mp4");
  const { cues, avisos } = cuesParaMisturar(slug);
  for (const a of avisos) console.warn(`  ⚠ ${a}`);
  if (!cues.length) {
    if (existsSync(limpo)) {
      copyFileSync(limpo, video); // tirou todos os efeitos: volta ao vídeo limpo
      rmSync(limpo);
    }
    return 0;
  }
  if (!existsSync(limpo)) copyFileSync(video, limpo);
  const tmp = video.replace(/\.mp4$/, "-mistura.tmp.mp4");
  misturarSons(limpo, cues, tmp);
  renameSync(tmp, video);
  console.log(`  ${cues.length} efeito(s) sonoro(s) misturado(s).`);
  return cues.length;
}

export async function renderizar(slug: string, opts: { rascunho: boolean }) {
  const ep = lerEpisodio(slug);
  const dir = workspacePaths().episodio(slug);
  const projeto = join(dir, "projeto");
  const tipografia = lerTipografia(slug).montagem === "tipografia";
  if (!existsSync(join(projeto, "index.html"))) throw new Error("Sem projeto. Rode `videos projeto` antes.");
  if (!opts.rascunho && !planoAprovado(ep)) {
    throw new Error("O render final exige o plano aprovado. Revise a prévia e rode `videos aprovar`.");
  }
  const saida = join(dir, opts.rascunho ? `${slug}-previa.mp4` : `${slug}-final.mp4`);
  console.log(`Renderizando (${opts.rascunho ? "rascunho" : "qualidade final"})…`);
  if (tipografia) {
    if (quadroDoEpisodio(slug).largura > quadroDoEpisodio(slug).altura) throw new Error("A tipografia mista só existe em retrato. Mude o formato do episódio ou volte à montagem padrão.");
    await renderizarTipografia(slug, saida, opts);
  } else {
    const r = spawnSync("npx", ["--yes", `hyperframes@${VERSAO_HYPERFRAMES}`, "render", "--quality", opts.rascunho ? "draft" : "delivery", "-o", saida], {
      cwd: projeto,
      stdio: "inherit",
    });
    if (r.status !== 0) throw new Error("O render falhou. Rode `npx hyperframes doctor` dentro do projeto.");
  }
  rmSync(saida.replace(/\.mp4$/, "-sem-efeitos.mp4"), { force: true }); // render novo: a cópia limpa antiga não vale mais
  aplicarSons(slug, saida);
  ep.etapas[opts.rascunho ? "previa" : "render"] = "concluida";
  salvarEpisodio(ep);
  if (!opts.rascunho) {
    // o episódio fechou: confere a fala e guarda o que aprendeu com ele
    await conferirFala(slug, saida);
    const novas = await aprenderAposEpisodio(slug);
    if (novas.length) console.log(`  Aprendi neste episódio:\n${novas.map((r) => `   - ${r}`).join("\n")}`);
  }
  console.log(`Salvo em ${saida}`);
}

/** Transcreve o vídeo pronto: repetições que a primeira transcrição não mostrou aparecem aqui. */
async function conferirFala(slug: string, video: string) {
  try {
    console.log("Conferindo a fala do vídeo pronto…");
    const t = await transcreverArquivo(video, { modelo: lerEpisodio(slug).execucao.transcricao?.modelo, idioma: (lerPerfil()?.idioma ?? "pt-BR").split("-")[0] });
    const destino = join(workspacePaths().episodio(slug), "conferencia.txt");
    writeFileSync(destino, t.palavras.map((p) => p.palavra).join(" ") + "\n");
    console.log(`  Leia ${destino} e procure frases repetidas.`);
  } catch (e) {
    console.warn(`  ⚠ Não consegui conferir a fala: ${e instanceof Error ? e.message : e}`);
  }
}

export async function capa(slug: string, opts: { tempo?: string | number }) {
  const ep = lerEpisodio(slug);
  if (ep.etapas.plano !== "concluida") throw new Error("Sem plano. Rode `videos planejar` antes.");
  if (!ep.roteiro) throw new Error("Episódio sem roteiro.");
  const dir = workspacePaths().episodio(slug);
  const video = join(dir, "projeto", "assets", "bruto-cortado.mp4");
  if (!existsSync(video)) throw new Error("Sem vídeo cortado. Rode `videos projeto` antes.");

  const texto = parseRoteiro(readFileSync(ep.roteiro, "utf8")).capa;
  if (!texto) throw new Error("O roteiro não tem o campo **Capa**.");
  if (temColchetes(texto)) throw new Error(`Capa ainda com [colchetes] no roteiro ("${texto}"): preencha antes. Nada foi gerado.`);

  const { segmentos } = montarTimeline(ep.plano);
  const scratch = join(tmpdir(), `videos-studio-${slug}-capa`);
  mkdirSync(scratch, { recursive: true });
  let tempo: number;
  let por: "claude" | "manual" | "automatico" = "claude";
  let motivo: string | undefined;
  let custoUsd: number | undefined;
  if (opts.tempo !== undefined) {
    tempo = Number(opts.tempo);
    if (!Number.isFinite(tempo) || tempo < 0) throw new Error("--tempo precisa ser um número de segundos.");
    por = "manual";
  } else {
    const c = candidatosDaCapa(segmentos);
    const grade = montarGrade(video, c, join(scratch, "grade.png"));
    console.log(`Escolhendo, entre ${grade.frames} frames do gancho, aquele em que você olha para a câmera…`);
    try {
      const e = await escolherFrameDaCapa(grade, scratch, { instrucoes: instrucoesDeSkills("capa") });
      tempo = c.tempos[e.frame - 1];
      motivo = e.motivo;
      custoUsd = e.custoUsd;
      console.log(`  frame ${e.frame} (${tempo}s): ${e.motivo}`);
    } catch (err) {
      tempo = c.tempos[Math.min(2, c.tempos.length - 1)];
      por = "automatico";
      motivo = "o Claude não pôde analisar as imagens; frame escolhido sem análise";
      console.warn(`  ⚠ ${err instanceof Error ? err.message : err}\n  Usando o frame de ${tempo}s sem análise. Troque com --tempo.`);
    }
  }

  const capaDir = join(dir, "capa");
  const info = sondar(video);
  const quadro = quadroDoEpisodio(slug);
  extrairFrame(video, tempo, join(capaDir, "assets", "frame.png"), quadro.largura);
  escreverProjetoCapa(capaDir, htmlCapa({ texto, frame: "assets/frame.png", larguraBruto: info.largura, alturaBruto: info.altura, estilo: estiloDoEpisodio(slug), quadro }));
  const r = spawnSync("npx", ["--yes", `hyperframes@${VERSAO_HYPERFRAMES}`, "snapshot", "--at", "0"], { cwd: capaDir, encoding: "utf8" });
  const base = join(capaDir, ".hyperframes", "artifacts", "snapshots");
  const quadros = existsSync(base)
    ? readdirSync(base).flatMap((d) => readdirSync(join(base, d)).filter((f) => /^frame-.*\.png$/.test(f)).map((f) => join(base, d, f)))
    : [];
  if (r.status !== 0 || !quadros.length) throw new Error(`O snapshot da capa falhou:\n${(r.stderr || r.stdout).slice(-600)}`);
  const png = quadros.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  const destino = join(dir, `${slug}-capa.png`);
  copyFileSync(png, destino);

  // repetir o mesmo instante (ex.: depois de ajustar o visual) não muda quem o escolheu
  const anterior = ep.execucao.capa;
  ep.execucao.capa = por === "manual" && anterior && Math.abs(anterior.tempo - tempo) < 0.01 ? anterior : { tempo, escolhidoPor: por, motivo, custoUsd };
  ep.etapas.capa = "concluida";
  salvarEpisodio(ep);
  console.log(`Capa em ${destino}${custoUsd !== undefined ? ` (custo da IA: US$ ${custoUsd.toFixed(3)})` : ""}`);
}

export function relatorio(slug: string) {
  const ep = lerEpisodio(slug);
  if (!ep.roteiro) throw new Error("Episódio sem roteiro.");
  const dir = workspacePaths().episodio(slug);
  const transcricoes = TranscricaoSchema.array().parse(JSON.parse(readFileSync(join(dir, "transcricao.json"), "utf8")));
  const entregaveis = [`${slug}-final.mp4`, `${slug}-capa.png`, `${slug}-legendas.srt`, `${slug}-relatorio.md`, "projeto/index.html"].map((nome) => ({
    nome,
    caminho: join(dir, nome),
    existe: nome === `${slug}-relatorio.md` || existsSync(join(dir, nome)),
  }));
  const md = gerarRelatorio({ ep, roteiro: parseRoteiro(readFileSync(ep.roteiro, "utf8")), transcricoes, entregaveis, sons: resumoDosSons(slug), broll: lerBrollGuardado(slug)?.usados ?? [] });
  const destino = join(dir, `${slug}-relatorio.md`);
  writeFileSync(destino, md);
  ep.etapas.relatorio = "concluida";
  salvarEpisodio(ep);
  console.log(`Relatório em ${destino}`);
  const faltam = entregaveis.filter((e) => !e.existe).map((e) => e.nome);
  if (faltam.length) console.log(`Ainda faltam: ${faltam.join(", ")}`);
}
