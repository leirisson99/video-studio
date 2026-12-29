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
const PORTA_PREFERIDA = 3100;
const TESTE = process.env.VIDEOS_DESKTOP_TESTE; // caminho de PNG: tira print e sai

let janela = null; // BrowserWindow
let conteudo = null; // WebContentsView com a interface
let barra = null; // WebContentsView com a barra de ferramentas
const ALTURA_BARRA = 40;
let urlBase = null;
let filho = null; // processo da interface, só se fomos nós que subimos
let encerrando = false;

function pathDoUsuario() {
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
  if (await responde(PORTA_PREFERIDA)) return `http://localhost:${PORTA_PREFERIDA}`;
  const porta = await escolherPorta();
  let log = "";
  filho = spawn("pnpm", ["videos", "ui", "--porta", String(porta), "--sem-abrir"], {
    cwd: RAIZ,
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
    mostrar("Não consegui iniciar `pnpm videos ui`: " + e.message, true);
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
          { label: "Abrir pasta workspace", click: () => shell.openPath(path.join(RAIZ, "workspace")) },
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
  voltar: () => conteudo.webContents.navigationHistory.goBack(),
  avancar: () => conteudo.webContents.navigationHistory.goForward(),
  recarregar: () => conteudo.webContents.reload(),
  inicio: () => urlBase && conteudo.webContents.loadURL(urlBase),
  pasta: () => shell.openPath(path.join(RAIZ, "workspace")),
  navegador: () => urlBase && shell.openExternal(conteudo.webContents.getURL().startsWith("http") ? conteudo.webContents.getURL() : urlBase),
  cheia: () => janela.setFullScreen(!janela.isFullScreen()),
  minimizar: () => janela.minimize(),
  maximizar: () => (janela.isMaximized() ? janela.unmaximize() : janela.maximize()),
  fechar: () => janela.close(),
};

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
  conteudo = new WebContentsView();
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
  mostrar("Iniciando a interface…\nNa primeira vez pode levar ~1 minuto (compilação).");
  try {
    urlBase = await iniciarInterface();
    await wc.loadURL(urlBase);
    if (TESTE) {
      await esperar(2500);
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
