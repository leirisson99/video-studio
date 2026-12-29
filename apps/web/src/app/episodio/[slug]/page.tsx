import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { avisosDoPlano, efeitosDeRender, estadoDoHistorico, efeitosDoEpisodio, recorteValido, resumoDoFormato, lerEpisodio, lerSons, lerTipografia, planoAprovado, rotuloDaFonte, SONS_GERADOS } from "@videos-studio/core";
import { AplicarEdicoes } from "@/components/AplicarEdicoes";
import { Aprovacao } from "@/components/Aprovacao";
import { BotaoRender } from "@/components/BotaoRender";
import { Estudio, type Midia } from "@/components/Estudio";
import { Etapas } from "@/components/Etapas";
import { FormatoDoVideo } from "@/components/episodio/FormatoDoVideo";
import { Montagem } from "@/components/episodio/Montagem";
import { Videomaker } from "@/components/episodio/Videomaker";
import { PlanoBloco } from "@/components/PlanoBloco";
import type { DadosSons } from "@/components/editor/tiposSom";
import { PainelCamadas, type EstadoRecorte } from "@/components/editor/PainelCamadas";
import { listarPasta } from "@/lib/biblioteca";
import { montarDadosTimeline } from "@/lib/linhaDoTempo";
import { paths, RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function Pagina({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!existsSync(paths().manifesto(slug))) notFound();
  const ep = lerEpisodio(slug, RAIZ);
  const dir = paths().episodio(slug);
  const url = (nome: string) => `/api/arquivo/${slug}/${nome}`;
  const midias: Midia[] = [
    { rotulo: "Final", nome: `${slug}-final.mp4`, tipo: "video" as const },
    { rotulo: "Prévia", nome: `${slug}-previa.mp4`, tipo: "video" as const },
    { rotulo: "Capa", nome: `${slug}-capa.png`, tipo: "imagem" as const },
  ]
    .filter((m) => existsSync(join(dir, m.nome)))
    .map((m) => ({ rotulo: m.rotulo, url: url(m.nome), tipo: m.tipo }));

  const previa = join(dir, `${slug}-previa.mp4`);
  const v = existsSync(previa) ? Math.round(statSync(previa).mtimeMs) : 0;
  const projetoDir = join(dir, "projeto");
  const estadoRecorte: EstadoRecorte = recorteValido(projetoDir) ? "pronto" : existsSync(join(projetoDir, "assets", "pessoa.webm")) ? "velho" : "falta";
  const textoAtras = efeitosDeRender(efeitosDoEpisodio(slug, RAIZ)).textoAtras?.maximo ?? 0;
  const urlBib = (c: string) => `/api/biblioteca/sons/${c.split("/").map(encodeURIComponent).join("/")}`;
  const cues = lerSons(slug, RAIZ);
  const limpo = join(dir, `${slug}-previa-sem-efeitos.mp4`);
  const comEfeitosNoVideo = existsSync(limpo);
  const sonsJson = join(dir, "sons.json");
  const sons: DadosSons = {
    cues: cues.map((c) => ({ id: c.id, tempo: c.tempo, volumeDb: c.volumeDb, nome: rotuloDaFonte(c.fonte), motivo: c.motivo, url: c.fonte.tipo === "gerado" ? `/api/som/${c.fonte.id}` : urlBib(c.fonte.caminho) })),
    catalogo: [
      ...SONS_GERADOS.map((s) => ({ valor: `g:${s.id}`, nome: s.nome, descricao: s.descricao, url: `/api/som/${s.id}`, grupo: "gerado" as const })),
      ...listarPasta("sons").filter((i) => i.tipo === "audio").map((i) => ({ valor: `b:${i.caminho}`, nome: i.nome, url: urlBib(i.caminho), grupo: "biblioteca" as const })),
    ],
    pendente: v > 0 && (cues.length > 0 ? !comEfeitosNoVideo || statSync(sonsJson).mtimeMs > statSync(previa).mtimeMs : comEfeitosNoVideo),
    aoVivo: !comEfeitosNoVideo,
  };
  const formato = resumoDoFormato(slug, RAIZ);
  // o rótulo mostra o que já foi montado, não só o que foi escolhido (a escolha vale depois de "Aplicar ao vídeo")
  const htmlProjeto = join(projetoDir, "index.html");
  const montado = existsSync(htmlProjeto) ? /data-resolution="(landscape|portrait)"/.exec(readFileSync(htmlProjeto, "utf8"))?.[1] : undefined;
  const quadroMontado = montado ? (montado === "landscape" ? "16:9" : "9:16") : formato.efetivo === "paisagem" ? "16:9" : "9:16";
  const aguardando = ep.etapas.plano === "concluida" && !planoAprovado(ep);

  return (
    <Estudio
      slug={slug}
      titulo={ep.titulo ?? ep.slug}
      etapas={<Etapas ep={ep} />}
      aguardando={aguardando}
      historico={estadoDoHistorico(ep, RAIZ)}
      videoAtual={ep.etapas.projeto === "concluida"}
      midias={midias}
      dados={montarDadosTimeline(ep)}
      quadros={v ? `/api/faixa/${slug}/quadros?v=${v}` : undefined}
      onda={v ? `/api/faixa/${slug}/onda?v=${v}` : undefined}
      sons={sons}
      camadas={<PainelCamadas slug={slug} estado={estadoRecorte} textoAtras={textoAtras} temProjeto={ep.etapas.projeto === "concluida"} />}
      formato={<><FormatoDoVideo slug={slug} resumo={formato} temProjeto={ep.etapas.projeto === "concluida"} /><Montagem slug={slug} atual={lerTipografia(slug, RAIZ)} temProjeto={ep.etapas.projeto === "concluida"} /></>}
      quadro={quadroMontado}
      rodape={<Videomaker slug={slug} pendente={ep.etapas.projeto === "concluida"} />}
      plano={
        <>
          {ep.plano.map((b) => <PlanoBloco key={b.nome} bloco={b} />)}
          {ep.plano.length === 0 && <p className="text-sm text-zinc-500">Sem plano ainda.</p>}
        </>
      }
      exportar={
        <>
          <AplicarEdicoes slug={slug} pendente={ep.etapas.plano === "concluida" && ep.etapas.projeto !== "concluida"} />
          <Aprovacao ep={ep} avisos={avisosDoPlano(ep.plano)} />
          <BotaoRender slug={slug} aprovado={planoAprovado(ep)} jaTemFinal={existsSync(join(dir, `${slug}-final.mp4`))} />
        </>
      }
    />
  );
}
