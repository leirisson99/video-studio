import { listarSkills, recomendadasComEstado } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { Skills } from "@/components/skills/Skills";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaSkills() {
  return (
    <Pagina titulo="Skills" subtitulo="Guias de estilo em texto (SKILL.md) que o Claude lê ao planejar cortes, escolher a capa e rascunhar carrosséis.">
      <Skills skills={listarSkills(RAIZ)} recomendadas={recomendadasComEstado(RAIZ)} />
    </Pagina>
  );
}
