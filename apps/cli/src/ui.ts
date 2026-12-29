import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

export interface OpcoesUi {
  porta: number;
  dev?: boolean;
  /** Recompila a interface antes de abrir. */
  build?: boolean;
  abrir: boolean;
}

const aguardar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function respondendo(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return r.status < 500;
  } catch {
    return false;
  }
}

function portaLivre(porta: number): Promise<boolean> {
  return new Promise((ok) => {
    const s = createServer();
    s.once("error", () => ok(false));
    s.once("listening", () => s.close(() => ok(true)));
    s.listen(porta, "127.0.0.1");
  });
}

export function abrirNoNavegador(url: string) {
  const [cmd, args] =
    process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => console.log(`Abra no navegador: ${url}`)).unref();
  } catch {
    console.log(`Abra no navegador: ${url}`);
  }
}

/** Sobe a interface local (compila na primeira vez) e abre o navegador. Ctrl+C encerra. */
export async function subirInterface(raizRepo: string, opts: OpcoesUi) {
  const url = `http://localhost:${opts.porta}`;
  if (await respondendo(url)) {
    console.log(`A interface já está rodando em ${url}.`);
    if (opts.abrir) abrirNoNavegador(url);
    return;
  }
  if (!(await portaLivre(opts.porta))) throw new Error(`A porta ${opts.porta} está ocupada por outro programa. Use --porta <número>.`);

  const web = join(raizRepo, "apps", "web");
  const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const env = { ...process.env, VIDEOS_RAIZ: process.cwd() };
  const next = (args: string[]) => ["--filter", "@videos-studio/web", "exec", "next", ...args];

  if (!opts.dev && (opts.build || !existsSync(join(web, ".next", "BUILD_ID")))) {
    console.log("Preparando a interface (só na primeira vez, leva cerca de um minuto)…");
    const b = spawnSync(pnpm, next(["build", "--webpack"]), { cwd: raizRepo, env, stdio: "inherit", shell: process.platform === "win32" });
    if (b.status !== 0) throw new Error("Não foi possível preparar a interface. Rode `pnpm install` e tente de novo.");
  }

  console.log(opts.dev ? "Iniciando a interface em modo de desenvolvimento…" : "Iniciando a interface…");
  const filho = spawn(pnpm, next([opts.dev ? "dev" : "start", ...(opts.dev ? ["--webpack"] : []), "-p", String(opts.porta)]), {
    cwd: raizRepo,
    env,
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  let encerrado = false;
  filho.on("exit", (code) => {
    encerrado = true;
    if (code) console.error(`A interface parou (código ${code}).`);
    process.exit(code ?? 0);
  });
  const parar = () => {
    if (!encerrado) filho.kill("SIGTERM");
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on("SIGINT", parar);
  process.on("SIGTERM", parar);

  for (let i = 0; i < 120 && !encerrado; i++) {
    if (await respondendo(url)) {
      console.log(`Interface pronta: ${url}\nPressione Ctrl+C para encerrar.`);
      if (opts.abrir) abrirNoNavegador(url);
      return; // o processo continua vivo enquanto o filho roda
    }
    await aguardar(1000);
  }
  parar();
  throw new Error("A interface não respondeu em 2 minutos.");
}
