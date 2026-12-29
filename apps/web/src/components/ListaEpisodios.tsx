"use client";
import Link from "next/link";
import { useMemo, useState } from "react";

export interface LinhaEpisodio {
  slug: string;
  titulo: string;
  criadoEm: string;
  capa: string | null;
  paisagem: boolean;
  /** Etapas concluídas / total. */
  feitas: number;
  total: number;
  situacao: "andamento" | "erro" | "aguardando" | "aprovado" | "renderizado";
  proxima: string;
}

const SIT: Record<LinhaEpisodio["situacao"], { rotulo: string; cor: string; barra: string }> = {
  andamento: { rotulo: "processando", cor: "bg-sky-400/15 text-sky-300", barra: "bg-sky-400" },
  erro: { rotulo: "com erro", cor: "bg-red-500/15 text-red-300", barra: "bg-red-500" },
  aguardando: { rotulo: "aguardando aprovação", cor: "bg-amber-400/15 text-amber-300", barra: "bg-amber-400" },
  aprovado: { rotulo: "aprovado", cor: "bg-emerald-400/15 text-emerald-300", barra: "bg-emerald-400" },
  renderizado: { rotulo: "renderizado", cor: "bg-violet-400/15 text-violet-300", barra: "bg-violet-400" },
};
const FILTROS: { id: "todos" | LinhaEpisodio["situacao"]; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" },
  { id: "aguardando", rotulo: "Aguardando" },
  { id: "aprovado", rotulo: "Aprovados" },
  { id: "renderizado", rotulo: "Renderizados" },
  { id: "andamento", rotulo: "Processando" },
  { id: "erro", rotulo: "Com erro" },
];

export function ListaEpisodios({ linhas }: { linhas: LinhaEpisodio[] }) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("todos");
  const [ordem, setOrdem] = useState<"recentes" | "antigos" | "nome">("recentes");

  const contagem = useMemo(() => {
    const c: Record<string, number> = { todos: linhas.length };
    for (const l of linhas) c[l.situacao] = (c[l.situacao] ?? 0) + 1;
    return c;
  }, [linhas]);

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const l = linhas.filter((x) => (filtro === "todos" || x.situacao === filtro) && (!q || x.titulo.toLowerCase().includes(q) || x.slug.toLowerCase().includes(q)));
    return l.sort((a, b) => (ordem === "nome" ? a.titulo.localeCompare(b.titulo, "pt-BR") : ordem === "antigos" ? a.criadoEm.localeCompare(b.criadoEm) : b.criadoEm.localeCompare(a.criadoEm)));
  }, [linhas, busca, filtro, ordem]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar episódio…"
          className="min-w-56 flex-1 rounded-lg border border-borda bg-painel px-3 py-2 text-sm outline-none focus:border-destaque"
        />
        <select value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)} className="rounded-lg border border-borda bg-painel px-3 py-2 text-sm outline-none focus:border-destaque">
          <option value="recentes">Mais recentes</option>
          <option value="antigos">Mais antigos</option>
          <option value="nome">Nome (A–Z)</option>
        </select>
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {FILTROS.filter((f) => f.id === "todos" || contagem[f.id]).map((f) => (
          <button
            key={f.id}
            onClick={() => setFiltro(f.id)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${filtro === f.id ? "border-destaque bg-destaque/15 text-destaque" : "border-borda text-zinc-400 hover:text-zinc-200"}`}
          >
            {f.rotulo} <span className="opacity-60">{contagem[f.id] ?? 0}</span>
          </button>
        ))}
      </div>

      {linhas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-borda p-10 text-center">
          <p className="font-semibold">Nenhum episódio ainda</p>
          <p className="mt-1 text-sm text-zinc-400">Crie o primeiro a partir de um roteiro e de uma gravação bruta.</p>
          <Link href="/episodios/novo" className="mt-4 inline-block rounded-lg bg-destaque px-4 py-2 text-sm font-bold text-black hover:brightness-110">+ Novo episódio</Link>
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-xl border border-dashed border-borda p-8 text-center text-sm text-zinc-400">Nenhum episódio com esses filtros.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visiveis.map((e) => {
            const s = SIT[e.situacao];
            return (
              <Link key={e.slug} href={`/episodio/${e.slug}`} className="group flex gap-3 rounded-xl border border-borda bg-painel p-3 transition hover:border-destaque">
                <div className={`${e.paisagem ? "aspect-video w-32 self-start" : "aspect-[9/16] w-20"} shrink-0 overflow-hidden rounded-lg bg-black`}>
                  {e.capa ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.capa} alt="" className="size-full object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center text-[11px] text-zinc-600">sem capa</div>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <h3 className="truncate font-semibold group-hover:text-destaque">{e.titulo}</h3>
                  <p className="truncate text-xs text-zinc-500">{e.slug}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${s.cor}`}>{s.rotulo}</span>
                    <span className="rounded-full border border-borda px-2 py-0.5 text-[11px] text-zinc-400">{e.paisagem ? "16:9" : "9:16"}</span>
                  </div>
                  <div className="mt-auto pt-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                      <div className={`h-full rounded-full ${s.barra}`} style={{ width: `${Math.round((e.feitas / e.total) * 100)}%` }} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-500">
                      <span>{e.feitas}/{e.total} etapas · {new Date(e.criadoEm).toLocaleDateString("pt-BR")}</span>
                      <span className="font-medium text-zinc-300">{e.proxima} →</span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
