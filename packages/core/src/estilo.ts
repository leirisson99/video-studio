import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EstiloSchema, ESTILO_PADRAO, type Estilo } from "./estilo-meta.js";

export * from "./estilo-meta.js";

const arquivoEstilo = (raiz: string) => join(raiz, "workspace", "estilo.json");

/** Lê `workspace/estilo.json` se existir; o que faltar vem do padrão. */
export function lerEstilo(raiz = process.cwd()): Estilo {
  const arq = arquivoEstilo(raiz);
  return existsSync(arq) ? EstiloSchema.parse(JSON.parse(readFileSync(arq, "utf8"))) : ESTILO_PADRAO;
}

type Parcial = { [K in keyof Estilo]?: Estilo[K] extends object ? Partial<Estilo[K]> : Estilo[K] };

/** Junta a mudança ao que já está no arquivo (mantém chaves que a pessoa escreveu à mão) e valida antes de gravar. */
export function salvarEstilo(mudanca: Parcial, raiz = process.cwd()): Estilo {
  const arq = arquivoEstilo(raiz);
  const atual: Record<string, unknown> = existsSync(arq) ? JSON.parse(readFileSync(arq, "utf8")) : {};
  const novo: Record<string, unknown> = { ...atual };
  for (const [k, v] of Object.entries(mudanca)) {
    novo[k] = v && typeof v === "object" ? { ...((atual[k] as object) ?? {}), ...v } : v;
  }
  const valido = EstiloSchema.parse(novo);
  mkdirSync(dirname(arq), { recursive: true });
  writeFileSync(arq + ".tmp", JSON.stringify(novo, null, 2) + "\n");
  renameSync(arq + ".tmp", arq);
  return valido;
}

/** Apaga as escolhas e volta ao padrão. O arquivo antigo vira `estilo.anterior.json`. */
export function restaurarEstilo(raiz = process.cwd()): Estilo {
  const arq = arquivoEstilo(raiz);
  if (existsSync(arq)) renameSync(arq, arq.replace(/\.json$/, ".anterior.json"));
  return ESTILO_PADRAO;
}
