import { spawn } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paths, RAIZ } from "./workspace";

export interface StatusTarefa { rodando: boolean; concluida: boolean; erro: boolean; log: string }

const arq = (slug: string, nome: string) => ({ pid: join(paths().episodio(slug), `${nome}.pid`), log: join(paths().episodio(slug), `${nome}.log`) });
const FIM = /__FIM__(\d+)/;

function vivo(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function statusTarefa(slug: string, nome: string): StatusTarefa {
  const a = arq(slug, nome);
  const pid = existsSync(a.pid) ? Number(readFileSync(a.pid, "utf8")) : 0;
  const bruto = existsSync(a.log) ? readFileSync(a.log, "utf8") : "";
  const fim = FIM.exec(bruto);
  const rodando = !fim && pid > 0 && vivo(pid);
  return {
    rodando,
    concluida: fim?.[1] === "0",
    erro: !rodando && (fim ? fim[1] !== "0" : bruto.length > 0),
    log: bruto.replace(FIM, "").split("\n").slice(-12).join("\n"),
  };
}

/** Roda comandos do CLI em sequência, em segundo plano; o log termina com um marcador com o código de saída. */
export function iniciarTarefa(slug: string, nome: string, comandos: string[]) {
  if (statusTarefa(slug, nome).rodando) return;
  const a = arq(slug, nome);
  rmSync(a.log, { force: true });
  const fd = openSync(a.log, "a");
  const filho = spawn(`${comandos.join(" && ")}; echo "__FIM__$?"`, { cwd: RAIZ, shell: true, detached: true, stdio: ["ignore", fd, fd] });
  closeSync(fd);
  filho.unref();
  writeFileSync(a.pid, String(filho.pid));
}
