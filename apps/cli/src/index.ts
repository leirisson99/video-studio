#!/usr/bin/env tsx
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { connect as netConnect } from "node:net";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { Command } from "commander";
import {
  alinhar,
  candidatosDaCapa,
  escolherFrameDaCapa,
  escreverProjetoCapa,
  extrairFrame,
  htmlCapa,
  montarGrade,
  sondar,
  temColchetes,
  aprovarPlano,
  avisosDoPlano,
  cortarVideo,
  criarEpisodio,
  escreverProjeto,
  lerEstilo,
  VERSAO_HYPERFRAMES,
  criarWorkspace,
  gerarLegendas,
  gerarRelatorio,
  legendasParaSrt,
  montarTimeline,
  listarBrutos,
  lerEpisodio,
  lerPerfil,
  montarPlano,
  parseRoteiro,
  planoAprovado,
  PerfilSchema,
  planoParaMarkdown,
  TranscricaoSchema,
  vocabularioDoRoteiro,
  revogarAprovacao,
  rodarDoctor,
  promptDoWhisper,
  salvarEpisodio,
  salvarPerfil,
  sistema,
  transcreverArquivo,
  VENV_PYTHON,
  whisperDisponivel,
  workspacePaths,
  avisosDoCarrossel,
  carrosselPaths,
  criarCarrosselNovo,
  exportarCarrossel,
  lerCarrossel,
  listarCarrosseis,
  adicionarSkill,
  adicionarCue,
  lerSons,
  removerCue,
  rotuloDaFonte,
  sugerirCues,
  SONS_GERADOS,
  adicionarRegra,
  aceitarSugestao,
  aprenderDoEpisodio,
  editarRegra,
  excluirRegra,
  exportarMemoria,
  importarMemoria,
  lerMemoria,
  planoOriginal,
  recusarSugestao,
  resumirEdicoes,
  CATEGORIAS,
  descobrirSkills,
  instalarSkillsDoGithub,
  ativarEstilo,
  criarEstiloDeReferencia,
  excluirEstilo,
  listarEstilos,
  type PerfilEstilo,
  atualizarSkill,
  ETAPAS_SKILL,
  excluirSkill,
  listarSkills,
  type EtapaSkill,
  instalarRecomendada,
  salvarEstilo,
  topoDaLegenda,
  topoDasTelas,
  avisosDeLayout,
  POSICOES_LEGENDA,
  listarEfeitos,
  gerarVisualDoEstilo,
  resumoDoVisual,
  EFEITOS_PADRAO,
  adicionarConexao,
  atualizarConexao,
  avisosDaConexao,
  excluirConexao,
  listarConexoes,
  testarConexao,
  parsearChaveValor,
  ETAPAS_CONEXAO,
  type EtapaConexao,
  CANAIS,
  ROTULO_CANAL,
  adicionarPost,
  avisosDoPost,
  agoraLocal,
  excluirPost,
  gerarIcs,
  listarPosts,
  marcarPostado,
  type Canal,
  sugerirEfeitosDoEstilo,
  listarSugestoesDeEfeito,
  aceitarSugestaoDeEfeito,
  recusarSugestaoDeEfeito,
  filtrarEfeitos,
  ROTULO_CATEGORIA_EFEITO,
  type CategoriaEfeito,
  recomendadasComEstado,
} from "@videos-studio/core";
import { aplicarSons, broll, capa, legendas, planejar, projeto, recortar, relatorio, renderizar, transcrever } from "./etapas.js";
import { episodio } from "./episodio.js";
import { subirInterface } from "./ui.js";

const RAIZ_REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const program = new Command().name("videos").description("Edição de vídeos curtos e carrosséis com o Claude, local.");

program
  .command("doctor")
  .description("Verifica as dependências instaladas")
  .action(() => {
    const so = sistema();
    let faltaObrigatoria = false;
    for (const c of rodarDoctor()) {
      const marca = c.ok ? "✔" : c.obrigatoria ? "✖" : "–";
      console.log(`${marca} ${c.nome}${c.versao ? `  ${c.versao}` : ""}${c.obrigatoria ? "" : "  (opcional)"}`);
      if (!c.ok) {
        console.log(`    instalar: ${c.instalar[so] ?? "ver documentação"}`);
        if (c.obrigatoria) faltaObrigatoria = true;
      }
    }
    if (faltaObrigatoria) process.exitCode = 1;
  });

program
  .command("setup")
  .description("Cria o workspace, o perfil e o CLAUDE.md do usuário")
  .option("--nome <nome>", "seu nome")
  .option("--roteiros <pasta>", "pasta dos roteiros")
  .option("--codex-images", "tenho plano OpenAI para gerar imagens", false)
  .action(async (opts) => {
    let nome: string | undefined = opts.nome;
    if (!nome) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      nome = (await rl.question("Seu nome: ")).trim();
      rl.close();
    }
    const perfil = PerfilSchema.parse({ nome, pastaRoteiros: opts.roteiros, codexImages: opts.codexImages });
    const arquivo = salvarPerfil(perfil);
    const ws = workspacePaths();
    const destino = join(ws.raiz, "CLAUDE.md");
    if (!existsSync(destino)) {
      const tpl = readFileSync(join(RAIZ_REPO, "templates", "CLAUDE.md.tmpl"), "utf8");
      writeFileSync(
        destino,
        tpl
          .replaceAll("{{nome}}", perfil.nome)
          .replaceAll("{{idioma}}", perfil.idioma)
          .replaceAll("{{pastaRoteiros}}", perfil.pastaRoteiros ?? "(defina em workspace/perfil.json)")
          .replaceAll("{{regraCodex}}", perfil.codexImages ? "codex-images pode ser usada." : "Nunca usar codex-images (sem plano OpenAI)."),
      );
    }
    console.log(`Perfil salvo em ${arquivo}\nWorkspace em ${ws.raiz}\nPróximo passo: videos doctor`);
  });

program
  .command("novo <slug>")
  .description("Cria um episódio (ex.: ep01-meu-tema)")
  .option("--roteiro <arquivo>", "caminho do roteiro")
  .option("--bruto <arquivo>", "caminho do vídeo bruto")
  .action((slug, opts) => {
    if (!lerPerfil()) throw new Error("Rode `videos setup` primeiro.");
    criarWorkspace();
    criarEpisodio(slug, { roteiro: opts.roteiro, bruto: opts.bruto });
    console.log(`Episódio criado: ${workspacePaths().manifesto(slug)}`);
  });

program
  .command("status <slug>")
  .description("Mostra o estado das etapas de um episódio")
  .action((slug) => {
    const ep = lerEpisodio(slug);
    for (const [etapa, status] of Object.entries(ep.etapas)) console.log(`${status.padEnd(13)} ${etapa}`);
    if (ep.aprovadoEm && !planoAprovado(ep)) console.log("\n⚠ O plano mudou depois da aprovação: aprove de novo com `videos aprovar`.");
  });

program
  .command("roteiro <arquivo>")
  .description("Lê um roteiro e mostra os blocos, o texto da tela e o que será pulado")
  .option("--json", "saída em JSON", false)
  .action((arquivo, opts) => {
    const r = parseRoteiro(readFileSync(arquivo, "utf8"));
    if (opts.json) return console.log(JSON.stringify(r, null, 2));
    console.log(`${r.titulo ?? "(sem título)"}${r.capa ? `\nCapa: ${r.capa}` : ""}\n`);
    for (const b of r.blocos) {
      console.log(`${b.incompleto ? "⚠ PULAR" : "•"} ${b.nome} (${b.inicio}–${b.fim}s)`);
      if (b.incompleto) console.log("    tem [colchetes]: não será editado");
      for (const t of b.tela) console.log(`    tela: ${t}`);
      if (b.visual) console.log(`    visual: ${b.visual}`);
    }
  });

/** O IPv6 de algumas redes não responde: o pip tenta o IPv6 primeiro em cada pedido e parece travado. Aqui detectamos e forçamos IPv4. */
function ipv6Responde(host = "pypi.org"): Promise<boolean> {
  return new Promise((resolve) => {
    const s = netConnect({ host, port: 443, family: 6, timeout: 3000 });
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("timeout", () => { s.destroy(); resolve(false); });
    s.once("error", () => resolve(false));
  });
}
const PIP_IPV4 = "import socket, sys\nfrom pip._vendor.urllib3.util import connection\nconnection.allowed_gai_family = lambda: socket.AF_INET\nfrom pip._internal.cli.main import main\nsys.exit(main(sys.argv[1:]))";

program
  .command("instalar-whisper")
  .description("Cria o .venv e instala o faster-whisper")
  .option("--ipv4", "força IPv4 no pip (use se a instalação parecer travada)")
  .action(async (o: { ipv4?: boolean }) => {
    if (!existsSync(VENV_PYTHON)) {
      const py = process.platform === "win32" ? "python" : "python3";
      const v = spawnSync(py, ["-m", "venv", join(RAIZ_REPO, ".venv")], { stdio: "inherit" });
      if (v.status !== 0) throw new Error("Falhou ao criar o venv. Instale Python 3.10+ (no Linux: sudo apt install python3-venv).");
    }
    const ipv4 = o.ipv4 || !(await ipv6Responde());
    if (ipv4 && !o.ipv4) console.log("O IPv6 desta rede não responde; vou instalar usando IPv4 (senão o pip fica parado).");
    const pacotes = ["install", "--upgrade", "faster-whisper", "av>=14,<17"];
    const i = ipv4 ? spawnSync(VENV_PYTHON, ["-c", PIP_IPV4, ...pacotes], { stdio: "inherit" }) : spawnSync(VENV_PYTHON, ["-m", "pip", ...pacotes], { stdio: "inherit" });
    if (i.status !== 0) throw new Error("Falhou ao instalar o faster-whisper.");
    console.log(whisperDisponivel() ? "faster-whisper instalado." : "Instalação terminou, mas o import falhou.");
  });

program
  .command("transcrever <slug>")
  .description("Transcreve o bruto do episódio (arquivo ou pasta de takes) com timestamp por palavra")
  .option("--modelo <modelo>", "modelo do Whisper (medium, large-v3…)", "medium")
  .option("--vocabulario <termos>", "termos extras separados por vírgula (siglas, nomes, jargão)")
  .action(async (slug, opts) => {
    await transcrever(slug, opts);
  });

program
  .command("analisar <slug>")
  .description("Olha as gravações e marca olhos fechados, olhar fora, mão na frente etc. (usa o Claude)")
  .action(async (slug: string) => {
    const { analisar } = await import("./etapas.js");
    await analisar(slug, { refazer: true });
  });

program
  .command("planejar <slug>")
  .description("Alinha a transcrição ao roteiro (Claude) e gera o plano de cortes para aprovação")
  .option("--modelo <modelo>", "modelo do Claude (padrão: o do seu Claude Code)")
  .action(async (slug, opts) => {
    await planejar(slug, opts);
  });

program
  .command("aprovar <slug>")
  .description("Checkpoint: mostra o plano de cortes e registra a sua aprovação antes do render final")
  .option("--sim", "aprova sem perguntar (use depois de ler o plano.md)", false)
  .option("--revogar", "remove a aprovação", false)
  .action(async (slug, opts) => {
    let ep = lerEpisodio(slug);
    if (opts.revogar) {
      salvarEpisodio(revogarAprovacao(ep));
      return console.log("Aprovação removida.");
    }
    if (ep.etapas.plano !== "concluida") throw new Error("Sem plano. Rode `videos planejar` antes.");
    console.log(planoParaMarkdown(ep.plano));
    const avisos = avisosDoPlano(ep.plano);
    if (avisos.length) console.log("Atenção:\n" + avisos.map((a) => `  ⚠ ${a}`).join("\n") + "\n");
    if (planoAprovado(ep)) return console.log(`Este plano já foi aprovado em ${ep.aprovadoEm}.`);
    if (!opts.sim) {
      if (!process.stdin.isTTY) throw new Error("Terminal não interativo: leia o plano e rode de novo com --sim.");
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const r = (await rl.question("Aprovar este plano para o render final? [s/N] ")).trim().toLowerCase();
      rl.close();
      if (r !== "s" && r !== "sim") return console.log("Não aprovado. Nada foi alterado.");
    }
    ep = aprovarPlano(ep);
    salvarEpisodio(ep);
    console.log(`Plano aprovado em ${ep.aprovadoEm}.`);
  });

program
  .command("legendas <slug>")
  .description("Gera as legendas (SRT e JSON com tempo por palavra) a partir do que foi dito, já na linha do tempo editada")
  .action((slug) => {
    legendas(slug);
  });

program
  .command("projeto <slug>")
  .description("Corta o bruto conforme o plano (com tratamento de áudio) e gera o projeto hyperframes editável")
  .action(async (slug) => {
    await projeto(slug);
  });

program
  .command("formato <slug>")
  .description("Sugere o formato do vídeo (retrato, paisagem, dividido) a partir do roteiro, da gravação e do conteúdo disponível")
  .option("--escolher <formato>", "retrato, paisagem ou aceitar (usa o formato sugerido)")
  .option("--sem-claude", "usa só as regras, sem consultar o Claude")
  .action(async (slug, o) => {
    const { sugerirFormato, escolherFormato, lerFormato, ROTULO_LAYOUT, FORMATOS_DE_SAIDA } = await import("@videos-studio/core");
    if (o.escolher) {
      if (!lerFormato(slug)) await sugerirFormato(slug, process.cwd(), { semClaude: o.semClaude });
      const sugerido = (lerFormato(slug) ?? (await sugerirFormato(slug, process.cwd(), { semClaude: o.semClaude }))).sugestao.formato;
      const v = o.escolher === "aceitar" ? sugerido : o.escolher;
      if (v !== "retrato" && v !== "paisagem") throw new Error("Use retrato, paisagem ou aceitar.");
      escolherFormato(slug, v);
      console.log("Formato salvo. Para aplicar ao vídeo: pnpm videos projeto " + slug + " (refaz os cortes) e pnpm videos capa " + slug + ".");
    }
    const g = lerFormato(slug) ?? (await sugerirFormato(slug, process.cwd(), { semClaude: o.semClaude }));
    console.log(`Formato do vídeo: ${FORMATOS_DE_SAIDA[g.escolhido ?? "retrato"].rotulo}${g.escolhido ? " (escolha sua)" : " (padrão: você ainda não escolheu)"}`);
    console.log(`Sugestão ${g.origem === "claude" ? "do Claude" : "por regras"}: ${FORMATOS_DE_SAIDA[g.sugestao.formato].rotulo}. ${g.sugestao.motivo}`);
    if (g.sugestao.formato === "paisagem") for (const b of g.sugestao.blocos) console.log(`  - ${b.bloco}: ${ROTULO_LAYOUT[b.layout]}${b.motivo ? ` — ${b.motivo}` : ""}`);
    if (g.escolhido === "paisagem") console.log("  Em paisagem, cada bloco usa o layout acima (só câmera, dividido ou câmera pequena). Mude na interface (aba Formato) e rode `pnpm videos projeto` para aplicar.");
    if (!g.escolhido) console.log(`  Para usar: pnpm videos formato ${slug} --escolher aceitar  (ou retrato / paisagem)`);
  });

program
  .command("broll <slug>")
  .description("Coloca no vídeo o B-roll da pasta broll/ (escolhido pelo Claude; prints com dados sensíveis saem desfocados)")
  .option("--refazer", "pede ao Claude a escolha de novo")
  .action(async (slug, o) => {
    await broll(slug, { refazer: o.refazer });
  });

program
  .command("recortar <slug>")
  .description("Recorta a pessoa do vídeo (no computador, leva minutos) para o texto passar atrás dela")
  .action(async (slug) => {
    await recortar(slug);
  });

program
  .command("renderizar <slug>")
  .description("Renderiza o projeto: --rascunho é a prévia em baixa qualidade; o final exige o plano aprovado")
  .option("--rascunho", "prévia rápida em baixa qualidade", false)
  .action(async (slug, opts) => {
    await renderizar(slug, opts);
  });

program
  .command("montagem <slug> [modo]")
  .description('Escolhe como o episódio é montado: "padrao" ou "tipografia" (blocos de texto com palavra-chave gigante)')
  .option("--fundo <cor>", 'troca o fundo por uma cor (#b5592b) ou "original"')
  .action(async (slug, modo, o) => {
    const { salvarTipografia, lerTipografia, lerEpisodio } = await import("@videos-studio/core");
    lerEpisodio(slug);
    const t = modo || o.fundo ? salvarTipografia(slug, { ...(modo ? { montagem: modo } : {}), ...(o.fundo ? { fundo: o.fundo } : {}) }) : lerTipografia(slug);
    console.log(`Montagem: ${t.montagem} · fundo: ${t.fundo}. Para aplicar: pnpm videos renderizar ${slug} --rascunho`);
  });

program
  .command("feedback <slug> <texto>")
  .description("Ensina o editor: o que melhorar vira regra na Memória e ajuste do render, para este e os próximos vídeos")
  .action(async (slug, texto) => {
    const { registrarFeedback, salvarTipografia, lerTipografia } = await import("@videos-studio/core");
    const a = await registrarFeedback(slug, texto);
    if (a.regras.length && lerTipografia(slug).montagem === "tipografia") salvarTipografia(slug, { cortes: undefined }); // refaz os textos com as regras novas
    console.log(`Regras novas: ${a.regras.length ? "\n - " + a.regras.join("\n - ") : "nenhuma"}`);
    if (a.desativadas.length) console.log(`Desligadas:\n - ${a.desativadas.join("\n - ")}`);
    console.log(`Ajustes do render: ${JSON.stringify(a.ajustes)}`);
    if (a.naoAtendido) console.log(`Não consigo atender sozinho: ${a.naoAtendido}`);
  });

program
  .command("blocos <slug>")
  .description("Tipografia mista: refaz o plano de edição (texto, câmera, transição e som de cada momento)")
  .action(async (slug) => {
    const { gerarPlanoDeEdicao } = await import("@videos-studio/core");
    const t = await gerarPlanoDeEdicao(slug);
    console.log(`${t.blocos.length} blocos de texto.`);
  });

program
  .command("capa <slug>")
  .description("Cria a capa (1080x1920): o texto do campo Capa do roteiro sobre o frame em que você olha para a câmera")
  .option("--tempo <segundos>", "usar este instante do vídeo editado em vez de pedir ao Claude")
  .action(async (slug, opts) => {
    await capa(slug, opts);
  });

program
  .command("relatorio <slug>")
  .description("Gera o relatório do episódio (takes, problemas, ferramentas, o que faltou, sugestões) e confere os entregáveis")
  .action((slug) => {
    relatorio(slug);
  });

program
  .command("criar <slug> <bruto>")
  .description("Do vídeo bruto à prévia, sem roteiro: copia a edição da referência e salva o estilo sozinho")
  .option("--referencia <arquivo|link>", "vídeo cuja edição será copiada")
  .option("--estilo <id>", "um estilo já salvo, no lugar da referência")
  .action(async (slug: string, bruto: string, o: { referencia?: string; estilo?: string }) => {
    const { criar } = await import("./criar.js");
    await criar(slug, bruto, o);
  });

program
  .command("episodio <roteiro> <bruto>")
  .description("Tudo num comando: do bruto ao pacote final, parando no checkpoint de aprovação. Retoma de onde parou.")
  .option("--slug <slug>", "nome do episódio (padrão: derivado do roteiro, ex.: ep01-meu-tema)")
  .option("--refazer <etapa>", "refaz a partir desta etapa (ex.: plano, projeto)")
  .option("--aprovar", "aprova o plano já revisado e segue para o render final", false)
  .option("--modelo <modelo>", "modelo do Whisper", "medium")
  .option("--modelo-claude <modelo>", "modelo do Claude")
  .option("--estilo <id>", "estilo de referência do episódio (id; \"nenhum\" para não usar). Ajusta o ritmo e o visual só deste episódio")
  .option("--vocabulario <termos>", "termos extras para o Whisper, separados por vírgula")
  .action(async (roteiro, bruto, opts) => {
    await episodio(roteiro, bruto, opts);
  });

const car = program.command("carrossel").description("Carrosséis: criar, listar, conferir e exportar (PNG + PDF)");

car
  .command("listar")
  .description("Lista os carrosséis do workspace")
  .action(() => {
    const lista = listarCarrosseis();
    if (!lista.length) return console.log("Nenhum carrossel. Crie com `videos carrossel criar`.");
    for (const c of lista) console.log(`${c.slug.padEnd(36)} ${String(c.slides.length).padStart(2)} slides  ${c.formato}  ${c.titulo}`);
  });

car
  .command("criar [titulo]")
  .description("Cria um carrossel: em branco (--em-branco) ou com rascunho do Claude a partir de --tema ou --roteiro")
  .option("--tema <texto>", "tema do carrossel")
  .option("--roteiro <arquivo>", "roteiro (.md/.txt) usado como única fonte de conteúdo")
  .option("--slides <n>", "quantidade de slides do rascunho (3–12)", "7")
  .option("--formato <formato>", "4:5 ou 1:1", "4:5")
  .option("--em-branco", "cria só a estrutura (capa, conteúdo, chamada final), sem chamar o Claude", false)
  .option("--modelo <modelo>", "modelo do Claude")
  .action(async (titulo, opts) => {
    if (!["4:5", "1:1"].includes(opts.formato)) throw new Error("--formato precisa ser 4:5 ou 1:1.");
    const n = Number(opts.slides);
    if (!Number.isInteger(n)) throw new Error("--slides precisa ser um número inteiro.");
    if (!opts.emBranco) console.log("Pedindo o rascunho ao Claude…");
    const c = await criarCarrosselNovo({ titulo, tema: opts.tema, roteiro: opts.roteiro, modo: opts.emBranco ? "branco" : "rascunho", slides: n, formato: opts.formato, modelo: opts.modelo });
    console.log(`Carrossel criado: ${c.slug} (${c.slides.length} slides, ${c.formato})\n  ${carrosselPaths(c.slug).manifesto}`);
    if (c.origem?.custoUsd !== undefined) console.log(`  custo da IA: US$ ${c.origem.custoUsd.toFixed(3)} — é um rascunho: revise e edite antes de exportar (interface: pnpm ui).`);
    console.log(`Próximo passo: videos carrossel mostrar ${c.slug}`);
  });

car
  .command("mostrar <slug>")
  .description("Mostra os slides e os avisos (slide vazio, [colchetes], lista curta…)")
  .action((slug) => {
    const c = lerCarrossel(slug);
    console.log(`${c.titulo || c.slug}  ·  ${c.formato}  ·  ${c.slides.length} slides${c.marca ? `  ·  marca: ${c.marca}` : ""}\n`);
    c.slides.forEach((s, i) => {
      console.log(`${String(i + 1).padStart(2)}. [${s.tipo}${s.imagem ? `, ${s.layout}` : ""}] ${s.titulo.replace(/\*\*/g, "") || "(sem título)"}`);
      if (s.texto) console.log(`      ${s.texto}`);
      s.itens.forEach((t, k) => console.log(`      ${k + 1}) ${t}`));
      if (s.destaque) console.log(`      botão: ${s.destaque}`);
      if (s.imagem) console.log(`      imagem: ${s.imagem}`);
    });
    const avisos = avisosDoCarrossel(c);
    if (avisos.length) console.log("\nAtenção:\n" + avisos.map((a) => `  ⚠ ${a}`).join("\n"));
  });

car
  .command("exportar <slug>")
  .description("Exporta os slides em PNG e o PDF para workspace/carrosseis/<slug>/saida/")
  .option("--forcar", "exporta mesmo com avisos (slides vazios, [colchetes])", false)
  .action((slug, opts) => {
    const c = lerCarrossel(slug);
    const avisos = avisosDoCarrossel(c);
    if (avisos.length) console.log("Atenção:\n" + avisos.map((a) => `  ⚠ ${a}`).join("\n") + "\n");
    if (avisos.some((a) => /vazio|sem slides|colchetes/.test(a)) && !opts.forcar) throw new Error("Corrija os avisos acima (ou use --forcar). Nada foi exportado.");
    const r = exportarCarrossel(c);
    console.log(`${r.png.length} slides em PNG + PDF:\n${[...r.png, r.pdf].map((a) => `  ${a}`).join("\n")}`);
  });

program
  .command("ui")
  .description("Abre a interface local no navegador (compila na primeira vez)")
  .option("--porta <n>", "porta", "3100")
  .option("--dev", "modo de desenvolvimento (recarrega ao editar o código)")
  .option("--build", "recompila a interface antes de abrir (use depois de atualizar o código)")
  .option("--sem-abrir", "não abre o navegador")
  .action(async (opts: { porta: string; dev?: boolean; build?: boolean; semAbrir?: boolean }) => {
    const porta = Number(opts.porta);
    if (!Number.isInteger(porta) || porta < 1024 || porta > 65535) throw new Error("Porta inválida (use um número entre 1024 e 65535).");
    await subirInterface(RAIZ_REPO, { porta, dev: opts.dev, build: opts.build, abrir: !opts.semAbrir });
  });

program
  .command("plugin")
  .description("Mostra como ligar o Videos Studio ao Claude Code e ao Claude Desktop (plugin + servidor MCP)")
  .action(() => {
    const casa = RAIZ_REPO;
    const mcp = JSON.stringify({ mcpServers: { "videos-studio": { command: "pnpm", args: ["--silent", "--dir", casa, "mcp"] } } }, null, 2);
    console.log(`Videos Studio no Claude (tudo continua rodando no seu computador)

── Claude Code ──────────────────────────────────────────
1) Diga onde está o repositório (uma vez). Em ~/.claude/settings.json, dentro de "env":
     "VIDEOS_STUDIO_HOME": "${casa}"
2) Instale o plugin:
     claude plugin marketplace add ${casa}
     claude plugin install videos-studio@videos-studio
   Comandos novos: /videos-studio:abrir  /videos-studio:status  /videos-studio:episodio  /videos-studio:carrossel

   Só o servidor MCP, sem o plugin:
     claude mcp add videos-studio -- pnpm --silent --dir ${casa} mcp

── Claude Desktop ───────────────────────────────────────
Adicione em claude_desktop_config.json (Configurações → Desenvolvedor → Editar configuração) e reinicie o app:
${mcp}
Se o app não achar o pnpm, troque "pnpm" pelo caminho completo (rode \`which pnpm\`).

O Claude nunca aprova o plano nem renderiza o final: isso fica com você, na interface (\`pnpm ui\`).`);
  });

const est = program.command("estilo").description("Estilo de edição a partir de um vídeo de referência (mede ritmo, pausas, volume, cor; o vídeo não é copiado)");
const resumoEstilo = (p: PerfilEstilo) => {
  const m = p.medidas;
  return `${p.ativo ? "● ativo   " : "○ inativo "} ${p.id}  ${p.nome}  [${m.formato}, ${m.cortesPorMinuto} trocas/min, plano médio ${m.duracaoMediaPlano}s${m.pausasPorMinuto !== null ? `, ${m.pausasPorMinuto} pausas/min` : ""}]`;
};
est.command("medir <arquivo>").description("Mede o vídeo de referência e guarda o perfil (nasce inativo)")
  .option("--nome <texto>", "nome do estilo")
  .option("--descrever", "pede ao Claude que descreva legendas, texto na tela e enquadramento (usa o seu plano)")
  .action(async (arquivo: string, opts: { nome?: string; descrever?: boolean }) => {
    console.log("Medindo o vídeo (até 5 minutos são analisados)…");
    const p = await criarEstiloDeReferencia({ arquivo, nome: opts.nome, descrever: opts.descrever });
    console.log(resumoEstilo(p));
    const m = p.medidas;
    console.log(`  duração ${m.duracao}s · ${m.largura}x${m.altura} · ${m.fps} fps · ${m.cortes} trocas de plano (estimativa)`);
    if (m.primeiroCorte !== null) console.log(`  primeira troca em ${m.primeiroCorte}s`);
    if (m.volumeLufs !== null) console.log(`  volume ${m.volumeLufs} LUFS · silêncio ${Math.round((m.proporcaoSilencio ?? 0) * 100)}%`);
    console.log(`  brilho ${m.brilho} · saturação ${m.saturacao} · cores ${m.coresDominantes.join(" ")}`);
    if (p.descricao) for (const [k, v] of Object.entries(p.descricao)) console.log(`  ${k}: ${v}`);
    else if (opts.descrever) console.log("  ⚠ O Claude não conseguiu descrever; ficaram só as medidas.");
    if (p.custoUsd) console.log(`  custo da descrição: US$ ${p.custoUsd.toFixed(2)}`);
    console.log(`\nAtive com \`videos estilo ativar ${p.id}\`. Ele orienta o ritmo do plano de cortes e, em \`videos episodio --estilo <id>\` ou no Novo episódio, ajusta o visual daquele episódio (veja \`videos estilo visual <id>\`).`);
  });
est.command("listar").description("Lista os estilos").action(() => {
  const l = listarEstilos();
  if (!l.length) return console.log("Nenhum estilo. Crie com `videos estilo medir caminho/video.mp4`.");
  for (const p of l) console.log(resumoEstilo(p));
});
est.command("visual <id>").option("--refazer", "gera de novo, mesmo se já existir", false).description("Mostra (ou gera, com o Claude) como o estilo muda o visual: legendas, texto da tela, destaque e efeitos").action(async (id: string, o: { refazer: boolean }) => {
  const p = listarEstilos().find((x) => x.id === id);
  if (!p) throw new Error("Estilo não encontrado.");
  const visual = !o.refazer && p.visual ? p.visual : await gerarVisualDoEstilo(id);
  const nome = (i: string) => EFEITOS_PADRAO.find((e) => e.id === i)?.nome ?? i;
  const linhas = resumoDoVisual(visual, nome);
  console.log(linhas.length ? linhas.map((l) => `• ${l}`).join("\n") : "O estilo não pede mudanças visuais: valem as suas Configurações.");
  for (const m of visual.motivos) console.log(`  por quê: ${m}`);
});
est.command("aprender <id>").description("Estuda a referência: guia detalhado, receita visual e lições para a Memória (usa o Claude)").action(async (id: string) => {
  const { criarGuiaDetalhado, receitaDoEstilo, lerMemoria } = await import("@videos-studio/core");
  await criarGuiaDetalhado(id);
  console.log(`Receita visual: ${JSON.stringify(receitaDoEstilo(id))}`);
  for (const r of lerMemoria().regras.filter((r) => r.episodio === `ref:${id}`)) console.log(`  - ${r.texto}`);
});
est.command("ativar <id>").description("Ativa o estilo (só um por vez)").action((id: string) => {
  ativarEstilo(id);
  console.log(`Estilo ativo: ${id}`);
});
est.command("desativar").description("Desativa o estilo atual").action(() => {
  ativarEstilo(null);
  console.log("Nenhum estilo ativo.");
});
est.command("excluir <id>").description("Remove o perfil (o vídeo de referência não é tocado)").action((id: string) => {
  excluirEstilo(id);
  console.log(`Estilo ${id} removido.`);
});

const mem = program.command("memoria").description("Memória do editor: regras sobre o seu jeito de editar (você lê, edita e liga/desliga)");
mem.command("listar").description("Mostra as regras e as sugestões pendentes").action(() => {
  const m = lerMemoria();
  if (!m.regras.length) console.log("Nenhuma regra. Adicione com `videos memoria adicionar \"texto\"` ou aprenda de um episódio com `videos memoria aprender <slug>`.");
  for (const r of m.regras) console.log(`${r.ativa ? "●" : "○"} ${r.id}  (${r.categoria}${r.origem === "aprendida" ? `, aprendida de ${r.episodio}` : ""})  ${r.texto}`);
  if (m.sugestoes.length) {
    console.log("\nSugestões para você decidir:");
    for (const s of m.sugestoes) console.log(`  ? ${s.id}  (${s.categoria}, de ${s.episodio})  ${s.texto}\n      porque: ${s.evidencia}`);
    console.log("Aceite com `videos memoria aceitar <id>` ou recuse com `videos memoria recusar <id>`.");
  }
});
mem.command("adicionar <texto>").option("--categoria <c>", `uma de: ${CATEGORIAS.join(", ")}`).description("Escreve uma regra").action((texto: string, o: { categoria?: string }) => {
  const r = adicionarRegra({ texto, categoria: o.categoria });
  console.log(`Regra guardada (${r.id}), ligada.`);
});
mem.command("ligar <id>").action((id: string) => { editarRegra(id, { ativa: true }); console.log("Ligada."); });
mem.command("desligar <id>").action((id: string) => { editarRegra(id, { ativa: false }); console.log("Desligada."); });
mem.command("excluir <id>").action((id: string) => { excluirRegra(id); console.log("Regra excluída."); });
mem.command("aceitar <id>").option("--texto <t>", "ajusta o texto antes de guardar").description("Aceita uma sugestão: vira regra ligada").action((id: string, o: { texto?: string }) => {
  const r = aceitarSugestao(id, o.texto);
  console.log(`Aceita: ${r.texto}`);
});
mem.command("recusar <id>").action((id: string) => { recusarSugestao(id); console.log("Sugestão descartada."); });
mem.command("comparar <slug>").description("Mostra o que você mudou no plano proposto (sem usar o Claude)").action((slug: string) => {
  const ep = lerEpisodio(slug);
  const orig = planoOriginal(slug);
  if (!orig) return console.log("Não há o plano original deste episódio para comparar.");
  const r = resumirEdicoes(orig, ep.plano, () => "");
  console.log(`${r.totalEventos} mudança(s) suas no plano:`);
  for (const b of r.blocos) {
    console.log(`- ${b.nome}: ${b.duracaoAntes}s → ${b.duracaoDepois}s (${b.cortesAntes} → ${b.cortesDepois} trechos)`);
    for (const e of b.eventos) console.log(`    ${e.tipo} ${e.segundos}s`);
  }
});
mem.command("aprender <slug>").option("--forcar", "aprende mesmo sem o episódio estar aprovado").description("O Claude compara o plano dele com o seu e sugere regras (usa o seu plano, cerca de US$ 0,1)").action(async (slug: string, o: { forcar?: boolean }) => {
  console.log("Comparando o plano proposto com o seu…");
  const r = await aprenderDoEpisodio(slug, { forcar: o.forcar });
  if (!r.sugestoes.length) return console.log(r.motivo ?? "Nenhuma sugestão.");
  for (const s of r.sugestoes) console.log(`  ? ${s.id}  (${s.categoria})  ${s.texto}\n      porque: ${s.evidencia}`);
  if (r.custoUsd) console.log(`custo: US$ ${r.custoUsd.toFixed(2)}`);
  console.log("Aceite com `videos memoria aceitar <id>` ou recuse com `videos memoria recusar <id>`.");
});
mem.command("exportar").description("Imprime as regras em JSON").action(() => console.log(exportarMemoria()));
mem.command("importar <arquivo>").description("Importa regras de um JSON exportado").action((arquivo: string) => {
  console.log(`${importarMemoria(readFileSync(arquivo, "utf8"))} regra(s) importada(s).`);
});

const som = program.command("sons").description("Efeitos sonoros do episódio: sons gerados no computador ou da sua pasta Sons");
som.command("catalogo").description("Lista os sons gerados no computador").action(() => {
  for (const s of SONS_GERADOS) console.log(`${s.id.padEnd(8)} ${s.nome} — ${s.descricao}`);
});
som.command("listar <slug>").action((slug: string) => {
  const l = lerSons(slug);
  if (!l.length) return console.log("Nenhum efeito. Sugira com `videos sons sugerir <slug>` ou adicione com `videos sons adicionar`.");
  for (const c of l) console.log(`${c.id}  ${c.tempo.toFixed(2)}s  ${rotuloDaFonte(c.fonte)}  ${c.volumeDb} dB${c.motivo ? `  (${c.motivo})` : ""}`);
});
som.command("sugerir <slug>").description("Sugere um pop em cada texto na tela e um whoosh em cada troca de bloco (volume baixo)").action((slug: string) => {
  const novos = sugerirCues(lerEpisodio(slug));
  console.log(`${novos.length} efeito(s) novo(s). Aplique com \`videos sons aplicar ${slug}\`.`);
});
som.command("adicionar <slug> <tempo> <som>").option("--volume <dB>", "volume do efeito, de -40 a 0", "-20").description("Adiciona um efeito: <som> é um id do catálogo ou o caminho de um arquivo da pasta Sons").action((slug: string, tempo: string, nome: string, o: { volume: string }) => {
  const fonte = SONS_GERADOS.some((s) => s.id === nome) ? ({ tipo: "gerado", id: nome } as const) : ({ tipo: "biblioteca", caminho: nome } as const);
  const c = adicionarCue(slug, { tempo: Number(tempo), fonte, volumeDb: Number(o.volume) });
  console.log(`Efeito ${c.id} em ${c.tempo}s.`);
});
som.command("remover <slug> <id>").action((slug: string, id: string) => { removerCue(slug, id); console.log("Removido."); });
som.command("aplicar <slug>").option("--final", "aplica no vídeo final em vez da prévia").description("Mistura os efeitos no vídeo já renderizado (sem renderizar de novo)").action((slug: string, o: { final?: boolean }) => {
  const arq = join(workspacePaths().episodio(slug), o.final ? `${slug}-final.mp4` : `${slug}-previa.mp4`);
  const n = aplicarSons(slug, arq);
  console.log(n ? `Pronto: ${n} efeito(s) em ${arq}` : `Sem efeitos: o vídeo ficou sem sons extras (${arq}).`);
});

const cfg = program.command("config").description("Configurações de layout: posição da legenda e do texto da tela");
cfg.command("mostrar").description("Mostra a posição atual e avisos").action(() => {
  const e = lerEstilo();
  const t = topoDasTelas(e);
  console.log(`Legenda: ${e.legendas.posicao} (${topoDaLegenda(e)}px do topo), ${e.legendas.tamanho}px, ${e.legendas.maxPalavras} palavra(s) por vez`);
  console.log(`Texto da tela: ${e.telas.posicao} (título ${t.titulo}px, lista ${t.lista}px)`);
  for (const a of avisosDeLayout(e)) console.log(`⚠ ${a}`);
});
cfg.command("legenda <posicao>").description(`Onde fica a legenda: ${POSICOES_LEGENDA.join(", ")}`).option("--topo <px>", "distância do topo, para a posição personalizada").action((posicao: string, opts: { topo?: string }) => {
  if (!(POSICOES_LEGENDA as readonly string[]).includes(posicao)) throw new Error(`Use uma destas: ${POSICOES_LEGENDA.join(", ")}.`);
  const e = salvarEstilo({ legendas: { posicao: posicao as (typeof POSICOES_LEGENDA)[number], ...(opts.topo ? { topo: Number(opts.topo) } : {}) } });
  console.log(`Legenda em ${posicao} (${topoDaLegenda(e)}px do topo).`);
  for (const a of avisosDeLayout(e)) console.log(`⚠ ${a}`);
});
const cx = program.command("conexoes").description("Conexões com servidores MCP externos que o Claude pode usar nas etapas de texto");
cx.command("listar").description("Lista as conexões").action(() => {
  const l = listarConexoes();
  if (!l.length) return console.log("Nenhuma conexão. Adicione com `videos conexoes adicionar`.");
  for (const c of l) {
    console.log(`${c.ativa ? "●" : "○"} ${c.id}  ${c.nome}  [${c.tipo}]  etapas: ${c.etapas.join(", ") || "-"}  liberadas: ${c.permitidas.join(", ") || "nenhuma"}`);
    for (const a of avisosDaConexao(c)) console.log(`    ⚠ ${a}`);
  }
});
cx.command("adicionar <nome>").description("Cadastra (desligada). Use --comando para um programa local ou --url para um servidor https")
  .option("--comando <cmd>", "programa que inicia o servidor").option("--arg <a...>", "argumentos do comando").option("--env <kv...>", "variáveis CHAVE=valor").option("--url <url>", "endereço https do servidor").option("--header <kv...>", "cabeçalhos CHAVE=valor")
  .action((nome: string, o: { comando?: string; arg?: string[]; env?: string[]; url?: string; header?: string[] }) => {
    if (!!o.comando === !!o.url) throw new Error("Use --comando ou --url (um dos dois).");
    const c = adicionarConexao({ nome, tipo: o.comando ? "stdio" : "http", comando: o.comando, args: o.arg ?? [], env: parsearChaveValor((o.env ?? []).join("\n")), url: o.url, headers: parsearChaveValor((o.header ?? []).join("\n")) });
    console.log(`Conexão ${c.id} criada (desligada). Teste com \`videos conexoes testar ${c.id}\`.`);
  });
cx.command("testar <id>").description("Conecta e lista as ferramentas (não chama nenhuma; se for comando, ele é executado)").action(async (id: string) => {
  const c = await testarConexao(id);
  for (const d of c.descobertas) console.log(`  ${c.permitidas.includes(d.nome) ? "✓" : " "} ${d.nome}${d.descricao ? ` — ${d.descricao}` : ""}`);
  console.log(`Libere com \`videos conexoes liberar ${id} <ferramenta...>\`.`);
});
cx.command("liberar <id> <ferramentas...>").description("Define as ferramentas que o Claude pode chamar").action((id: string, f: string[]) => {
  atualizarConexao(id, { permitidas: f });
  console.log(`Liberadas: ${f.join(", ")}`);
});
cx.command("ligar <id>").description("Liga a conexão").option("--etapas <lista>", `etapas (${ETAPAS_CONEXAO.join(", ")})`, "plano").action((id: string, o: { etapas: string }) => {
  const c = atualizarConexao(id, { ativa: true, etapas: o.etapas.split(",").map((e) => e.trim()) as EtapaConexao[] });
  console.log(`Ligada: ${c.id} → ${c.etapas.join(", ")}`);
});
cx.command("desligar <id>").description("Desliga a conexão").action((id: string) => {
  atualizarConexao(id, { ativa: false });
  console.log(`Desligada: ${id}`);
});
cx.command("excluir <id>").description("Move para workspace/lixeira/conexoes/").action((id: string) => {
  excluirConexao(id);
  console.log("Conexão movida para a lixeira.");
});

const cal = program.command("calendario").description("Calendário de postagens (um lembrete seu: nada é publicado sozinho)");
cal.command("listar").description("Lista os posts por data").action(() => {
  const l = listarPosts();
  if (!l.length) return console.log("Nenhum post. Crie com `videos calendario adicionar`.");
  for (const p of l) {
    console.log(`${p.id}  ${p.quando.replace("T", " ")}  [${p.status}]  ${p.titulo}  (${p.canais.map((c) => ROTULO_CANAL[c]).join(", ")})`);
    for (const a of avisosDoPost(p, agoraLocal())) console.log(`    ⚠ ${a}`);
  }
});
cal.command("adicionar <titulo>").description("Planeja um post").requiredOption("--quando <data>", "AAAA-MM-DDTHH:mm, ex.: 2026-12-30T18:00")
  .option("--canais <lista>", `redes separadas por vírgula (${CANAIS.join(", ")})`, "instagram").option("--episodio <slug>", "episódio de vídeo").option("--carrossel <slug>", "carrossel").option("--legenda <texto>", "legenda do post", "").option("--rascunho", "guarda como rascunho em vez de agendado", false)
  .action((titulo: string, o: { quando: string; canais: string; episodio?: string; carrossel?: string; legenda: string; rascunho: boolean }) => {
    const p = adicionarPost({ titulo, quando: o.quando, canais: o.canais.split(",").map((c) => c.trim()) as Canal[], legenda: o.legenda, status: o.rascunho ? "rascunho" : "agendado", origem: o.episodio ? { tipo: "episodio", slug: o.episodio } : o.carrossel ? { tipo: "carrossel", slug: o.carrossel } : undefined });
    console.log(`Post ${p.id} planejado para ${p.quando.replace("T", " ")}.`);
  });
cal.command("postado <id>").description("Marca como postado (é só uma anotação)").action((id: string) => console.log(`Marcado: ${marcarPostado(id).titulo}`));
cal.command("excluir <id>").description("Move o post para a lixeira").action((id: string) => {
  excluirPost(id);
  console.log("Post movido para workspace/lixeira/calendario/.");
});
cal.command("ics").description("Escreve o calendário em um arquivo .ics (Google Agenda, Apple Calendário, Outlook)").option("-o, --saida <arquivo>", "arquivo", "videos-studio.ics").action((o: { saida: string }) => {
  writeFileSync(o.saida, gerarIcs(listarPosts()));
  console.log(`Escrito em ${o.saida}.`);
});

const efx = program.command("efeitos").description("Biblioteca de efeitos");
efx.command("listar").description("Lista os efeitos").option("--categoria <c>", "filtra por categoria").option("--busca <texto>", "busca por texto").action((opts: { categoria?: string; busca?: string }) => {
  for (const x of filtrarEfeitos(listarEfeitos(), { categoria: opts.categoria as CategoriaEfeito | undefined, busca: opts.busca })) {
    console.log(`${x.ativo ? "●" : "○"} ${x.id}  [${ROTULO_CATEGORIA_EFEITO[x.categoria]}]  ${x.nome}  (${x.status})${x.parametros.length ? "  " + x.parametros.map((p) => `${p.chave}=${p.valor}${p.unidade}`).join(" ") : ""}`);
  }
});

efx.command("sugerir").description("O Claude sugere efeitos vistos num estilo de referência (precisa de um estilo criado com descrição)").requiredOption("--estilo <id>", "id do estilo (veja `videos estilo listar`)").option("--modelo <m>", "modelo do Claude").action(async (opts: { estilo: string; modelo?: string }) => {
  const r = await sugerirEfeitosDoEstilo(opts.estilo, { modelo: opts.modelo });
  if (!r.sugestoes.length) console.log(r.motivo ?? "Nenhuma sugestão.");
  for (const s of r.sugestoes) console.log(`${s.id}  ${s.efeito.nome} [${ROTULO_CATEGORIA_EFEITO[s.efeito.categoria]}]\n    ${s.efeito.descricao}\n    Por quê: ${s.motivo}`);
  if (r.sugestoes.length) console.log("Aceite com `videos efeitos aceitar <id>` ou recuse com `videos efeitos recusar <id>`.");
  if (r.custoUsd) console.log(`Custo: US$ ${r.custoUsd.toFixed(2)}`);
});
efx.command("sugestoes").description("Lista as sugestões esperando sua decisão").action(() => {
  const l = listarSugestoesDeEfeito();
  if (!l.length) return console.log("Nenhuma sugestão pendente.");
  for (const s of l) console.log(`${s.id}  ${s.efeito.nome} [${ROTULO_CATEGORIA_EFEITO[s.efeito.categoria]}]  ${s.efeito.fonte ?? ""}\n    ${s.efeito.descricao}`);
});
efx.command("aceitar <id>").description("Põe a sugestão na biblioteca").action((id: string) => console.log(`Efeito na biblioteca: ${aceitarSugestaoDeEfeito(id).nome}`));
efx.command("recusar <id>").description("Descarta a sugestão").action((id: string) => {
  recusarSugestaoDeEfeito(id);
  console.log("Sugestão descartada.");
});

const sk = program.command("skills").description("Skills: guias de estilo (SKILL.md) que o Claude lê no plano de cortes, na capa e nos carrosséis");
sk.command("listar").description("Lista as skills e se estão ligadas").action(() => {
  const lista = listarSkills();
  if (!lista.length) return console.log("Nenhuma skill. Adicione com `videos skills adicionar caminho/SKILL.md`.");
  for (const s of lista) console.log(`${s.ativa ? "● ligada   " : "○ desligada"}  ${s.id}  (${s.etapas.join(", ")})  ${s.nome}${s.avisos.length ? "  ⚠" : ""}`);
});
sk.command("adicionar <arquivo>").description("Guarda um SKILL.md (nasce desligada)").option("--nome <texto>", "nome da skill").action((arquivo: string, opts: { nome?: string }) => {
  const s = adicionarSkill({ conteudo: readFileSync(arquivo, "utf8"), nome: opts.nome });
  console.log(`Skill guardada: ${s.id} (desligada). Leia o conteúdo e ligue com \`videos skills ligar ${s.id}\`.`);
  for (const a of s.avisos) console.log(`  ⚠ ${a}`);
});
sk.command("recomendadas [id]").description("Lista as skills recomendadas; com um id, baixa e guarda (desligada)").action(async (id?: string) => {
  if (id) {
    const s = await instalarRecomendada(id);
    return console.log(`Instalada (desligada): ${s.id}. Leia e ligue com \`videos skills ligar ${s.id}\`.`);
  }
  for (const r of recomendadasComEstado()) {
    console.log(`${r.instalada ? "✓" : r.instalavel ? " " : "-"} ${r.id}  [${r.tipo}]  ${r.resumo}${r.exige ? `  ⚠ precisa de: ${r.exige.join("; ")}` : ""}${r.instalavel ? "" : `  → ${r.link}`}`);
  }
});
sk.command("instalar <link>").description("Baixa skills de um link do GitHub (repositório, pasta ou SKILL.md); entram desligadas")
  .option("--todas", "instala todas as encontradas")
  .option("--skill <nome...>", "instala só as de nome (ou pasta) igual a estes")
  .action(async (link: string, opts: { todas?: boolean; skill?: string[] }) => {
    const r = await descobrirSkills(link);
    console.log(`${r.skills.length} skill(s) em ${r.repositorio}${r.incompleto ? " (lista parcial)" : ""}:`);
    for (const s of r.skills) console.log(`  - ${s.nome}  [${s.pasta || "raiz"}]${s.descricao ? `  ${s.descricao.slice(0, 80)}` : ""}${s.arquivosExtras ? `  ⚠ ${s.arquivosExtras} arquivo(s) extra(s) não baixados` : ""}`);
    const nomes = new Set((opts.skill ?? []).map((n) => n.toLowerCase()));
    const escolhidas = opts.todas || r.skills.length === 1 ? r.skills : r.skills.filter((s) => nomes.has(s.nome.toLowerCase()) || nomes.has((s.pasta.split("/").pop() ?? "").toLowerCase()));
    if (!escolhidas.length) return console.log("\nNada instalado. Use --todas ou --skill <nome> para escolher.");
    const out = await instalarSkillsDoGithub(escolhidas);
    for (const s of out.instaladas) console.log(`Instalada (desligada): ${s.id}. Ligue com \`videos skills ligar ${s.id}\`.`);
    for (const f of out.falhas) console.log(`Falhou: ${f.erro}`);
  });
const etapasOpt = (v?: string): EtapaSkill[] | undefined => {
  if (!v) return undefined;
  const l = v.split(",").map((x) => x.trim()) as EtapaSkill[];
  const ruim = l.filter((x) => !ETAPAS_SKILL.includes(x));
  if (ruim.length) throw new Error(`Etapa inválida: ${ruim.join(", ")}. Use: ${ETAPAS_SKILL.join(", ")}.`);
  return l;
};
sk.command("ligar <id>").description("Liga a skill").option("--etapas <lista>", `etapas (${ETAPAS_SKILL.join(",")}), separadas por vírgula`).action((id: string, opts: { etapas?: string }) => {
  const s = atualizarSkill(id, { ativa: true, etapas: etapasOpt(opts.etapas) });
  console.log(`Ligada: ${s.id} → ${s.etapas.join(", ")}`);
});
sk.command("desligar <id>").description("Desliga a skill").action((id: string) => {
  atualizarSkill(id, { ativa: false });
  console.log(`Desligada: ${id}`);
});
sk.command("excluir <id>").description("Move a skill para workspace/lixeira/skills/").action((id: string) => {
  excluirSkill(id);
  console.log(`Skill ${id} movida para a lixeira.`);
});

program.parseAsync().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
