import { lerMemoria, planoAprovado } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { Memoria } from "@/components/memoria/Memoria";
import { listarEpisodios, RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaMemoria() {
  const episodios = listarEpisodios()
    .filter((e) => e.etapas.plano === "concluida")
    .map((e) => ({ slug: e.slug, titulo: e.titulo ?? e.slug, aprovado: planoAprovado(e) }));
  return (
    <Pagina titulo="Memória" subtitulo="Regras sobre o seu jeito de editar. O editor segue as que estiverem ligadas nos próximos planos de cortes e carrosséis.">
      <Memoria memoria={lerMemoria(RAIZ)} episodios={episodios} />
    </Pagina>
  );
}
