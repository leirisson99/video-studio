import Link from "next/link";
import { planoAprovado } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { StatusPonto } from "@/components/StatusPonto";
import { listarEpisodios } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function Episodios() {
  const eps = listarEpisodios();
  return (
    <Pagina titulo="Episódios" subtitulo={`${eps.length} no workspace`} acao={<Link id="novo-episodio" href="/episodios/novo" className="rounded-lg bg-destaque px-4 py-2 text-sm font-bold text-black hover:brightness-110">+ Novo episódio</Link>}>
      <div className="overflow-hidden rounded-xl border border-borda bg-painel">
        <table className="w-full text-sm">
          <thead className="border-b border-borda text-left text-[11px] uppercase tracking-wider text-zinc-500">
            <tr><th className="p-3">Episódio</th><th className="p-3">Plano</th><th className="p-3">Prévia</th><th className="p-3">Aprovação</th><th className="p-3">Final</th><th className="p-3">Criado</th></tr>
          </thead>
          <tbody>
            {eps.map((e) => (
              <tr key={e.slug} className="border-b border-borda/60 last:border-0 hover:bg-white/5">
                <td className="p-3"><Link href={`/episodio/${e.slug}`} className="font-medium hover:text-destaque">{e.titulo ?? e.slug}</Link><p className="text-xs text-zinc-500">{e.slug}</p></td>
                <td className="p-3"><StatusPonto status={e.etapas.plano} /></td>
                <td className="p-3"><StatusPonto status={e.etapas.previa} /></td>
                <td className="p-3"><StatusPonto status={planoAprovado(e) ? "concluida" : "pendente"} /></td>
                <td className="p-3"><StatusPonto status={e.etapas.render} /></td>
                <td className="p-3 text-xs text-zinc-500">{new Date(e.criadoEm).toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Pagina>
  );
}
