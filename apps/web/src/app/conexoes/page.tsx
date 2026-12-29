import { avisosDaConexao, listarConexoes, paraTela } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { Conexoes } from "@/components/conexoes/Conexoes";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function PaginaConexoes() {
  const lista = listarConexoes(RAIZ).map((c) => ({ conexao: paraTela(c), avisos: avisosDaConexao(c) }));
  return (
    <Pagina titulo="Conexões" subtitulo="Servidores MCP de outros serviços. O Claude só usa o que você ligar, nas etapas que você escolher e com as ferramentas que você liberar.">
      <Conexoes itens={lista} />
    </Pagina>
  );
}
