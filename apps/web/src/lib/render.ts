import { spawn } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lerEpisodio, planoAprovado, salvarEpisodio } from "@videos-studio/core";
import { paths, RAIZ } from "./workspace";

export interface StatusRender {
  rodando: boolean;
  concluido: boolean;
  erro: boolean;
  log: string;
}

const arquivos = (slug: string) => {
  const dir = paths().episodio(slug);
  return { pid: join(dir, "render.pid"), log: join(dir, "render.log"), final: join(dir, `${slug}-final.mp4`) };
};

function vivo(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function statusRender(slug: string): StatusRender {
  const a = arquivos(slug);
  const pid = existsSync(a.pid) ? Number(readFileSync(a.pid, "utf8")) : 0;
  const rodando = pid > 0 && vivo(pid);
  const ep = lerEpisodio(slug, RAIZ);
  // o processo acabou sem concluir a etapa: marca como erro para a tela não ficar presa em "renderizando"
  if (!rodando && ep.etapas.render === "em_andamento") {
    ep.etapas.render = existsSync(a.final) && statSync(a.final).size > 0 ? "concluida" : "erro";
    salvarEpisodio(ep, RAIZ);
  }
  const atual = lerEpisodio(slug, RAIZ);
  const log = existsSync(a.log) ? readFileSync(a.log, "utf8").split("\n").slice(-12).join("\n") : "";
  return { rodando, concluido: atual.etapas.render === "concluida", erro: atual.etapas.render === "erro", log };
}

/** Dispara `videos renderizar` + `videos relatorio` em segundo plano. Só com o plano aprovado. */
export function iniciarRender(slug: string) {
  const ep = lerEpisodio(slug, RAIZ);
  if (!planoAprovado(ep)) throw new Error("O render final exige o plano aprovado.");
  if (statusRender(slug).rodando) return;
  const a = arquivos(slug);
  rmSync(a.log, { force: true });
  const fd = openSync(a.log, "a");
  const filho = spawn(`pnpm videos renderizar ${slug} && pnpm videos relatorio ${slug}`, {
    cwd: RAIZ,
    shell: true,
    detached: true,
    stdio: ["ignore", fd, fd],
  });
  closeSync(fd);
  filho.unref();
  writeFileSync(a.pid, String(filho.pid));
  ep.etapas.render = "em_andamento";
  salvarEpisodio(ep, RAIZ);
}
