import { Pagina } from "@/components/Painel";
import { Roteirista } from "@/components/roteirista/Roteirista";
import { listarConversasRoteiro } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaRoteirista() {
  return (
    <Pagina titulo="Roteirista" subtitulo="Converse com o Claude: ele pergunta o que precisa e escreve o roteiro no formato da série. Depois, é só criar o episódio.">
      <Roteirista conversas={listarConversasRoteiro(RAIZ)} />
    </Pagina>
  );
}
