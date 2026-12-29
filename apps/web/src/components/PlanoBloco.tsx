import type { BlocoPlano } from "@videos-studio/core";
import { fmt } from "@/lib/etapas";

export function PlanoBloco({ bloco }: { bloco: BlocoPlano }) {
  if (bloco.pulado) {
    return (
      <article className="rounded-lg border border-dashed border-red-500/40 bg-red-500/5 p-3">
        <h3 className="font-semibold">{bloco.nome} <span className="text-xs font-normal text-red-300">· pulado</span></h3>
        <p className="mt-1 text-sm text-zinc-400">{bloco.motivoPulo}</p>
      </article>
    );
  }
  return (
    <article className="rounded-lg border border-borda bg-black/20 p-3">
      <header className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{bloco.nome}</h3>
        <span className="text-xs text-zinc-500">
          {fmt(bloco.duracao)}
          {bloco.alvo ? ` · alvo ${bloco.alvo.inicio}–${bloco.alvo.fim}s` : ""}
        </span>
      </header>
      {bloco.take && <p className="mt-1 text-xs text-zinc-500">take: {bloco.take}{bloco.motivoTake ? ` — ${bloco.motivoTake}` : ""}</p>}
      <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
        {bloco.cortes.map((c, i) => (
          <li key={i} className="rounded-md bg-zinc-800 px-2 py-1 font-mono text-zinc-300">
            {c.inicio.toFixed(2)}→{c.fim.toFixed(2)}
          </li>
        ))}
      </ul>
      {bloco.tela.length > 0 && (
        <div className="mt-3 space-y-1">
          {bloco.tela.map((t, i) => (
            <p key={i} className="text-sm"><span className="mr-2 rounded bg-destaque px-1.5 py-0.5 text-[10px] font-bold uppercase text-black">tela</span>{t.texto}</p>
          ))}
        </div>
      )}
      {bloco.descartes.length > 0 && (
        <details className="mt-3 text-sm text-zinc-400">
          <summary className="cursor-pointer text-xs">{bloco.descartes.length} descarte(s)</summary>
          <ul className="mt-2 space-y-1">
            {bloco.descartes.map((d, i) => <li key={i}>“{d.texto}” <span className="text-zinc-600">— {d.motivo}</span></li>)}
          </ul>
        </details>
      )}
    </article>
  );
}
