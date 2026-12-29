import { existsSync } from "node:fs";
import { join } from "node:path";
import { listarCarrosseis, listarPosts } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { Calendario, type OpcaoOrigem } from "@/components/calendario/Calendario";
import { listarEpisodios, paths, RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaCalendario() {
  const episodios: OpcaoOrigem[] = listarEpisodios().map((e) => ({
    tipo: "episodio",
    slug: e.slug,
    rotulo: e.titulo ?? e.slug,
    pronta: existsSync(join(paths().episodio(e.slug), `${e.slug}-final.mp4`)),
  }));
  const carrosseis: OpcaoOrigem[] = listarCarrosseis(RAIZ).map((c) => ({ tipo: "carrossel", slug: c.slug, rotulo: c.titulo || c.slug, pronta: c.slides.length > 0 }));
  return (
    <Pagina titulo="Calendário" subtitulo="Planeje o que posta, quando e onde. Ele é um lembrete seu: nada é publicado sozinho.">
      <Calendario posts={listarPosts(RAIZ)} origens={[...episodios, ...carrosseis]} />
    </Pagina>
  );
}
