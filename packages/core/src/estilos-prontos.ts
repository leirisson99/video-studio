import { listarEstilos, salvarEstilos } from "./referencia-estilo.js";
import { ESTILOS_PRONTOS, medidasDoPronto } from "./estilos-prontos-meta.js";
import { PerfilEstiloSchema, type PerfilEstilo } from "./referencia-estilo.js";

export * from "./estilos-prontos-meta.js";

/** Id do perfil criado a partir de um estilo pronto. */
export const idDoPronto = (id: string) => `pronto-${id}`;

/** Adiciona o estilo pronto aos estilos do projeto (inativo). Se já foi adicionado, devolve o existente. */
export function adicionarEstiloPronto(id: string, raiz = process.cwd()): PerfilEstilo {
  const e = ESTILOS_PRONTOS.find((x) => x.id === id);
  if (!e) throw new Error("Estilo pronto não encontrado.");
  const perfis = listarEstilos(raiz);
  const existente = perfis.find((p) => p.id === idDoPronto(id));
  if (existente) return existente;
  const perfil = PerfilEstiloSchema.parse({
    id: idDoPronto(id),
    nome: e.nome,
    criadoEm: new Date().toISOString(),
    origem: "estilo pronto",
    pronto: true,
    medidas: medidasDoPronto(e),
    descricao: { resumo: e.resumo, ...e.descricao },
    visual: e.visual,
  });
  salvarEstilos([...perfis, perfil], raiz);
  return perfil;
}
