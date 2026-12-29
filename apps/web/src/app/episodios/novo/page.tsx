import { redirect } from "next/navigation";
import { listarEstilos } from "@videos-studio/core";
import { Criar } from "@/components/Criar";
import { Pagina } from "@/components/Painel";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function PaginaCriar({ searchParams }: { searchParams: Promise<{ estilo?: string; roteiro?: string }> }) {
  const { estilo, roteiro } = await searchParams;
  // quem vem do Roteirista já tem roteiro: segue para o modo avançado
  if (roteiro) redirect(`/episodios/novo/avancado?${new URLSearchParams({ roteiro, ...(estilo ? { estilo } : {}) })}`);
  const estilos = listarEstilos(RAIZ).map((e) => ({ id: e.id, nome: e.nome }));
  return (
    <Pagina titulo="Criar vídeo" subtitulo="Envie seu vídeo e um exemplo de como quer a edição. O resto é comigo.">
      <div className="mx-auto max-w-2xl">
        <Criar estilos={estilos} estiloInicial={estilos.some((e) => e.id === estilo) ? estilo : ""} />
      </div>
    </Pagina>
  );
}
