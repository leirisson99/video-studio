import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, isAbsolute, join, resolve } from "node:path";
import {
  ETAPAS, criarCarrosselNovo, avisosDoCarrossel, etapaStatus, exportarCarrossel, lerCarrossel, lerEpisodio, listarCarrosseis, listarSkills,
  planoAprovado, workspacePaths, type Formato,
} from "@videos-studio/core";

/**
 * Ferramentas do servidor MCP, separadas do transporte para poderem ser testadas.
 * De propósito NÃO existe ferramenta para aprovar o plano nem para o render final:
 * o checkpoint é decisão da pessoa, na interface (`videos ui`) ou no terminal.
 */
export interface Contexto {
  /** Pasta que contém `workspace/`. */
  raiz: string;
  /** Pasta do repositório (onde rodam `pnpm videos` e `pnpm ui`). */
  repo: string;
}

export function listarEpisodios(c: Contexto) {
  const dir = join(workspacePaths(c.raiz).raiz, "saida");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "episodio.json")))
    .map((d) => {
      try {
        return resumoDoEpisodio(d.name, c);
      } catch (e) {
        return { slug: d.name, erro: e instanceof Error ? e.message : String(e) };
      }
    });
}

export function resumoDoEpisodio(slug: string, c: Contexto) {
  const ep = lerEpisodio(slug, c.raiz);
  const etapas = Object.fromEntries(ETAPAS.map((e) => [e, etapaStatus(ep, e)]));
  const pendente = ETAPAS.find((e) => etapaStatus(ep, e) !== "concluida");
  const prontoParaAprovar = ep.etapas.plano === "concluida" && ep.etapas.previa === "concluida";
  return {
    slug,
    titulo: ep.titulo,
    etapas,
    proximaEtapa: pendente ?? null,
    planoAprovado: planoAprovado(ep),
    situacao: planoAprovado(ep)
      ? ep.etapas.render === "concluida" ? "final renderizado" : "plano aprovado, falta o render final"
      : prontoParaAprovar ? "aguardando a aprovação da pessoa (checkpoint)" : "em preparo",
    blocos: ep.plano.map((b) => ({ bloco: b.nome, pulado: b.pulado, motivo: b.motivoPulo ?? null })),
  };
}

export function listarDeCarrosseis(c: Contexto) {
  return listarCarrosseis(c.raiz).map((x) => ({ slug: x.slug, titulo: x.titulo, slides: x.slides.length, formato: x.formato }));
}

export function mostrarCarrossel(slug: string, c: Contexto) {
  const x = lerCarrossel(slug, c.raiz);
  return { slug, titulo: x.titulo, formato: x.formato, slides: x.slides, avisos: avisosDoCarrossel(x) };
}

export function exportarDoCarrossel(slug: string, c: Contexto) {
  const x = lerCarrossel(slug, c.raiz);
  const r = exportarCarrossel(x, c.raiz);
  return { png: r.png, pdf: r.pdf };
}

export async function criarDeCarrossel(e: { modo: "branco" | "rascunho"; titulo?: string; tema?: string; roteiro?: string; slides?: number; formato?: Formato }, c: Contexto) {
  const x = await criarCarrosselNovo(e, c.raiz);
  return { slug: x.slug, titulo: x.titulo, slides: x.slides.length, formato: x.formato };
}

export function skillsDoUsuario(c: Contexto) {
  return listarSkills(c.raiz).map((s) => ({ id: s.id, nome: s.nome, ligada: s.ativa, etapas: s.etapas }));
}

/* ───────── tarefas em segundo plano (episódio completo, interface) ───────── */

const dirTarefas = (c: Contexto) => join(workspacePaths(c.raiz).raiz, "tarefas-mcp");
const FIM = /__FIM__(\d+)/;

function caminhoExistente(p: string, exts: string[], rotulo: string, c: Contexto): string {
  const abs = isAbsolute(p) ? p : resolve(c.raiz, p);
  if (!existsSync(abs)) throw new Error(`${rotulo} não encontrado: ${abs}`);
  if (exts.length && !exts.includes(extname(abs).toLowerCase())) throw new Error(`${rotulo} deve ser ${exts.join(" ou ")}.`);
  return abs;
}

/** Roda `videos episodio` em segundo plano. Ele para sozinho no checkpoint; nunca aprova nem renderiza o final. */
export function iniciarEpisodio(e: { roteiro: string; bruto: string }, c: Contexto) {
  const roteiro = caminhoExistente(e.roteiro, [".md", ".txt"], "Roteiro", c);
  const bruto = caminhoExistente(e.bruto, [], "Bruto", c);
  const id = `${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}-${basename(roteiro, extname(roteiro)).replace(/[^a-z0-9]+/gi, "-").slice(0, 30)}`;
  mkdirSync(dirTarefas(c), { recursive: true });
  const log = join(dirTarefas(c), `${id}.log`);
  const fd = openSync(log, "a");
  // argumentos passados direto (sem shell): caminhos com espaços ou símbolos não viram comandos
  const filho = spawn("sh", ["-c", 'pnpm --silent videos episodio "$1" "$2"; echo "__FIM__$?"', "sh", roteiro, bruto], {
    cwd: c.repo,
    env: { ...process.env, VIDEOS_RAIZ: c.raiz },
    detached: true,
    stdio: ["ignore", fd, fd],
  });
  closeSync(fd);
  filho.unref();
  writeFileSync(join(dirTarefas(c), `${id}.pid`), String(filho.pid));
  return { id, aviso: "Roda em segundo plano e para no checkpoint. A aprovação e o render final são feitos pela pessoa." };
}

export function verTarefa(id: string, c: Contexto) {
  if (!/^[\w-]+$/.test(id)) throw new Error("Id inválido.");
  const log = join(dirTarefas(c), `${id}.log`);
  if (!existsSync(log)) throw new Error("Tarefa não encontrada.");
  const texto = readFileSync(log, "utf8");
  const fim = FIM.exec(texto);
  return {
    id,
    situacao: fim ? (fim[1] === "0" ? "terminou" : `terminou com erro (código ${fim[1]})`) : "rodando",
    ultimasLinhas: texto.replace(FIM, "").split("\n").slice(-25).join("\n"),
  };
}

export function abrirInterface(c: Contexto) {
  const filho = spawn("pnpm", ["--silent", "videos", "ui"], { cwd: c.repo, env: { ...process.env, VIDEOS_RAIZ: c.raiz }, detached: true, stdio: "ignore" });
  filho.unref();
  return { url: "http://localhost:3100", aviso: "Se a interface já estava aberta, só o navegador é aberto. Na primeira vez a preparação leva cerca de um minuto." };
}
