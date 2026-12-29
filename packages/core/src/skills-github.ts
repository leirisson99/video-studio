import { adicionarSkill } from "./skills.js";
import { lerSkillMarkdown, MAX_SKILL_CHARS, type Skill } from "./skills-meta.js";

/**
 * Instalar skills por link do GitHub. O sistema baixa o SKILL.md (só o texto) de repositórios públicos:
 * só os endereços github.com, api.github.com e raw.githubusercontent.com são acessados.
 * As skills chegam desligadas; a pessoa lê e liga na tela de Skills.
 */

export type Busca = typeof fetch;
const UA = "Mozilla/5.0 (compatible; videos-studio-skills)";
const MAX_SKILLS = 100;
const MAX_NOMES = 40;

export interface LinkGithub {
  dono: string;
  repo: string;
  ref?: string;
  /** pasta ou arquivo dentro do repositório */
  caminho: string;
  /** link direto para um arquivo .md */
  arquivoRaw?: string;
}

const PARTE = /^[A-Za-z0-9._-]+$/;

export function interpretarLinkGithub(texto: string): LinkGithub {
  let u: URL;
  try {
    u = new URL(texto.trim());
  } catch {
    throw new Error("Cole um link do GitHub (https://github.com/dono/repositorio).");
  }
  if (u.protocol !== "https:") throw new Error("Use um link https do GitHub.");
  const partes = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (partes.some((p) => p === ".." || p === ".")) throw new Error("Link inválido.");
  if (u.hostname === "raw.githubusercontent.com") {
    const [dono, repo, ref, ...resto] = partes;
    if (!dono || !repo || !ref || !resto.length || !PARTE.test(dono) || !PARTE.test(repo)) throw new Error("Link raw inválido.");
    return { dono, repo, ref, caminho: resto.join("/"), arquivoRaw: u.href };
  }
  if (u.hostname !== "github.com" && u.hostname !== "www.github.com") throw new Error("Só aceito links do github.com.");
  const [dono, repo0, tipo, ref, ...resto] = partes;
  const repo = repo0?.replace(/\.git$/, "");
  if (!dono || !repo || !PARTE.test(dono) || !PARTE.test(repo)) throw new Error("Link inválido: faltam o dono e o repositório.");
  if (!tipo) return { dono, repo, caminho: "" };
  if ((tipo === "tree" || tipo === "blob") && ref) {
    const caminho = resto.join("/");
    if (tipo === "blob") return { dono, repo, ref, caminho, arquivoRaw: `https://raw.githubusercontent.com/${dono}/${repo}/${ref}/${caminho}` };
    return { dono, repo, ref, caminho };
  }
  throw new Error("Use o link do repositório, de uma pasta (tree) ou de um arquivo SKILL.md (blob).");
}

export interface SkillNoGithub {
  /** pasta da skill no repositório ("" = raiz) */
  pasta: string;
  rawUrl: string;
  nome: string;
  descricao: string;
  /** outros arquivos na pasta da skill (scripts, referências) que NÃO são baixados */
  arquivosExtras: number;
}
export interface ResultadoBusca {
  repositorio: string;
  skills: SkillNoGithub[];
  /** a lista do GitHub veio cortada (repositório enorme) */
  incompleto: boolean;
}

async function pegar(url: string, busca: Busca, tipo: "json" | "texto", maxChars = 2_000_000) {
  const r = await busca(url, { headers: { "User-Agent": UA, Accept: tipo === "json" ? "application/vnd.github+json" : "text/plain" }, redirect: "error", signal: AbortSignal.timeout(12_000) });
  if (r.status === 404) throw new Error("Não encontrei isso no GitHub. O repositório é público e o link está certo?");
  if (r.status === 403 || r.status === 429) throw new Error("O GitHub limitou as consultas por agora (cerca de 60 por hora sem login). Tente de novo mais tarde.");
  if (!r.ok) throw new Error(`O GitHub respondeu ${r.status}.`);
  const texto = await r.text();
  if (texto.length > maxChars) throw new Error("Arquivo grande demais.");
  return tipo === "json" ? JSON.parse(texto) : texto;
}

const rawDe = (l: LinkGithub, ref: string, caminho: string) => `https://raw.githubusercontent.com/${l.dono}/${l.repo}/${ref}/${caminho.split("/").map(encodeURIComponent).join("/")}`;

/** Procura os SKILL.md do link (repositório, pasta ou arquivo) e lê nome e descrição de cada um. */
export async function descobrirSkills(link: string, busca: Busca = fetch): Promise<ResultadoBusca> {
  const l = interpretarLinkGithub(link);
  const repositorio = `${l.dono}/${l.repo}`;

  if (l.arquivoRaw) {
    if (!/\.md$/i.test(l.caminho)) throw new Error("O arquivo precisa ser um .md (SKILL.md).");
    const texto = (await pegar(l.arquivoRaw, busca, "texto", MAX_SKILL_CHARS)) as string;
    const info = lerSkillMarkdown(texto);
    const pasta = l.caminho.split("/").slice(0, -1).join("/");
    return { repositorio, incompleto: false, skills: [{ pasta, rawUrl: l.arquivoRaw, nome: info.nome ?? l.caminho, descricao: info.descricao ?? "", arquivosExtras: 0 }] };
  }

  const ref = l.ref ?? ((await pegar(`https://api.github.com/repos/${l.dono}/${l.repo}`, busca, "json")) as { default_branch: string }).default_branch;
  const arvore = (await pegar(`https://api.github.com/repos/${l.dono}/${l.repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`, busca, "json", 20_000_000)) as {
    tree: { path: string; type: string }[];
    truncated?: boolean;
  };
  const prefixo = l.caminho ? l.caminho.replace(/\/$/, "") + "/" : "";
  const arquivos = arvore.tree.filter((t) => t.type === "blob" && (prefixo === "" || t.path.startsWith(prefixo)));
  const skillMd = arquivos.filter((t) => /(^|\/)SKILL\.md$/.test(t.path)).slice(0, MAX_SKILLS);
  if (!skillMd.length) throw new Error("Não encontrei nenhum SKILL.md nesse link.");

  const skills: SkillNoGithub[] = [];
  let i = 0;
  const trabalhador = async () => {
    while (i < skillMd.length) {
      const t = skillMd[i++];
      const pasta = t.path.split("/").slice(0, -1).join("/");
      const extras = arquivos.filter((a) => a.path !== t.path && (pasta === "" ? true : a.path.startsWith(pasta + "/"))).length;
      let nome = pasta.split("/").pop() || l.repo;
      let descricao = "";
      if (i <= MAX_NOMES) {
        try {
          const info = lerSkillMarkdown((await pegar(rawDe(l, ref, t.path), busca, "texto", MAX_SKILL_CHARS * 2)) as string);
          nome = info.nome ?? nome;
          descricao = info.descricao ?? "";
        } catch {
          /* fica com o nome da pasta */
        }
      }
      skills.push({ pasta, rawUrl: rawDe(l, ref, t.path), nome, descricao, arquivosExtras: pasta === "" ? 0 : extras });
    }
  };
  await Promise.all(Array.from({ length: 6 }, trabalhador));
  skills.sort((a, b) => a.pasta.localeCompare(b.pasta));
  return { repositorio, skills, incompleto: Boolean(arvore.truncated) || skillMd.length >= MAX_SKILLS };
}

const RAW_OK = /^https:\/\/raw\.githubusercontent\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/[^?#]+\.md$/;

/** Baixa os SKILL.md escolhidos e guarda cada um (desligada). Só aceita endereços que a busca devolveu (raw.githubusercontent.com). */
export async function instalarSkillsDoGithub(
  escolhidas: { rawUrl: string; arquivosExtras?: number }[],
  raiz = process.cwd(),
  busca: Busca = fetch,
): Promise<{ instaladas: Skill[]; falhas: { rawUrl: string; erro: string }[] }> {
  const instaladas: Skill[] = [];
  const falhas: { rawUrl: string; erro: string }[] = [];
  for (const e of escolhidas.slice(0, MAX_SKILLS)) {
    try {
      if (!RAW_OK.test(e.rawUrl) || e.rawUrl.includes("..")) throw new Error("Endereço não permitido.");
      const texto = (await pegar(e.rawUrl, busca, "texto", MAX_SKILL_CHARS * 2)) as string;
      const extra = e.arquivosExtras ? [`Veio de uma pasta com ${e.arquivosExtras} outro(s) arquivo(s) (scripts ou referências) que não foram baixados. Só o texto do SKILL.md é usado.`] : [];
      instaladas.push(adicionarSkill({ conteudo: texto, origem: e.rawUrl, avisos: extra }, raiz));
    } catch (err) {
      falhas.push({ rawUrl: e.rawUrl, erro: err instanceof Error ? err.message : String(err) });
    }
  }
  return { instaladas, falhas };
}
