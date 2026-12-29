"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { PerfilEstilo } from "@videos-studio/core";
import { resumoDoVisual } from "@videos-studio/core/estilo-visual-meta";
import { EFEITOS_PADRAO } from "@videos-studio/core/efeitos-meta";
import { ESTILOS_PRONTOS } from "@videos-studio/core/estilos-prontos-meta";
import { GuiaDetalhado } from "./GuiaDetalhado";
import { PreviaDoEstilo } from "./PreviaDoEstilo";
import { adicionarEstiloProntoAction, copiarEstiloAction, gerarVisualAction, ativarEstiloAction, excluirEstiloAction, sugerirEfeitosAction } from "@/app/actions-estilos";

export function Estilos({ perfis, guias, videos, abaInicial = "meus" }: { perfis: PerfilEstilo[]; guias: Record<string, string | undefined>; videos: { caminho: string; nome: string }[]; abaInicial?: "meus" | "galeria" }) {
  const [aba, setAba] = useState<"meus" | "galeria">(abaInicial);
  const aba_ = (id: "meus" | "galeria", rotulo: string) => (
    <button type="button" onClick={() => setAba(id)} aria-pressed={aba === id} className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${aba === id ? "border-destaque bg-destaque/15 text-destaque" : "border-borda text-zinc-400 hover:text-zinc-200"}`}>{rotulo}</button>
  );
  return (
    <div className="space-y-6">
      <div className="flex gap-2">{aba_("meus", `Meus estilos (${perfis.length})`)}{aba_("galeria", `Galeria de estilos prontos (${ESTILOS_PRONTOS.length})`)}</div>
      {aba === "galeria" ? (
        <Galeria adicionados={new Set(perfis.map((p) => p.id))} />
      ) : (
        <>
          <Novo videos={videos} />
          <div className="space-y-3">
            {perfis.map((p) => (
              <Cartao key={p.id} p={p} guia={guias[p.id]} />
            ))}
            {perfis.length === 0 && <p className="text-sm text-zinc-500">Nenhum estilo ainda. Copie o de um vídeo acima ou adicione um da <button type="button" onClick={() => setAba("galeria")} className="text-destaque underline">galeria de estilos prontos</button>. Sem estilo ativo, o plano de cortes segue só as regras padrão.</p>}
          </div>
        </>
      )}
      <p className="text-xs text-zinc-600">
        O sistema só mede o vídeo (ritmo, pausas, volume, cor) e guarda números. Não guarda o vídeo nem a fala dele, e não copia conteúdo. O estilo ativo orienta o ritmo do plano de cortes e, ao criar um episódio com ele, ajusta o visual daquele episódio (legendas, texto da tela, destaque e efeitos). Suas Configurações não mudam.
      </p>
    </div>
  );
}

const nomeEfeito = (id: string) => EFEITOS_PADRAO.find((e) => e.id === id)?.nome ?? id;

/** Estilos que já vêm no app: veja a prévia e adicione aos seus com um clique. */
function Galeria({ adicionados }: { adicionados: Set<string> }) {
  const [pend, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [fazendo, setFazendo] = useState("");
  const router = useRouter();
  const adicionar = (id: string, depois?: boolean) =>
    iniciar(async () => {
      setErro(""); setFazendo(id);
      const r = await adicionarEstiloProntoAction(id);
      if (r.erro) return setErro(r.erro);
      if (depois && r.id) router.push(`/episodios/novo?estilo=${encodeURIComponent(r.id)}`);
    });
  return (
    <div>
      <p className="mb-4 text-sm text-zinc-400">Estilos prontos: ritmo, legendas, texto na tela, cor de destaque e efeitos já definidos. A prévia mostra onde ficam as legendas e o texto. Adicionar não ativa nada; o estilo só vale quando você o escolhe ao criar um episódio.</p>
      {erro && <p className="mb-3 text-sm text-red-400">{erro}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {ESTILOS_PRONTOS.map((e) => {
          const ja = adicionados.has(`pronto-${e.id}`);
          const linhas = resumoDoVisual(e.visual, nomeEfeito);
          return (
            <article key={e.id} data-pronto={e.id} className="flex gap-4 rounded-xl border border-borda bg-painel p-4">
              <PreviaDoEstilo visual={e.visual} plano={e.ritmo.duracaoMediaPlano} />
              <div className="flex min-w-0 flex-1 flex-col">
                <h3 className="font-semibold">{e.nome}</h3>
                <p className="mt-0.5 text-sm text-zinc-400">{e.resumo}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{e.tags.map((t) => <span key={t} className="rounded-full border border-borda px-2 py-0.5 text-[11px] text-zinc-400">{t}</span>)}</div>
                <p className="mt-2 text-xs text-zinc-500">Ritmo-alvo: ~{e.ritmo.cortesPorMinuto} trocas/min · plano médio {String(e.ritmo.duracaoMediaPlano).replace(".", ",")} s</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-zinc-400">{linhas.slice(0, 4).map((l) => <li key={l}>{l}</li>)}</ul>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                  {ja ? <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-medium text-emerald-300">✓ nos seus estilos</span> : (
                    <button type="button" disabled={pend} onClick={() => adicionar(e.id)} className="rounded-lg border border-borda px-3 py-1.5 text-sm hover:border-destaque disabled:opacity-40">{pend && fazendo === e.id ? "Adicionando…" : "Adicionar aos meus estilos"}</button>
                  )}
                  <button type="button" disabled={pend} onClick={() => adicionar(e.id, true)} className="rounded-lg bg-destaque px-3 py-1.5 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40">Usar em um novo episódio →</button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

interface ApiDesktop { escolher: (tipo: "roteiro" | "video" | "pasta") => Promise<string | null>; caminhoDoArquivo: (f: File) => string }
const nomeDe = (c: string) => c.split(/[\\/]/).filter(Boolean).pop() ?? c;

/** Copiar estilo: escolha um vídeo (clique ou arraste) e um botão faz o resto. */
function Novo({ videos }: { videos: { caminho: string; nome: string }[] }) {
  const [arquivo, setArquivo] = useState("");
  const [nome, setNome] = useState("");
  const [link, setLink] = useState("");
  const [completo, setCompleto] = useState(true);
  const [desktop, setDesktop] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "erro" | "aviso" | "ok"; texto: string; id?: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  useEffect(() => setDesktop(!!(window as unknown as { videosStudioDesktop?: ApiDesktop }).videosStudioDesktop), []);
  const api = () => (window as unknown as { videosStudioDesktop?: ApiDesktop }).videosStudioDesktop;

  const escolher = async () => { const c = await api()?.escolher("video"); if (c) { setMsg(null); setLink(""); setArquivo(c); } };
  const soltar = (e: React.DragEvent) => {
    e.preventDefault(); setSobre(false);
    const f = e.dataTransfer.files[0];
    if (f && api()) { setMsg(null); setLink(""); setArquivo(api()!.caminhoDoArquivo(f)); }
  };
  const campo = "rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque";

  return (
    <div className="rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">Copiar o estilo de um vídeo</h2>
      <p className="mt-0.5 text-xs text-zinc-500">Escolha um vídeo que você gosta. O sistema mede o ritmo, as pausas, o volume e a cor, e (se marcado) o Claude descreve legendas, texto na tela e efeitos. O vídeo original não é alterado nem copiado para outro lugar além da pasta Referências do projeto.</p>

      <div
        role={desktop ? "button" : undefined}
        tabIndex={desktop ? 0 : undefined}
        onClick={() => desktop && escolher()}
        onKeyDown={(e) => desktop && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), escolher())}
        onDragOver={(e) => { if (desktop) { e.preventDefault(); setSobre(true); } }}
        onDragLeave={() => setSobre(false)}
        onDrop={soltar}
        className={`mt-3 flex min-h-20 items-center gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition ${arquivo ? "border-emerald-500/40 bg-emerald-500/5" : sobre ? "border-destaque bg-destaque/10" : "border-borda"} ${desktop ? "cursor-pointer hover:border-destaque" : ""}`}
      >
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg text-lg ${arquivo ? "bg-emerald-500/20 text-emerald-300" : "bg-white/5 text-zinc-400"}`}>{arquivo ? "✓" : "🎬"}</span>
        <div className="min-w-0 flex-1">
          {arquivo ? <p className="truncate text-sm font-semibold">{nomeDe(arquivo)}</p> : desktop ? <><p className="text-sm font-semibold">Clique para escolher o vídeo de referência</p><p className="text-[11px] text-zinc-500">ou arraste o arquivo para cá</p></> : <p className="text-sm text-zinc-400">{videos.length ? "Escolha um vídeo da pasta Referências abaixo." : "Envie um vídeo para a aba Referências da Biblioteca e volte aqui."}</p>}
        </div>
        {arquivo && <button type="button" onClick={(e) => { e.stopPropagation(); setArquivo(""); }} className="shrink-0 rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-white/10">Remover</button>}
      </div>

      {videos.length > 0 && (
        <select id="estilo-arquivo" value={videos.some((v) => v.caminho === arquivo) ? arquivo : ""} onChange={(e) => setArquivo(e.target.value)} className={`${campo} mt-2 max-w-full`}>
          <option value="">{desktop ? "ou use um vídeo já enviado à pasta Referências…" : "Vídeo da pasta Referências…"}</option>
          {videos.map((v) => <option key={v.caminho} value={v.caminho}>{v.nome}</option>)}
        </select>
      )}

      <div className="mt-2 flex items-center gap-2">
        <input id="estilo-link" value={link} onChange={(e) => { setLink(e.target.value); if (e.target.value) setArquivo(""); }} placeholder="ou cole o link de um vídeo (YouTube, Shorts, site com vídeo…)" className={`${campo} min-w-0 flex-1`} />
      </div>
      {link.trim() && <p className="mt-1 text-[11px] text-zinc-500">O app baixa o vídeo só para medir o estilo (fica na pasta Referências, nunca entra em um episódio). Respeite os termos da plataforma. Instagram e TikTok costumam exigir login; nesse caso, baixe o vídeo e arraste o arquivo.</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input id="estilo-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do estilo (opcional)" className={`${campo} w-60`} />
        <button
          id="copiar-estilo"
          type="button"
          disabled={pendente || (!arquivo && !link.trim())}
          onClick={() => iniciar(async () => {
            setMsg(null);
            const r = await copiarEstiloAction(link.trim() || arquivo, nome, completo);
            if (r.erro) return setMsg({ tipo: "erro", texto: r.erro });
            setNome(""); setArquivo(""); setLink("");
            setMsg({ tipo: r.aviso ? "aviso" : "ok", texto: r.aviso ?? `Estilo "${r.nome}" copiado.`, id: r.id });
          })}
          className="ml-auto rounded-lg bg-destaque px-5 py-2 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40"
        >
          {pendente ? "Copiando…" : "Copiar estilo"}
        </button>
      </div>
      <label className="mt-2 flex items-center gap-2 text-sm text-zinc-300">
        <input id="estilo-descrever" type="checkbox" checked={completo} onChange={(e) => setCompleto(e.target.checked)} className="accent-[#ffd02e]" />
        Também pedir ao Claude a descrição e o visual do estilo <span className="text-zinc-500">(usa o seu plano, cerca de US$ 0,20; sem isso ficam só as medidas)</span>
      </label>
      {pendente && <p className="mt-2 text-sm text-zinc-400">{link.trim() ? "Baixando o vídeo… " : ""}{completo ? "Medindo e descrevendo o vídeo. Pode levar uns 2 minutos." : "Medindo o vídeo. Leva alguns segundos."}</p>}
      {msg && (
        <p className={`mt-2 text-sm ${msg.tipo === "erro" ? "text-red-400" : msg.tipo === "aviso" ? "text-amber-300" : "text-emerald-300"}`}>
          {msg.texto}{" "}
          {msg.id && <Link href={`/episodios/novo?estilo=${encodeURIComponent(msg.id)}`} className="font-semibold underline">Usar em um novo episódio →</Link>}
        </p>
      )}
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

function Cartao({ p, guia }: { p: PerfilEstilo; guia?: string }) {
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
        {p.visual && <PreviaDoEstilo visual={p.visual} plano={m.duracaoMediaPlano} largura="w-24" />}
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{p.nome}</h3>
          <p className="mt-0.5 truncate text-xs text-zinc-500">{p.pronto ? "estilo pronto · ritmo-alvo (não medido de um vídeo)" : `de ${p.origem} · ${m.formato} ${m.largura}×${m.altura} · ${Math.round(m.duracao)}s`}</p>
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
      {!p.pronto && <GuiaDetalhado id={p.id} guia={guia} />}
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
