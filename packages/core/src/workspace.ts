import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { EpisodioSchema, PerfilSchema, type Episodio, type Perfil } from "./schemas.js";

export const SUBPASTAS = ["bruto", "broll", "referencias", "imagens", "series", "saida", "carrosseis", "sons"] as const;

export function workspacePaths(raiz = process.cwd()) {
  const ws = resolve(raiz, "workspace");
  return {
    raiz: ws,
    perfil: join(ws, "perfil.json"),
    episodio: (slug: string) => join(ws, "saida", slug),
    manifesto: (slug: string) => join(ws, "saida", slug, "episodio.json"),
  };
}

export function criarWorkspace(raiz = process.cwd()) {
  const p = workspacePaths(raiz);
  for (const s of SUBPASTAS) mkdirSync(join(p.raiz, s), { recursive: true });
  return p;
}

export function salvarPerfil(perfil: Perfil, raiz = process.cwd()) {
  const p = criarWorkspace(raiz);
  writeFileSync(p.perfil, JSON.stringify(PerfilSchema.parse(perfil), null, 2) + "\n");
  return p.perfil;
}

export function lerPerfil(raiz = process.cwd()): Perfil | null {
  const { perfil } = workspacePaths(raiz);
  if (!existsSync(perfil)) return null;
  return PerfilSchema.parse(JSON.parse(readFileSync(perfil, "utf8")));
}

export function criarEpisodio(slug: string, extra: Partial<Episodio> = {}, raiz = process.cwd()) {
  const p = workspacePaths(raiz);
  if (existsSync(p.manifesto(slug))) throw new Error(`Episódio já existe: ${slug}`);
  const ep = EpisodioSchema.parse({ slug, criadoEm: new Date().toISOString(), ...extra });
  mkdirSync(p.episodio(slug), { recursive: true });
  salvarEpisodio(ep, raiz);
  return ep;
}

export function lerEpisodio(slug: string, raiz = process.cwd()): Episodio {
  return EpisodioSchema.parse(JSON.parse(readFileSync(workspacePaths(raiz).manifesto(slug), "utf8")));
}

export function salvarEpisodio(ep: Episodio, raiz = process.cwd()) {
  writeFileSync(workspacePaths(raiz).manifesto(ep.slug), JSON.stringify(ep, null, 2) + "\n");
}
