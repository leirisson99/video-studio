import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { lerPerfil, listarEstilos, pastaRoteiros } from "@videos-studio/core";
import { Pagina } from "@/components/Painel";
import { NovoEpisodio } from "@/components/episodio/NovoEpisodio";
import { listarPasta } from "@/lib/biblioteca";
import { paths, RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

function roteirosDaPasta(pasta?: string) {
  if (!pasta || !existsSync(pasta)) return [];
  return readdirSync(pasta).filter((n) => /\.md$/i.test(n)).sort().map((n) => ({ nome: n.replace(/\.md$/i, ""), caminho: join(pasta, n) }));
}

/** Subpastas de bruto/ com vídeos dentro: um episódio gravado em vários takes. */
function pastasDeTakes() {
  const base = join(paths().raiz, "bruto");
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((n) => !n.startsWith(".") && statSync(join(base, n)).isDirectory())
    .map((n) => ({ nome: `${n}/ (pasta com takes)`, caminho: join(base, n), tamanho: 0, n: readdirSync(join(base, n)).filter((x) => /\.(mp4|mov|webm|mkv)$/i.test(x)).length }))
    .filter((p) => p.n > 0);
}

export default async function PaginaNovoEpisodio({ searchParams }: { searchParams: Promise<{ roteiro?: string; estilo?: string }> }) {
  const { roteiro, estilo } = await searchParams;
  const perfil = lerPerfil(RAIZ);
  const pastas = pastasDeTakes();
  const brutos = listarPasta("bruto").filter((i) => i.tipo === "video" && !i.caminho.includes("/")).map((i) => ({ nome: i.nome, caminho: join(paths().raiz, "bruto", i.caminho), tamanho: i.tamanho })).concat(pastas.map(({ n: _n, ...p }) => p));
  const estilos = listarEstilos(RAIZ).map((e) => ({ id: e.id, nome: e.nome, resumo: e.descricao?.resumo ?? "", ativo: e.ativo }));
  return (
    <Pagina titulo="Novo episódio" subtitulo="Escolha o roteiro, o bruto e um estilo. O sistema transcreve, corta silêncios e erros, monta texto e legendas e gera a prévia sozinho.">
      <NovoEpisodio estiloInicial={estilos.some((e) => e.id === estilo) ? estilo : undefined} roteiroInicial={roteiro && roteiro.startsWith(pastaRoteiros(RAIZ)) && existsSync(roteiro) ? roteiro : ""} roteiros={[...roteirosDaPasta(pastaRoteiros(RAIZ)), ...roteirosDaPasta(perfil?.pastaRoteiros)]} brutos={brutos} estilos={estilos} />
    </Pagina>
  );
}
