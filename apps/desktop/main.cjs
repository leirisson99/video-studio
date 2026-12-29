// App desktop do Videos Studio: abre a interface web numa janela própria.
// Sobe `pnpm videos ui` (ou reaproveita uma interface já aberta) e encerra tudo ao sair.
const { app, BrowserWindow, WebContentsView, Menu, shell, ipcMain, dialog } = require("electron");
const { spawn, execFileSync } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");

let RAIZ = path.resolve(__dirname, "..", "..");

// Uma pasta é o repositório se tiver o CLI e o package.json raiz.
const ehRepo = (p) => !!p && fs.existsSync(path.join(p, "apps", "cli")) && fs.existsSync(path.join(p, "package.json"));
const ARQ_CONFIG = () => path.join(app.getPath("userData"), "repo.json");

// Quando instalado (.deb), o app não mora dentro do repositório: acha a pasta por variável,
// configuração salva, locais comuns ou pergunta uma vez.
async function resolverRaiz() {
  if (ehRepo(RAIZ)) return true;
  const home = require("node:os").homedir();
  const candidatos = [process.env.VIDEOS_STUDIO_HOME];
  try { candidatos.push(JSON.parse(fs.readFileSync(ARQ_CONFIG(), "utf8")).raiz); } catch {}
  candidatos.push(...["Documents/github/video-studio", "video-studio", "Documents/video-studio", "github/video-studio"].map((r) => path.join(home, r)));
  const achou = candidatos.find(ehRepo);
  if (achou) { RAIZ = achou; return true; }
  for (;;) {
    const r = await dialog.showOpenDialog({
      title: "Onde está a pasta do repositório video-studio?",
      message: "Selecione a pasta clonada do video-studio (a que tem apps/ e package.json).",
      properties: ["openDirectory"],
    });
    if (r.canceled || !r.filePaths[0]) return false;
    if (ehRepo(r.filePaths[0])) {
      RAIZ = r.filePaths[0];
      fs.mkdirSync(path.dirname(ARQ_CONFIG()), { recursive: true });
      fs.writeFileSync(ARQ_CONFIG(), JSON.stringify({ raiz: RAIZ }));
      return true;
    }
    dialog.showErrorBox("Pasta inválida", "Essa pasta não parece o repositório video-studio. Tente de novo.");
  }
}

// ---- Projetos: cada um é uma pasta com workspace/ (episódios, estilos, memória…) ----
const PASTA_PROJETOS = () => path.join(require("node:os").homedir(), "VideosStudio");
const ARQ_PROJETOS = () => path.join(app.getPath("userData"), "projetos.json");
let PROJ = null; // projeto aberto

const lerLista = () => { try { return JSON.parse(fs.readFileSync(ARQ_PROJETOS(), "utf8")).projetos || []; } catch { return []; } };
const salvarLista = (l) => { fs.mkdirSync(path.dirname(ARQ_PROJETOS()), { recursive: true }); fs.writeFileSync(ARQ_PROJETOS(), JSON.stringify({ projetos: l }, null, 2)); };
const ehProjeto = (p) => !!p && fs.existsSync(path.join(p, "workspace"));
const slugDe = (n) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function listaDeProjetos() {
  let l = lerLista().filter((p) => fs.existsSync(p.pasta));
  // Pastas já existentes em ~/VideosStudio entram sozinhas; o workspace antigo dentro do repositório também.
  const achados = [];
  try { for (const d of fs.readdirSync(PASTA_PROJETOS())) achados.push(path.join(PASTA_PROJETOS(), d)); } catch {}
  achados.push(RAIZ);
  for (const pasta of achados) {
    if (ehProjeto(pasta) && !l.some((p) => p.pasta === pasta)) l.push({ nome: pasta === RAIZ ? "Workspace do repositório" : path.basename(pasta), pasta });
  }
  return l;
}

function contarEpisodios(pasta) {
  try { return fs.readdirSync(path.join(pasta, "workspace", "saida")).filter((s) => fs.existsSync(path.join(pasta, "workspace", "saida", s, "episodio.json"))).length; } catch { return 0; }
}

function nomeDoPerfil() {
  for (const p of [...lerLista().map((x) => x.pasta), RAIZ]) {
    try { const n = JSON.parse(fs.readFileSync(path.join(p, "workspace", "perfil.json"), "utf8")).nome; if (n) return n; } catch {}
  }
  return require("node:os").userInfo().username;
}

// Atalho `pnpm videos` dentro do projeto: aponta para o CLI do repositório.
const comandoDoCli = () => `node ${JSON.stringify(path.join(RAIZ, "node_modules", "tsx", "dist", "cli.mjs"))} ${JSON.stringify(path.join(RAIZ, "apps", "cli", "src", "index.ts"))}`;

function escreverAtalho(pasta) {
  fs.writeFileSync(path.join(pasta, "package.json"), JSON.stringify({ name: slugDe(path.basename(pasta)) || "projeto", private: true, scripts: { videos: comandoDoCli() } }, null, 2) + "\n");
}

function criarProjeto(nome) {
  nome = String(nome || "").trim();
  const slug = slugDe(nome);
  if (!slug) return { erro: "Digite um nome para o projeto." };
  const pasta = path.join(PASTA_PROJETOS(), slug);
  if (fs.existsSync(pasta)) return { erro: `Já existe uma pasta ${pasta}. Escolha outro nome.` };
  fs.mkdirSync(pasta, { recursive: true });
  escreverAtalho(pasta);
  try {
    execFileSync("node", [path.join(RAIZ, "node_modules", "tsx", "dist", "cli.mjs"), path.join(RAIZ, "apps", "cli", "src", "index.ts"), "setup", "--nome", nomeDoPerfil()], {
      cwd: pasta, env: { ...process.env, PATH: pathDoUsuario() }, timeout: 60000, stdio: "pipe",
    });
  } catch (e) {
    return { erro: "Não consegui preparar o projeto: " + String((e.stderr || e.message || e)).slice(0, 300) };
  }
  const l = lerLista().filter((p) => p.pasta !== pasta);
  l.push({ nome, pasta });
  salvarLista(l);
  return { pasta };
}

function registrarUso(pasta) {
  const l = lerLista();
  const i = l.findIndex((p) => p.pasta === pasta);
  const base = listaDeProjetos().find((p) => p.pasta === pasta) || { nome: path.basename(pasta), pasta };
  const item = { ...(i >= 0 ? l[i] : base), usado: Date.now() };
  if (i >= 0) l[i] = item; else l.push(item);
  salvarLista(l);
}
const PORTA_PREFERIDA = 3100;
const TESTE = process.env.VIDEOS_DESKTOP_TESTE; // caminho de PNG: tira print e sai

let janela = null; // BrowserWindow
let conteudo = null; // WebContentsView com a interface
let barra = null; // WebContentsView com a barra de ferramentas
const ALTURA_BARRA = 40;
let urlBase = null;
let filho = null; // processo da interface, só se fomos nós que subimos
let encerrando = false;

let PATH_CACHE = null;
function pathDoUsuario() {
  if (PATH_CACHE) return PATH_CACHE;
  return (PATH_CACHE = pathDoUsuarioSemCache());
}
function pathDoUsuarioSemCache() {
  // Apps gráficos nem sempre herdam o PATH do terminal (nvm, pnpm…).
  try {
    const shellDoUsuario = process.env.SHELL || "/bin/bash";
    const out = execFileSync(shellDoUsuario, ["-ilc", 'echo "__P__$PATH"'], {
      encoding: "utf8",
      timeout: 5000,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const linha = out.split("\n").find((l) => l.includes("__P__"));
    if (linha) return linha.slice(linha.indexOf("__P__") + 5).trim();
  } catch {}
  return process.env.PATH || "";
}

function responde(porta) {
  return new Promise((ok) => {
    const req = http.get({ host: "127.0.0.1", port: porta, path: "/", timeout: 1500 }, (res) => {
      res.resume();
      ok(true);
    });
    req.on("error", () => ok(false));
    req.on("timeout", () => {
      req.destroy();
      ok(false);
    });
  });
}

function portaLivre(porta) {
  return new Promise((ok) => {
    const s = net.createServer();
    s.once("error", () => ok(false));
    s.once("listening", () => s.close(() => ok(true)));
    s.listen(porta, "127.0.0.1");
  });
}

async function escolherPorta() {
  for (let p = PORTA_PREFERIDA; p < PORTA_PREFERIDA + 20; p++) {
    if (await portaLivre(p)) return p;
  }
  return PORTA_PREFERIDA;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const SPLASH = (msg, erro) =>
  "data:text/html;charset=utf-8," +
  encodeURIComponent(`<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0b0b0f;color:#e8e8ee;font:16px system-ui,sans-serif;text-align:center">
<div><div style="font-size:22px;font-weight:700;margin-bottom:10px">Videos Studio</div>
<div style="opacity:.75;max-width:520px;white-space:pre-wrap;${erro ? "color:#ff8a8a" : ""}">${msg}</div></div>`);

function mostrar(msg, erro = false) {
  if (conteudo && !conteudo.webContents.isDestroyed()) conteudo.webContents.loadURL(SPLASH(msg, erro));
}

function parar() {
  if (!filho || filho.killed) return;
  try {
    process.kill(-filho.pid, "SIGTERM"); // grupo inteiro (pnpm → node → next)
  } catch {}
  filho = null;
}

async function iniciarInterface() {
  const porta = await escolherPorta();
  let log = "";
  filho = spawn("node", [path.join(RAIZ, "node_modules", "tsx", "dist", "cli.mjs"), path.join(RAIZ, "apps", "cli", "src", "index.ts"), "ui", "--porta", String(porta), "--sem-abrir"], {
    cwd: PROJ,
    detached: true,
    env: { ...process.env, PATH: pathDoUsuario() },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const guarda = (d) => (log = (log + d).slice(-1500));
  filho.stdout.on("data", guarda);
  filho.stderr.on("data", guarda);
  let saiu = false;
  filho.on("exit", () => {
    saiu = true;
    if (!encerrando) mostrar("A interface foi encerrada.\n\n" + log, true);
  });
  filho.on("error", (e) => {
    saiu = true;
    mostrar("Não consegui iniciar a interface: " + e.message, true);
  });
  const inicio = Date.now();
  while (!saiu && Date.now() - inicio < 240000) {
    if (await responde(porta)) return `http://localhost:${porta}`;
    await esperar(700);
  }
  throw new Error(saiu ? "A interface não subiu.\n\n" + log : "Tempo esgotado esperando a interface.");
}

function menu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Videos Studio",
        submenu: [
          { label: "Trocar de projeto", accelerator: "CmdOrCtrl+P", click: () => ACOES.projetos() },
          { label: "Abrir pasta workspace", click: () => shell.openPath(path.join(PROJ || RAIZ, "workspace")) },
          { label: "Abrir no navegador", click: () => urlBase && shell.openExternal(urlBase) },
          { type: "separator" },
          { label: "Recarregar", accelerator: "CmdOrCtrl+R", click: () => conteudo && conteudo.webContents.reload() },
          { label: "Ferramentas do desenvolvedor", accelerator: "F12", click: () => conteudo && conteudo.webContents.toggleDevTools() },
          { label: "Tela cheia", accelerator: "F11", click: () => janela && janela.setFullScreen(!janela.isFullScreen()) },
          { type: "separator" },
          { role: "quit", label: "Sair" },
        ],
      },
      { role: "editMenu", label: "Editar" },
    ]),
  );
}

function ajustar() {
  if (!janela || janela.isDestroyed()) return;
  const [w, h] = janela.getContentSize();
  const alturaBarra = janela.isFullScreen() ? 0 : ALTURA_BARRA;
  barra.setBounds({ x: 0, y: 0, width: w, height: alturaBarra });
  conteudo.setBounds({ x: 0, y: alturaBarra, width: w, height: Math.max(0, h - alturaBarra) });
}

function estadoDaBarra() {
  if (!barra || barra.webContents.isDestroyed()) return;
  const nav = conteudo.webContents.navigationHistory;
  const pagina = conteudo.webContents.getTitle();
  barra.webContents.send("barra:estado", {
    podeVoltar: nav.canGoBack() && !conteudo.webContents.getURL().startsWith("data:"),
    podeAvancar: nav.canGoForward(),
    titulo: pagina && pagina !== "Videos Studio" ? pagina : "",
    maximizada: janela.isMaximized(),
  });
}

const ACOES = {
  projetos: () => telaDeProjetos(),
  voltar: () => conteudo.webContents.navigationHistory.goBack(),
  avancar: () => conteudo.webContents.navigationHistory.goForward(),
  recarregar: () => conteudo.webContents.reload(),
  inicio: () => urlBase && conteudo.webContents.loadURL(urlBase),
  pasta: () => shell.openPath(path.join(PROJ || RAIZ, "workspace")),
  navegador: () => urlBase && shell.openExternal(conteudo.webContents.getURL().startsWith("http") ? conteudo.webContents.getURL() : urlBase),
  cheia: () => janela.setFullScreen(!janela.isFullScreen()),
  minimizar: () => janela.minimize(),
  maximizar: () => (janela.isMaximized() ? janela.unmaximize() : janela.maximize()),
  fechar: () => janela.close(),
};

async function telaDeProjetos() {
  tentativa++;
  parar();
  urlBase = null;
  await conteudo.webContents.loadFile(path.join(__dirname, "projetos.html"));
}

let tentativa = 0;
async function abrirProjeto(pasta) {
  const minha = ++tentativa;
  parar();
  PROJ = pasta;
  registrarUso(pasta);
  mostrar("Abrindo " + path.basename(pasta) + "…\nNa primeira vez pode levar ~1 minuto (compilação).");
  try {
    const url = await iniciarInterface();
    if (minha !== tentativa) return; // o usuário voltou para a lista no meio do caminho
    urlBase = url;
    await conteudo.webContents.loadURL(url);
  } catch (e) {
    if (minha === tentativa) mostrar(String(e.message || e), true);
  }
}

async function abrir() {
  if (!(await resolverRaiz())) return app.quit();
  menu();
  janela = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#0b0b0f",
    title: "Videos Studio",
    frame: false,
    show: true,
  });
  barra = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload.cjs"), sandbox: true } });
  conteudo = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "preload.cjs"), sandbox: true } });
  janela.contentView.addChildView(conteudo);
  janela.contentView.addChildView(barra);
  barra.webContents.loadFile(path.join(__dirname, "barra.html"));
  ajustar();
  for (const ev of ["resize", "maximize", "unmaximize", "enter-full-screen", "leave-full-screen"]) janela.on(ev, () => { ajustar(); estadoDaBarra(); });
  ipcMain.on("barra:acao", (_e, nome) => ACOES[nome] && ACOES[nome]());
  const wc = conteudo.webContents;
  for (const ev of ["did-navigate", "did-navigate-in-page", "page-title-updated", "did-finish-load"]) wc.on(ev, estadoDaBarra);
  barra.webContents.on("did-finish-load", estadoDaBarra);
  wc.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // Só a tela local de projetos (file://) pode chamar estes comandos.
  const daTelaLocal = (e) => e.senderFrame && e.senderFrame.url.startsWith("file://");
  ipcMain.handle("projetos:listar", (e) => (daTelaLocal(e) ? listaDeProjetos().map((p) => ({ ...p, episodios: contarEpisodios(p.pasta) })).sort((a, b) => (b.usado || 0) - (a.usado || 0)) : []));
  ipcMain.handle("projetos:criar", (e, nome) => (daTelaLocal(e) ? criarProjeto(nome) : { erro: "negado" }));
  ipcMain.handle("projetos:abrir", (e, pasta) => { if (daTelaLocal(e) && listaDeProjetos().some((p) => p.pasta === pasta)) abrirProjeto(pasta); });
  ipcMain.handle("projetos:pasta", (e, pasta) => { if (daTelaLocal(e) && listaDeProjetos().some((p) => p.pasta === pasta)) shell.openPath(pasta); });
  ipcMain.handle("projetos:remover", (e, pasta) => {
    if (!daTelaLocal(e)) return;
    // Só tira da lista; nenhum arquivo é apagado. Pastas achadas sozinhas voltam na próxima abertura.
    salvarLista(lerLista().filter((p) => p.pasta !== pasta));
  });
  ipcMain.handle("projetos:adicionar", async (e) => {
    if (!daTelaLocal(e)) return null;
    const r = await dialog.showOpenDialog(janela, { title: "Escolha a pasta de um projeto existente (com workspace/)", properties: ["openDirectory"] });
    if (r.canceled || !r.filePaths[0]) return null;
    const pasta = r.filePaths[0];
    if (!ehProjeto(pasta)) return { erro: "Essa pasta não tem um workspace/. Use 'Criar projeto' para começar um novo." };
    if (!fs.existsSync(path.join(pasta, "package.json"))) escreverAtalho(pasta);
    salvarLista([...lerLista().filter((p) => p.pasta !== pasta), { nome: path.basename(pasta), pasta }]);
    return null;
  });

  const deServidorLocal = (e) => !!e.senderFrame && /^http:\/\/(localhost|127\.0\.0\.1):\d+\//.test(e.senderFrame.url);
  let ultimaPasta = require("node:os").homedir();
  ipcMain.handle("desktop:escolher", async (e, tipo) => {
    if (!deServidorLocal(e)) return null;
    const cfg = {
      roteiro: { title: "Escolha o roteiro", properties: ["openFile"], filters: [{ name: "Roteiro (.md, .txt)", extensions: ["md", "txt"] }, { name: "Todos", extensions: ["*"] }] },
      video: { title: "Escolha o vídeo bruto", properties: ["openFile"], filters: [{ name: "Vídeo", extensions: ["mp4", "mov", "webm", "mkv"] }, { name: "Todos", extensions: ["*"] }] },
      pasta: { title: "Escolha a pasta com os takes", properties: ["openDirectory"] },
    }[tipo];
    if (!cfg) return null;
    const r = await dialog.showOpenDialog(janela, { ...cfg, defaultPath: ultimaPasta });
    if (r.canceled || !r.filePaths[0]) return null;
    ultimaPasta = tipo === "pasta" ? r.filePaths[0] : path.dirname(r.filePaths[0]);
    return r.filePaths[0];
  });

  let idTeste = process.env.VIDEOS_DESKTOP_PROJETO;
  if (process.env.VIDEOS_DESKTOP_CRIAR) {
    const r = criarProjeto(process.env.VIDEOS_DESKTOP_CRIAR);
    if (r.erro) throw new Error(r.erro);
    idTeste = r.pasta;
  }
  try {
    if (idTeste) await abrirProjeto(idTeste);
    else await telaDeProjetos();
    if (TESTE) {
      if (idTeste && process.env.VIDEOS_DESKTOP_ROTA && urlBase) await wc.loadURL(urlBase + process.env.VIDEOS_DESKTOP_ROTA);
      await esperar(idTeste ? 2500 : 1200);
      for (let q = 1; q <= Number(process.env.VIDEOS_DESKTOP_QUADROS || 0); q++) { fs.writeFileSync(`${TESTE}.q${q}.png`, (await wc.capturePage()).toPNG()); await esperar(Number(process.env.VIDEOS_DESKTOP_INTERVALO || 700)); }
      fs.writeFileSync(TESTE, (await wc.capturePage()).toPNG());
      fs.writeFileSync(TESTE + ".barra.png", (await barra.webContents.capturePage()).toPNG());
      app.quit();
    }
  } catch (e) {
    mostrar(String(e.message || e), true);
    if (TESTE) {
      fs.writeFileSync(TESTE + ".erro.txt", String(e.message || e));
      app.quit();
    }
  }
}

for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(sig, () => { encerrando = true; parar(); app.exit(0); });

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (janela) {
      if (janela.isMinimized()) janela.restore();
      janela.focus();
    }
  });
  app.whenReady().then(abrir);
  app.on("before-quit", () => {
    encerrando = true;
    parar();
  });
  app.on("window-all-closed", () => app.quit());
}
