import Link from "next/link";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ETAPAS, formatoEfetivo, planoAprovado, type Episodio } from "@videos-studio/core";
import { ListaEpisodios, type LinhaEpisodio } from "@/components/ListaEpisodios";
import { Pagina } from "@/components/Painel";
import { paths, listarEpisodios, RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

function situacaoDe(e: Episodio): Pick<LinhaEpisodio, "situacao" | "proxima"> {
  const st = Object.values(e.etapas);
  if (st.includes("erro")) return { situacao: "erro", proxima: "Ver erro" };
  if (st.includes("em_andamento")) return { situacao: "andamento", proxima: "Acompanhar" };
  if (e.etapas.render === "concluida") return { situacao: "renderizado", proxima: "Abrir" };
  if (planoAprovado(e)) return { situacao: "aprovado", proxima: "Renderizar" };
  if (e.etapas.plano === "concluida") return { situacao: "aguardando", proxima: "Revisar" };
  return { situacao: "andamento", proxima: "Continuar" };
}

export default function Episodios() {
  const linhas: LinhaEpisodio[] = listarEpisodios().map((e) => {
    const capa = `${e.slug}-capa.png`;
    return {
      slug: e.slug,
      titulo: e.titulo ?? e.slug,
      criadoEm: e.criadoEm,
      capa: existsSync(join(paths().episodio(e.slug), capa)) ? `/api/arquivo/${e.slug}/${capa}` : null,
      paisagem: formatoEfetivo(e.slug, RAIZ) === "paisagem",
      feitas: ETAPAS.filter((et) => e.etapas[et] === "concluida").length,
      total: ETAPAS.length,
      ...situacaoDe(e),
    };
  });
  return (
    <Pagina titulo="Episódios" subtitulo={`${linhas.length} no projeto`} acao={<Link id="novo-episodio" href="/episodios/novo" className="rounded-lg bg-destaque px-4 py-2 text-sm font-bold text-black hover:brightness-110">+ Novo episódio</Link>}>
      <ListaEpisodios linhas={linhas} />
    </Pagina>
  );
}
