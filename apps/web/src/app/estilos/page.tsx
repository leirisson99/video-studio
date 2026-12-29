import { listarEstilos } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { Estilos } from "@/components/estilos/Estilos";
import { listarPasta } from "@/lib/biblioteca";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaEstilos() {
  const videos = listarPasta("referencias").filter((i) => i.tipo === "video").map((i) => ({ caminho: i.caminho, nome: i.nome }));
  return (
    <Pagina titulo="Estilos" subtitulo="Meça um vídeo de referência e use o ritmo dele como alvo no plano de cortes.">
      <Estilos perfis={listarEstilos(RAIZ)} videos={videos} />
    </Pagina>
  );
}
