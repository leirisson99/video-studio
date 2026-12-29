import { ETAPAS, type Episodio } from "@videos-studio/core";
import { ROTULO } from "@/lib/etapas";
import { StatusPonto } from "./StatusPonto";

export function Etapas({ ep }: { ep: Episodio }) {
  return (
    <ol className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
      {ETAPAS.map((e) => (
        <li key={e} className="flex items-center gap-2 text-zinc-300">
          <StatusPonto status={ep.etapas[e]} />
          {ROTULO[e]}
        </li>
      ))}
    </ol>
  );
}
