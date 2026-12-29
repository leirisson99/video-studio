"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { adicionarSomAction, aplicarSonsAction, editarSomAction, removerSomAction, sugerirSonsAction } from "@/app/actions-sons";
import { Icone } from "./Icones";
import { timecode } from "./Monitor";
import { volumeLinear, type DadosSons } from "./tiposSom";

const tocar = (url: string, db: number) => {
  const a = new Audio(url);
  a.volume = volumeLinear(Math.max(db, -14)); // para ouvir sozinho, sem ficar baixo demais
  void a.play().catch(() => undefined);
};

interface Status { rodando: boolean; erro: boolean; log: string }

/** Aba Áudio do editor: efeitos sonoros do episódio. */
export function PainelSons({ slug, sons, tempo, aoBuscar, aoVivo, aoVivoLigado }: { slug: string; sons: DadosSons; tempo: number; aoBuscar: (t: number) => void; aoVivo: boolean; aoVivoLigado: (v: boolean) => void }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  const [escolha, setEscolha] = useState(sons.catalogo[0]?.valor ?? "");
  const [volume, setVolume] = useState(-20);
  const [pend, iniciar] = useTransition();
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let vivo = true;
    let era = false;
    const consultar = async () => {
      const s: Status = await (await fetch(`/api/tarefa/${slug}/aplicar-sons`, { cache: "no-store" })).json();
      if (!vivo) return;
      setStatus(s);
      if (era && !s.rodando) router.refresh();
      era = s.rodando;
    };
    void consultar();
    const t = setInterval(consultar, 2000);
    return () => { vivo = false; clearInterval(t); };
  }, [slug, router]);

  const aviso = (r: { erro?: string; aviso?: string }) => setMsg(r.erro ? { tipo: "erro", texto: r.erro } : r.aviso ? { tipo: "ok", texto: r.aviso } : null);
  const aplicando = status?.rodando;
  const item = sons.catalogo.find((c) => c.valor === escolha);

  function adicionar() {
    if (!item) return;
    const fonte = item.valor.startsWith("g:") ? ({ tipo: "gerado", id: item.valor.slice(2) } as const) : ({ tipo: "biblioteca", caminho: item.valor.slice(2) } as const);
    iniciar(async () => aviso(await adicionarSomAction(slug, Math.round(tempo * 100) / 100, fonte, volume)));
  }

  return (
    <div className="space-y-3 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Efeitos sonoros</h3>
        <button type="button" disabled={pend} onClick={() => iniciar(async () => aviso(await sugerirSonsAction(slug)))} className="ml-auto rounded-md border border-borda px-2.5 py-1 text-xs text-zinc-200 hover:border-destaque disabled:opacity-40" title="Um pop em cada texto na tela e um whoosh em cada troca de bloco, em volume baixo">Sugerir efeitos</button>
      </div>

      {(sons.pendente || aplicando || status?.erro) && (
        <div className="rounded-lg border border-amber-400/40 bg-amber-400/5 p-3">
          <p className="text-xs text-zinc-300">
            {aplicando ? "Misturando os efeitos no vídeo…" : status?.erro ? "A mistura falhou. Veja o log abaixo." : "Os efeitos mudaram e ainda não estão no vídeo. Leva alguns segundos."}
          </p>
          {!aplicando && (
            <button type="button" disabled={pend} onClick={() => iniciar(async () => { await aplicarSonsAction(slug); })} className="mt-2 rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40">Aplicar no vídeo</button>
          )}
          {status?.erro && !aplicando && status.log && <pre className="mt-2 max-h-28 overflow-auto rounded bg-black/60 p-2 text-[10px] text-zinc-400">{status.log}</pre>}
        </div>
      )}

      {sons.aoVivo && sons.cues.length > 0 && (
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={aoVivo} onChange={(e) => aoVivoLigado(e.target.checked)} className="accent-[#ffd02e]" />
          Ouvir os efeitos ao reproduzir
        </label>
      )}

      <div className="rounded-lg bg-white/5 p-3">
        <p className="text-[11px] font-medium text-zinc-400">Adicionar na cabeça de reprodução ({timecode(tempo)})</p>
        <div className="mt-2 flex gap-1.5">
          <select id="som-escolha" value={escolha} onChange={(e) => setEscolha(e.target.value)} className="min-w-0 flex-1 rounded-md border border-borda bg-fundo px-2 py-1 text-xs outline-none focus:border-destaque">
            <optgroup label="Gerados no computador">
              {sons.catalogo.filter((c) => c.grupo === "gerado").map((c) => (
                <option key={c.valor} value={c.valor}>{c.nome}</option>
              ))}
            </optgroup>
            {sons.catalogo.some((c) => c.grupo === "biblioteca") && (
              <optgroup label="Sua biblioteca (Sons)">
                {sons.catalogo.filter((c) => c.grupo === "biblioteca").map((c) => (
                  <option key={c.valor} value={c.valor}>{c.nome}</option>
                ))}
              </optgroup>
            )}
          </select>
          <button type="button" onClick={() => item && tocar(item.url, volume)} title="Ouvir" aria-label="Ouvir o som escolhido" className="grid size-7 place-items-center rounded-md border border-borda text-zinc-300 hover:border-destaque">{Icone.play({ className: "size-3.5" })}</button>
        </div>
        {item?.descricao && <p className="mt-1 text-[11px] text-zinc-500">{item.descricao}</p>}
        <div className="mt-2 flex items-center gap-2">
          <input type="range" aria-label="Volume do efeito" min={-40} max={-6} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="h-1 flex-1 accent-[#ffd02e]" />
          <span className="w-12 text-right font-mono text-[11px] text-zinc-400">{volume} dB</span>
          <button type="button" disabled={pend || !item} onClick={adicionar} className="rounded-md bg-destaque px-2.5 py-1 text-xs font-bold text-black disabled:opacity-40">Adicionar</button>
        </div>
      </div>

      {msg && <p className={`text-xs ${msg.tipo === "erro" ? "text-red-400" : "text-emerald-300"}`} role="status">{msg.texto}</p>}

      <ul className="space-y-1.5">
        {sons.cues.map((c) => (
          <li key={c.id} className="rounded-lg bg-white/5 px-3 py-2" data-cue={c.id}>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => aoBuscar(c.tempo)} className="font-mono text-[11px] text-zinc-300 hover:text-white" title="Ir para este ponto">{timecode(c.tempo)}</button>
              <span className="min-w-0 flex-1 truncate font-medium">{c.nome}</span>
              <button type="button" onClick={() => tocar(c.url, c.volumeDb)} aria-label={`Ouvir ${c.nome}`} className="text-zinc-400 hover:text-white">{Icone.play({ className: "size-3.5" })}</button>
              <button type="button" disabled={pend} onClick={() => iniciar(async () => aviso(await removerSomAction(slug, c.id)))} aria-label={`Remover ${c.nome}`} className="text-zinc-500 hover:text-red-400">{Icone.lixeira({ className: "size-3.5" })}</button>
            </div>
            {c.motivo && <p className="mt-0.5 truncate text-[11px] text-zinc-500" title={c.motivo}>{c.motivo}</p>}
            <div className="mt-1 flex items-center gap-2">
              <input
                type="range"
                aria-label={`Volume de ${c.nome}`}
                min={-40}
                max={-6}
                defaultValue={Math.max(-40, Math.min(-6, c.volumeDb))}
                key={`${c.id}-${c.volumeDb}`}
                onPointerUp={(e) => iniciar(async () => aviso(await editarSomAction(slug, c.id, { volumeDb: Number((e.target as HTMLInputElement).value) })))}
                onKeyUp={(e) => iniciar(async () => aviso(await editarSomAction(slug, c.id, { volumeDb: Number((e.target as HTMLInputElement).value) })))}
                className="h-1 flex-1 accent-[#ffd02e]"
              />
              <span className="w-12 text-right font-mono text-[10px] text-zinc-500">{c.volumeDb} dB</span>
            </div>
          </li>
        ))}
        {sons.cues.length === 0 && <p className="text-xs text-zinc-500">Nenhum efeito ainda. Use &quot;Sugerir efeitos&quot; ou adicione na cabeça de reprodução.</p>}
      </ul>
      <p className="text-[11px] text-zinc-600">Os sons &quot;gerados&quot; são criados pelo seu computador, sem direitos autorais. A voz não muda de volume.</p>
    </div>
  );
}
