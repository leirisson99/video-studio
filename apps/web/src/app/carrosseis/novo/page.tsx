import { listarEstilosDeCarrossel } from "@videos-studio/core";
import { CriarCarrossel } from "@/components/carrossel/CriarCarrossel";
import { Pagina } from "@/components/Painel";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default function NovoCarrosselSimples() {
  return (
    <Pagina titulo="Criar carrossel" subtitulo="Envie um exemplo de como quer o visual e diga o assunto. O resto é comigo.">
      <div className="mx-auto max-w-3xl">
        <CriarCarrossel estilos={listarEstilosDeCarrossel(RAIZ).map((e) => ({ id: e.id, nome: e.nome }))} />
      </div>
    </Pagina>
  );
}
