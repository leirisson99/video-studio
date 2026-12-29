"use client";
import { useState, useTransition } from "react";
import type { PerfilEstilo } from "@videos-studio/core";
import { resumoDoVisual } from "@videos-studio/core/estilo-visual-meta";
import { EFEITOS_PADRAO } from "@videos-studio/core/efeitos-meta";
import { gerarVisualAction, ativarEstiloAction, excluirEstiloAction, medirEstiloAction, sugerirEfeitosAction } from "@/app/actions-estilos";

export function Estilos({ perfis, videos }: { perfis: PerfilEstilo[]; videos: { caminho: string; nome: string }[] }) {
  return (
    <div className="space-y-6">
      <Novo videos={videos} />
      <div className="space-y-3">
        {perfis.map((p) => (
          <Cartao key={p.id} p={p} />
        ))}
        {perfis.length === 0 && <p className="text-sm text-zinc-500">Nenhum estilo ainda. Sem estilo ativo, o plano de cortes segue só as regras padrão.</p>}
      </div>
      <p className="text-xs text-zinc-600">
        O sistema só mede o vídeo (ritmo, pausas, volume, cor) e guarda números. Não guarda o vídeo nem a fala dele, e não copia conteúdo. O estilo ativo orienta o ritmo do plano de cortes e, ao criar um episódio com ele, ajusta o visual daquele episódio (legendas, texto da tela, destaque e efeitos). Suas Configurações não mudam.
      </p>
    </div>
  );
}

function Novo({ videos }: { videos: { caminho: string; nome: string }[] }) {
  const [arquivo, setArquivo] = useState(videos[0]?.caminho ?? "");
  const [nome, setNome] = useState("");
  const [descrever, setDescrever] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "erro" | "aviso"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  if (videos.length === 0)
    return (
      <div className="rounded-xl border border-borda bg-painel p-4 text-sm text-zinc-400">
        Envie um vídeo de referência para a aba <strong>Referências</strong> da Biblioteca (arquivo, não link) e volte aqui para medir.
      </div>
    );
  return (
    <div className="rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">Medir um vídeo de referência</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select id="estilo-arquivo" value={arquivo} onChange={(e) => setArquivo(e.target.value)} className="min-w-0 max-w-full rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque">
          {videos.map((v) => (
            <option key={v.caminho} value={v.caminho}>{v.nome}</option>
          ))}
        </select>
        <input id="estilo-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do estilo (opcional)" className="w-60 rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque" />
        <button
          type="button"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              setMsg(null);
              const r = await medirEstiloAction(arquivo, nome, descrever);
              if (r.erro) setMsg({ tipo: "erro", texto: r.erro });
              else {
                setNome("");
                if (r.aviso) setMsg({ tipo: "aviso", texto: r.aviso });
              }
            })
          }
          className="ml-auto rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40"
        >
          {pendente ? "Medindo…" : "Medir"}
        </button>
      </div>
      <label className="mt-2 flex items-center gap-2 text-sm text-zinc-300">
        <input id="estilo-descrever" type="checkbox" checked={descrever} onChange={(e) => setDescrever(e.target.checked)} className="accent-[#ffd02e]" />
        Pedir ao Claude que descreva legendas, texto na tela e enquadramento <span className="text-zinc-500">(usa o seu plano, cerca de US$ 0,15)</span>
      </label>
      {pendente && <p className="mt-2 text-sm text-zinc-400">{descrever ? "Medindo e descrevendo. Pode levar um minuto." : "Medindo o vídeo. Leva alguns segundos."}</p>}
      {msg && <p className={`mt-2 text-sm ${msg.tipo === "erro" ? "text-red-400" : "text-amber-300"}`}>{msg.texto}</p>}
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wider text-zinc-500">{rotulo}</dt>
      <dd className="text-sm font-semibold tabular-nums">{valor}</dd>
    </div>
  );
}

function Cartao({ p }: { p: PerfilEstilo }) {
  const m = p.medidas;
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const agir = (fn: () => Promise<{ erro?: string }>) =>
    iniciar(async () => {
      setErro((await fn()).erro ?? "");
    });
  return (
    <article className={`rounded-xl border p-4 ${p.ativo ? "border-destaque/60 bg-destaque/5" : "border-borda bg-painel"}`} data-estilo={p.id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{p.nome}</h3>
          <p className="mt-0.5 truncate text-xs text-zinc-500">de {p.origem} · {m.formato} {m.largura}×{m.altura} · {Math.round(m.duracao)}s</p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${p.ativo ? "bg-destaque text-black" : "bg-white/10 text-zinc-400"}`}>{p.ativo ? "Ativo" : "Inativo"}</span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Dado rotulo="Trocas por minuto" valor={String(m.cortesPorMinuto)} />
        <Dado rotulo="Plano médio" valor={`${m.duracaoMediaPlano}s`} />
        <Dado rotulo="Primeira troca" valor={m.primeiroCorte === null ? "—" : `${m.primeiroCorte}s`} />
        <Dado rotulo="Pausas por minuto" valor={m.pausasPorMinuto === null ? "sem áudio" : String(m.pausasPorMinuto)} />
        <Dado rotulo="Silêncio" valor={m.proporcaoSilencio === null ? "—" : `${Math.round(m.proporcaoSilencio * 100)}%`} />
        <Dado rotulo="Volume" valor={m.volumeLufs === null ? "—" : `${m.volumeLufs} LUFS`} />
        <Dado rotulo="Brilho / saturação" valor={`${m.brilho} / ${m.saturacao}`} />
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-zinc-500">Cores</dt>
          <dd className="mt-1 flex gap-1">
            {m.coresDominantes.map((c) => (
              <span key={c} title={c} className="size-5 rounded border border-white/20" style={{ background: c }} />
            ))}
          </dd>
        </div>
      </dl>

      {p.descricao && (
        <ul className="mt-3 space-y-1 text-sm text-zinc-300">
          <li><strong className="text-zinc-400">Resumo:</strong> {p.descricao.resumo}</li>
          <li><strong className="text-zinc-400">Legendas:</strong> {p.descricao.legendas}</li>
          <li><strong className="text-zinc-400">Texto na tela:</strong> {p.descricao.textoNaTela}</li>
          <li><strong className="text-zinc-400">Enquadramento:</strong> {p.descricao.enquadramento}</li>
          <li><strong className="text-zinc-400">Transições:</strong> {p.descricao.transicoes}</li>
        </ul>
      )}
      <div className="mt-3 rounded-lg bg-white/[0.03] p-3" data-visual>
        <div className="flex items-center gap-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Visual deste estilo</h4>
          <button type="button" disabled={pendente} data-gerar-visual onClick={() => agir(() => gerarVisualAction(p.id))} className="ml-auto rounded-md border border-borda px-2.5 py-1 text-xs text-zinc-200 hover:border-destaque disabled:opacity-40">{pendente ? "O Claude está analisando…" : p.visual ? "↻ Refazer" : "✨ Gerar visual"}</button>
        </div>
        {p.visual ? (
          <>
            {resumoDoVisual(p.visual, (id) => EFEITOS_PADRAO.find((e) => e.id === id)?.nome ?? id).length ? (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-sm text-zinc-300">{resumoDoVisual(p.visual, (id) => EFEITOS_PADRAO.find((e) => e.id === id)?.nome ?? id).map((l) => <li key={l}>{l}</li>)}</ul>
            ) : <p className="mt-2 text-sm text-zinc-500">Este estilo não pede mudanças visuais: valem as suas Configurações.</p>}
            {p.visual.motivos.length > 0 && <details className="mt-2 text-xs text-zinc-500"><summary className="cursor-pointer">Por quê</summary><ul className="mt-1 list-disc space-y-0.5 pl-4">{p.visual.motivos.map((m) => <li key={m}>{m}</li>)}</ul></details>}
          </>
        ) : <p className="mt-2 text-xs text-zinc-500">Ao criar um episódio com este estilo, o visual (legendas, texto da tela, destaque e efeitos) é gerado automaticamente. Você pode gerar agora para conferir antes. Custa alguns centavos.</p>}
      </div>
      <p className="mt-2 text-xs text-zinc-600">Trocas de plano são uma estimativa pelo ffmpeg: efeitos suaves ou movimento forte na tela podem contar a mais ou a menos.</p>
      {erro && <p className="mt-2 text-sm text-red-400">{erro}</p>}
      {info && <p className="mt-2 text-sm text-emerald-400">{info}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {p.descricao && (
          <button
            type="button"
            disabled={pendente}
            title="O Claude lê a descrição acima e sugere efeitos que a biblioteca ainda não tem. Custa alguns centavos de dólar."
            onClick={() =>
              iniciar(async () => {
                setInfo(null);
                const r = await sugerirEfeitosAction(p.id);
                setErro(r.erro ?? "");
                if (!r.erro) setInfo(r.total ? `${r.total} sugestão(ões) de efeito. Veja e aceite em Efeitos.` : r.aviso ?? "Nenhuma sugestão nova.");
              })
            }
            className="rounded-lg border border-borda px-3 py-1.5 text-sm hover:border-destaque"
          >
            {pendente ? "Pensando…" : "Sugerir efeitos"}
          </button>
        )}
        {p.ativo ? (
          <button type="button" disabled={pendente} onClick={() => agir(() => ativarEstiloAction(null))} className="rounded-lg border border-borda px-3 py-1.5 text-sm hover:border-destaque">Desativar</button>
        ) : (
          <button type="button" disabled={pendente} onClick={() => agir(() => ativarEstiloAction(p.id))} className="rounded-lg bg-destaque px-3 py-1.5 text-sm font-bold text-black">Ativar</button>
        )}
        <button type="button" disabled={pendente} onClick={() => agir(() => excluirEstiloAction(p.id))} className="ml-auto text-sm text-zinc-500 hover:text-red-400">excluir</button>
      </div>
    </article>
  );
}
