import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { lerEpisodio, workspacePaths, type Episodio } from "@videos-studio/core";

/** Raiz do repositório (onde fica `workspace/`). Em `next dev` o cwd é apps/web. */
export const RAIZ = process.env.VIDEOS_RAIZ ?? resolve(process.cwd(), "..", "..");
export const paths = () => workspacePaths(RAIZ);

export function listarEpisodios(): Episodio[] {
  const base = resolve(paths().raiz, "saida");
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((slug) => existsSync(paths().manifesto(slug)))
    .map((slug) => lerEpisodio(slug, RAIZ))
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}
