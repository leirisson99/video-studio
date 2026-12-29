import { planoAprovado, type Episodio } from "@videos-studio/core";
import { aprovar, revogar } from "@/app/actions";

export function Aprovacao({ ep, avisos }: { ep: Episodio; avisos: string[] }) {
  const aprovado = planoAprovado(ep);
  const pronto = ep.etapas.plano === "concluida";
  return (
    <section className="rounded-lg border border-destaque/40 bg-destaque/5 p-4">
      <h3 className="text-sm font-semibold">Checkpoint</h3>
      {avisos.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-amber-300">
          {avisos.map((a) => <li key={a}>⚠ {a}</li>)}
        </ul>
      )}
      {aprovado ? (
        <form action={revogar.bind(null, ep.slug)} className="mt-3 flex items-center gap-3">
          <p className="text-xs text-emerald-300">Aprovado em {new Date(ep.aprovadoEm!).toLocaleString("pt-BR")}.</p>
          <button className="rounded-md border border-borda px-2.5 py-1 text-xs hover:border-red-400">Revogar</button>
        </form>
      ) : (
        <form action={aprovar.bind(null, ep.slug)} className="mt-3">
          <button disabled={!pronto} className="rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40">Aprovar plano</button>
          <p className="mt-2 text-[11px] text-zinc-500">Revise o plano e a prévia antes de aprovar.</p>
        </form>
      )}
    </section>
  );
}
