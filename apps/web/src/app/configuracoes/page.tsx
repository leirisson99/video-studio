import { lerEstilo } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { Configuracoes } from "@/components/config/Configuracoes";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaConfiguracoes() {
  return (
    <Pagina titulo="Configurações" subtitulo="Onde ficam a legenda e o texto da tela, tamanhos e cores. Vale para os próximos vídeos que você montar.">
      <Configuracoes inicial={lerEstilo(RAIZ)} />
    </Pagina>
  );
}
