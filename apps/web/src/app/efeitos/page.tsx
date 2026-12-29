import { listarEfeitos, listarSugestoesDeEfeito } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { Efeitos } from "@/components/efeitos/Efeitos";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaEfeitos() {
  return (
    <Pagina titulo="Efeitos" subtitulo="Biblioteca de efeitos de texto, título, câmera e acabamento. Mude os números de cada um; o padrão vale para os próximos vídeos.">
      <Efeitos efeitos={listarEfeitos(RAIZ)} sugestoes={listarSugestoesDeEfeito(RAIZ)} />
    </Pagina>
  );
}
