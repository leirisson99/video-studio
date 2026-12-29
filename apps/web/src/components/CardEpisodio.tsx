import Link from "next/link";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { formatoEfetivo, planoAprovado, type Episodio } from "@videos-studio/core";
import { paths, RAIZ } from "@/lib/workspace";
import { Etapas } from "./Etapas";

export function CardEpisodio({ ep }: { ep: Episodio }) {
  const aprovado = planoAprovado(ep);
  const paisagem = formatoEfetivo(ep.slug, RAIZ) === "paisagem";
  const capa = `${ep.slug}-capa.png`;
  const temCapa = existsSync(join(paths().episodio(ep.slug), capa));
  return (
    <Link href={`/episodio/${ep.slug}`} className="group flex gap-4 rounded-xl border border-borda bg-painel p-3 transition hover:border-destaque">
      <div className={`${paisagem ? "aspect-video w-36 self-start" : "aspect-[9/16] w-20"} shrink-0 overflow-hidden rounded-lg bg-black`}>
        {temCapa ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/arquivo/${ep.slug}/${capa}`} alt="" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-xs text-zinc-600">sem capa</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-semibold group-hover:text-destaque">{ep.titulo ?? ep.slug}</h3>
            <p className="text-xs text-zinc-500">{ep.slug}</p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${aprovado ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300"}`}>
            {aprovado ? "aprovado" : "aguardando"}
          </span>
        </div>
        <div className="mt-3"><Etapas ep={ep} /></div>
      </div>
    </Link>
  );
}
