import Link from "next/link";
import { planoAprovado } from "@videos-studio/core";
import { CardEpisodio } from "@/components/CardEpisodio";
import { Pagina } from "@/components/Painel";
import { listarEpisodios } from "@/lib/workspace";
import { listarPasta } from "@/lib/biblioteca";

export const dynamic = "force-dynamic";

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string | number; destaque?: boolean }) {
  return (
    <div className="rounded-xl border border-borda bg-painel p-4">
      <p className="text-[11px] uppercase tracking-wider text-zinc-500">{rotulo}</p>
      <p className={`mt-1 text-3xl font-bold ${destaque ? "text-destaque" : ""}`}>{valor}</p>
    </div>
  );
}

export default function Dashboard() {
  const eps = listarEpisodios();
  const aprovados = eps.filter(planoAprovado).length;
  const aguardando = eps.filter((e) => e.etapas.plano === "concluida" && !planoAprovado(e));
  const outros = eps.filter((e) => !aguardando.includes(e));
  const finais = eps.filter((e) => e.etapas.render === "concluida").length;
  const midia = ["bruto", "broll", "referencias", "imagens"].reduce((n, p) => n + listarPasta(p).length, 0);

  return (
    <Pagina titulo="Dashboard" subtitulo="O que está em andamento e o que precisa da sua decisão.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Episódios" valor={eps.length} />
        <Numero rotulo="Aguardando aprovação" valor={aguardando.length} destaque={aguardando.length > 0} />
        <Numero rotulo="Aprovados" valor={aprovados} />
        <Numero rotulo="Finais renderizados" valor={finais} />
      </div>

      {aguardando.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-zinc-300">Precisam da sua revisão</h2>
          <div className="grid gap-3 lg:grid-cols-2">{aguardando.map((e) => <CardEpisodio key={e.slug} ep={e} />)}</div>
        </section>
      )}

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-300">Recentes</h2>
          <Link href="/episodios" className="text-xs text-zinc-500 hover:text-destaque">ver todos →</Link>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">{outros.slice(0, 4).map((e) => <CardEpisodio key={e.slug} ep={e} />)}</div>
        {eps.length === 0 && (
          <p className="text-sm text-zinc-400">Nenhum episódio ainda. Rode <code className="rounded bg-zinc-800 px-1">pnpm videos episodio &lt;roteiro&gt; &lt;bruto&gt;</code>.</p>
        )}
        {eps.length > 0 && outros.length === 0 && <p className="text-sm text-zinc-500">Nada além dos que aguardam revisão.</p>}
      </section>

      <p className="mt-8 text-xs text-zinc-600">{midia} arquivo(s) na <Link href="/biblioteca" className="underline">biblioteca</Link>.</p>
    </Pagina>
  );
}
