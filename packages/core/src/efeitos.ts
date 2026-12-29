import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { EFEITOS_PADRAO, EfeitoSchema, SugestaoEfeitoSchema, type Efeito, type SugestaoEfeito } from "./efeitos-meta.js";
import { slugDeSkill } from "./skills-meta.js";

export * from "./efeitos-meta.js";

const AjusteSchema = z.object({ ativo: z.boolean().optional(), valores: z.record(z.number()).optional() });
const ArquivoSchema = z.object({
  personalizados: z.array(EfeitoSchema).default([]),
  ajustes: z.record(AjusteSchema).default({}),
  sugestoes: z.array(SugestaoEfeitoSchema).default([]),
});
type Arquivo = z.infer<typeof ArquivoSchema>;

const arquivo = (raiz: string) => join(raiz, "workspace", "efeitos", "efeitos.json");

function ler(raiz: string): Arquivo {
  const f = arquivo(raiz);
  if (!existsSync(f)) return ArquivoSchema.parse({});
  try {
    return ArquivoSchema.parse(JSON.parse(readFileSync(f, "utf8")));
  } catch {
    throw new Error("O arquivo workspace/efeitos/efeitos.json está inválido. Corrija ou apague para voltar ao padrão.");
  }
}

function gravar(a: Arquivo, raiz: string) {
  const f = arquivo(raiz);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f + ".tmp", JSON.stringify(a, null, 2) + "\n");
  renameSync(f + ".tmp", f);
}

/** Efeitos que a própria pessoa desligou (diferente dos que já nascem desligados). */
export function efeitosRecusados(raiz = process.cwd()): string[] {
  return Object.entries(ler(raiz).ajustes).filter(([, a]) => a.ativo === false).map(([id]) => id);
}

/** Catálogo padrão + efeitos da pessoa, já com os ajustes dela (valores e ligado/desligado). */
export function listarEfeitos(raiz = process.cwd()): Efeito[] {
  const a = ler(raiz);
  return [...EFEITOS_PADRAO, ...a.personalizados].map((ef) => {
    const aj = a.ajustes[ef.id];
    if (!aj) return ef;
    return {
      ...ef,
      ativo: aj.ativo ?? ef.ativo,
      parametros: ef.parametros.map((p) => (aj.valores && p.chave in aj.valores ? { ...p, valor: aj.valores[p.chave] } : p)),
    };
  });
}

export function listarSugestoesDeEfeito(raiz = process.cwd()): SugestaoEfeito[] {
  return ler(raiz).sugestoes;
}

const existe = (id: string, raiz: string) => listarEfeitos(raiz).some((x) => x.id === id);

export function ajustarEfeito(id: string, mudanca: { ativo?: boolean; valores?: Record<string, number> }, raiz = process.cwd()): Efeito {
  const ef = listarEfeitos(raiz).find((x) => x.id === id);
  if (!ef) throw new Error("Efeito não encontrado.");
  const a = ler(raiz);
  const atual = a.ajustes[id] ?? {};
  const valores = { ...(atual.valores ?? {}) };
  for (const [k, v] of Object.entries(mudanca.valores ?? {})) {
    const par = ef.parametros.find((p) => p.chave === k);
    if (!par) throw new Error(`Parâmetro desconhecido: ${k}.`);
    if (!Number.isFinite(v)) throw new Error(`Valor inválido em ${par.rotulo}.`);
    if ((par.min !== undefined && v < par.min) || (par.max !== undefined && v > par.max)) {
      throw new Error(`${par.rotulo}: use um valor entre ${par.min ?? "-∞"} e ${par.max ?? "∞"}.`);
    }
    valores[k] = v;
  }
  a.ajustes[id] = { ativo: mudanca.ativo ?? atual.ativo, valores: Object.keys(valores).length ? valores : undefined };
  gravar(a, raiz);
  return listarEfeitos(raiz).find((x) => x.id === id)!;
}

/** Volta um efeito ao padrão (números e ligado). */
export function restaurarEfeito(id: string, raiz = process.cwd()): Efeito {
  const a = ler(raiz);
  delete a.ajustes[id];
  gravar(a, raiz);
  const ef = listarEfeitos(raiz).find((x) => x.id === id);
  if (!ef) throw new Error("Efeito não encontrado.");
  return ef;
}

type Novo = Omit<z.input<typeof EfeitoSchema>, "id" | "origem" | "ativo" | "status">;

function idLivre(nome: string, raiz: string): string {
  const base = slugDeSkill(nome) || "efeito";
  let id = base;
  for (let i = 2; existe(id, raiz); i++) id = `${base}-${i}`;
  return id;
}

export function adicionarEfeito(novo: Novo, raiz = process.cwd(), origem: "manual" | "aprendido" = "manual"): Efeito {
  const ef = EfeitoSchema.parse({ ...novo, id: idLivre(novo.nome, raiz), origem, status: "planejado", ativo: true });
  const a = ler(raiz);
  a.personalizados.push(ef);
  gravar(a, raiz);
  return ef;
}

/** Só efeitos criados pela pessoa ou aprendidos podem ser excluídos; o padrão só pode ser desligado. */
export function excluirEfeito(id: string, raiz = process.cwd()): void {
  const a = ler(raiz);
  const i = a.personalizados.findIndex((x) => x.id === id);
  if (i < 0) throw new Error("Só dá para excluir efeitos criados por você. Os padrão podem ser desligados.");
  const [ef] = a.personalizados.splice(i, 1);
  delete a.ajustes[id];
  gravar(a, raiz);
  const lix = join(raiz, "workspace", "lixeira", "efeitos", `${id}-${Date.now()}.json`);
  mkdirSync(dirname(lix), { recursive: true });
  writeFileSync(lix, JSON.stringify(ef, null, 2) + "\n");
}

/** Guarda uma ideia de efeito para a pessoa aceitar ou recusar. Nada entra na biblioteca sem aceite. */
export function sugerirEfeito(s: Omit<SugestaoEfeito, "id" | "criadoEm">, raiz = process.cwd()): SugestaoEfeito {
  const a = ler(raiz);
  const duplicada = a.sugestoes.some((x) => x.efeito.nome.toLowerCase() === s.efeito.nome.toLowerCase()) || listarEfeitos(raiz).some((x) => x.nome.toLowerCase() === s.efeito.nome.toLowerCase());
  if (duplicada) throw new Error("Já existe um efeito ou uma sugestão com esse nome.");
  const nova = SugestaoEfeitoSchema.parse({ ...s, id: `s${Date.now().toString(36)}${a.sugestoes.length}`, criadoEm: new Date().toISOString() });
  a.sugestoes.push(nova);
  gravar(a, raiz);
  return nova;
}

export function aceitarSugestaoDeEfeito(id: string, raiz = process.cwd()): Efeito {
  const a = ler(raiz);
  const s = a.sugestoes.find((x) => x.id === id);
  if (!s) throw new Error("Sugestão não encontrada.");
  const ef = adicionarEfeito(s.efeito, raiz, "aprendido");
  const b = ler(raiz);
  b.sugestoes = b.sugestoes.filter((x) => x.id !== id);
  gravar(b, raiz);
  return ef;
}

export function recusarSugestaoDeEfeito(id: string, raiz = process.cwd()): void {
  const a = ler(raiz);
  a.sugestoes = a.sugestoes.filter((x) => x.id !== id);
  gravar(a, raiz);
}

/** Valor de um parâmetro de um efeito ligado, ou o padrão quando desligado/inexistente (para quem aplica o efeito no render). */
export function valorDoEfeito(id: string, chave: string, raiz = process.cwd()): number | undefined {
  const ef = listarEfeitos(raiz).find((x) => x.id === id);
  return ef?.parametros.find((p) => p.chave === chave)?.valor;
}
