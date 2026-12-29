import Link from "next/link";
import { Pagina } from "@/components/Painel";
import { lerMeta } from "@videos-studio/core";
import { EnviarArquivos, Galeria } from "@/components/biblioteca/Galeria";
import { Links } from "@/components/biblioteca/Links";
import { brutosDosEpisodios, itensComNotas, listarPasta, PASTAS, tamanhoLegivel, type Item } from "@/lib/biblioteca";
import { RAIZ } from "@/lib/workspace";

function Cartao({ i, url }: { i: Item; url: string }) {
  return (
    <figure className="overflow-hidden rounded-lg border border-borda bg-painel">
      <div className="grid aspect-[9/16] place-items-center bg-black">
        {i.tipo === "imagem" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={i.nome} loading="lazy" className="size-full object-cover" />
        ) : i.tipo === "video" ? (
          <video src={url} preload="metadata" controls className="size-full object-cover" />
        ) : (
          <span className="text-xs text-zinc-600">{i.nome.split(".").pop()}</span>
        )}
      </div>
      <figcaption className="p-2">
        <p className="truncate text-xs" title={i.caminho}>{i.nome}</p>
        <p className="text-[10px] text-zinc-600">{tamanhoLegivel(i.tamanho)}</p>
      </figcaption>
    </figure>
  );
}

const contar = (id: string) => listarPasta(id).length + (id === "bruto" ? brutosDosEpisodios().reduce((n, g) => n + g.itens.length, 0) : 0);

export const dynamic = "force-dynamic";

export default async function Biblioteca({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  const pasta = PASTAS.find((p) => p.id === aba) ?? PASTAS[0];
  const editavel = pasta.id !== "bruto";
  const itens = itensComNotas(pasta.id);

  return (
    <Pagina titulo="Biblioteca" subtitulo={pasta.ajuda}>
      <nav className="mb-5 flex gap-1 border-b border-borda">
        {PASTAS.map((p) => (
          <Link key={p.id} href={`/biblioteca?aba=${p.id}`} className={`-mb-px border-b-2 px-4 py-2 text-sm ${p.id === pasta.id ? "border-destaque text-destaque" : "border-transparent text-zinc-400 hover:text-zinc-100"}`}>
            {p.rotulo} <span className="text-xs text-zinc-600">{contar(p.id)}</span>
          </Link>
        ))}
      </nav>

      {pasta.id === "referencias" && <Links links={lerMeta(RAIZ).links} />}
      {editavel && <EnviarArquivos pasta={pasta.id} />}
      {(editavel || itens.length > 0) && <Galeria itens={itens} editavel={editavel} />}
      {pasta.id === "bruto" && <BrutosPorEpisodio />}
    </Pagina>
  );
}

function BrutosPorEpisodio() {
  const grupos = brutosDosEpisodios();
  if (!grupos.length) return null;
  return (
    <div className="mt-10 space-y-8">
      <h2 className="text-sm font-semibold text-zinc-300">Brutos por episódio</h2>
      {grupos.map((g) => (
        <section key={g.slug}>
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <h3 className="text-sm font-medium">{g.titulo ?? g.slug} <span className="text-xs text-zinc-600">{g.slug}</span></h3>
            <span className="truncate text-[11px] text-zinc-600" title={g.pasta}>{g.pasta}</span>
          </div>
          {g.ausente ? (
            <p className="rounded-lg border border-dashed border-red-500/40 p-4 text-sm text-red-300">Arquivo ou pasta não encontrado: o episódio aponta para um caminho que não existe mais.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
              {g.itens.map((i) => <Cartao key={i.absoluto} i={i} url={`/api/bruto/${g.slug}/${encodeURIComponent(i.nome)}`} />)}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
