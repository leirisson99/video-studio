import Link from "next/link";
import { listarCarrosseis } from "@videos-studio/core";
import { NovoCarrossel } from "@/components/carrossel/NovoCarrossel";
import { Pagina } from "@/components/Painel";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function Carrosseis() {
  const lista = listarCarrosseis(RAIZ);
  return (
    <Pagina titulo="Carrosséis" subtitulo="Slides 1080×1350 (ou 1080×1080) no estilo da série, exportados em PNG e PDF.">
      <NovoCarrossel />
      <div className="mt-2 grid gap-3 lg:grid-cols-2">
        {lista.map((c) => (
          <Link key={c.slug} href={`/carrosseis/${c.slug}`} className="rounded-xl border border-borda bg-painel p-4 transition hover:border-destaque">
            <h3 className="font-semibold">{c.titulo || c.slug}</h3>
            <p className="mt-1 text-xs text-zinc-500">{c.slides.length} slides · {c.formato} · editado em {new Date(c.atualizadoEm).toLocaleString("pt-BR")}</p>
            <p className="mt-2 truncate text-sm text-zinc-400">{c.slides[0]?.titulo.replace(/\*\*/g, "")}</p>
          </Link>
        ))}
      </div>
      {lista.length === 0 && <p className="text-sm text-zinc-500">Nenhum carrossel ainda.</p>}
    </Pagina>
  );
}
