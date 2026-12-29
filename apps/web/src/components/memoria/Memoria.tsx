"use client";
import { useRef, useState, useTransition } from "react";
import { CATEGORIAS, ROTULO_CATEGORIA, type Memoria as TMemoria, type Regra, type Sugestao } from "@videos-studio/core/memoria-meta";
import {
  aceitarSugestaoAction, adicionarRegraAction, aprenderAction, editarRegraAction, excluirRegraAction, exportarMemoriaAction, importarMemoriaAction, recusarSugestaoAction,
} from "@/app/actions-memoria";

type Msg = { tipo: "erro" | "ok"; texto: string } | null;
type Ep = { slug: string; titulo: string; aprovado: boolean };
const campo = "rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque";

export function Memoria({ memoria, episodios }: { memoria: TMemoria; episodios: Ep[] }) {
  const [msg, setMsg] = useState<Msg>(null);
  const aviso = (r: { erro?: string; aviso?: string }) => setMsg(r.erro ? { tipo: "erro", texto: r.erro } : r.aviso ? { tipo: "ok", texto: r.aviso } : null);
  return (
    <div className="space-y-6">
      {msg && <p className={`text-sm ${msg.tipo === "erro" ? "text-red-400" : "text-emerald-300"}`} role="status">{msg.texto}</p>}
      {memoria.sugestoes.length > 0 && <Sugestoes lista={memoria.sugestoes} aviso={aviso} />}
      <Aprender episodios={episodios} aviso={aviso} />
      <Regras regras={memoria.regras} aviso={aviso} />
      <p className="text-xs text-zinc-600">
        A memória fica só no seu computador (workspace/memoria). O Claude nunca grava regras sozinho: ele sugere a partir do que você ajustou, e você aceita, edita ou recusa. Só as regras ligadas entram nos pedidos ao Claude.
      </p>
    </div>
  );
}

function Sugestoes({ lista, aviso }: { lista: Sugestao[]; aviso: (r: { erro?: string; aviso?: string }) => void }) {
  return (
    <section className="rounded-xl border border-destaque/50 bg-destaque/5 p-4">
      <h2 className="text-sm font-semibold">Sugestões do Claude <span className="font-normal text-zinc-400">· você decide</span></h2>
      <ul className="mt-3 space-y-3">
        {lista.map((s) => (
          <Sugestao key={s.id} s={s} aviso={aviso} />
        ))}
      </ul>
    </section>
  );
}

function Sugestao({ s, aviso }: { s: Sugestao; aviso: (r: { erro?: string; aviso?: string }) => void }) {
  const [texto, setTexto] = useState(s.texto);
  const [pend, iniciar] = useTransition();
  return (
    <li className="rounded-lg bg-black/20 p-3" data-sugestao={s.id}>
      <p className="text-[11px] uppercase tracking-wider text-zinc-500">{ROTULO_CATEGORIA[s.categoria]} · do episódio {s.episodio}</p>
      <input aria-label="Texto da regra" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} className={`${campo} mt-1 w-full`} />
      {s.evidencia && <p className="mt-1.5 text-xs text-zinc-400">Por quê: {s.evidencia}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" disabled={pend || !texto.trim()} onClick={() => iniciar(async () => aviso(await aceitarSugestaoAction(s.id, texto)))} className="rounded-lg bg-destaque px-3 py-1.5 text-sm font-bold text-black disabled:opacity-40">Aceitar</button>
        <button type="button" disabled={pend} onClick={() => iniciar(async () => aviso(await recusarSugestaoAction(s.id)))} className="rounded-lg border border-borda px-3 py-1.5 text-sm text-zinc-300 hover:border-red-400">Recusar</button>
      </div>
    </li>
  );
}

function Aprender({ episodios, aviso }: { episodios: Ep[]; aviso: (r: { erro?: string; aviso?: string }) => void }) {
  const [slug, setSlug] = useState(episodios.find((e) => e.aprovado)?.slug ?? episodios[0]?.slug ?? "");
  const [forcar, setForcar] = useState(false);
  const [pend, iniciar] = useTransition();
  const atual = episodios.find((e) => e.slug === slug);
  return (
    <section className="rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">Aprender com um episódio</h2>
      <p className="mt-1 text-xs text-zinc-500">O Claude compara o plano que ele propôs com o que você aprovou e sugere regras. Custa centavos do seu plano.</p>
      {episodios.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500">Ainda não há episódio com plano de cortes.</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select id="memoria-episodio" value={slug} onChange={(e) => setSlug(e.target.value)} className={`${campo} max-w-full`}>
            {episodios.map((e) => (
              <option key={e.slug} value={e.slug}>{e.titulo}{e.aprovado ? "" : " (não aprovado)"}</option>
            ))}
          </select>
          {atual && !atual.aprovado && (
            <label className="flex items-center gap-1.5 text-xs text-zinc-300">
              <input type="checkbox" checked={forcar} onChange={(e) => setForcar(e.target.checked)} className="accent-[#ffd02e]" />
              aprender mesmo sem aprovação
            </label>
          )}
          <button type="button" disabled={pend || !slug || (!atual?.aprovado && !forcar)} onClick={() => iniciar(async () => aviso(await aprenderAction(slug, forcar)))} className="ml-auto rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">
            {pend ? "Comparando…" : "Aprender"}
          </button>
        </div>
      )}
    </section>
  );
}

function Regras({ regras, aviso }: { regras: Regra[]; aviso: (r: { erro?: string; aviso?: string }) => void }) {
  const [texto, setTexto] = useState("");
  const [cat, setCat] = useState("cortes");
  const [pend, iniciar] = useTransition();
  const arquivo = useRef<HTMLInputElement>(null);

  async function exportar() {
    const json = await exportarMemoriaAction();
    try {
      await navigator.clipboard.writeText(json);
      aviso({ aviso: "As regras foram copiadas. Cole num arquivo .json para guardar." });
    } catch {
      aviso({ erro: "Não consegui copiar. Use o comando `pnpm videos memoria exportar`." });
    }
  }
  return (
    <section>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold">Suas regras <span className="font-normal text-zinc-500">· {regras.filter((r) => r.ativa).length} ligada(s) de {regras.length}</span></h2>
        <div className="ml-auto flex gap-2">
          <input ref={arquivo} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) aviso(await importarMemoriaAction(await f.text())); e.target.value = ""; }} />
          <button type="button" onClick={exportar} className="rounded-lg border border-borda px-3 py-1 text-xs text-zinc-300 hover:border-destaque">Copiar regras</button>
          <button type="button" onClick={() => arquivo.current?.click()} className="rounded-lg border border-borda px-3 py-1 text-xs text-zinc-300 hover:border-destaque">Importar</button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 rounded-xl border border-borda bg-painel p-3">
        <select id="regra-categoria" value={cat} onChange={(e) => setCat(e.target.value)} className={campo} aria-label="Categoria">
          {CATEGORIAS.map((c) => (
            <option key={c} value={c}>{ROTULO_CATEGORIA[c]}</option>
          ))}
        </select>
        <input
          id="regra-texto"
          value={texto}
          maxLength={300}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && texto.trim() && !pend && iniciar(async () => { const r = await adicionarRegraAction(texto, cat); aviso(r); if (!r.erro) setTexto(""); })}
          placeholder='Escreva uma regra, ex.: "Deixe o gancho com no máximo 3 s"'
          className={`${campo} min-w-0 flex-1`}
        />
        <button type="button" disabled={pend || !texto.trim()} onClick={() => iniciar(async () => { const r = await adicionarRegraAction(texto, cat); aviso(r); if (!r.erro) setTexto(""); })} className="rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">Adicionar</button>
      </div>

      <ul className="mt-3 space-y-2">
        {regras.map((r) => (
          <Linha key={r.id + r.texto} r={r} aviso={aviso} />
        ))}
        {regras.length === 0 && <p className="text-sm text-zinc-500">Nenhuma regra ainda. Escreva a primeira acima, ou use &quot;Aprender com um episódio&quot; depois de aprovar um.</p>}
      </ul>
    </section>
  );
}

function Linha({ r, aviso }: { r: Regra; aviso: (x: { erro?: string; aviso?: string }) => void }) {
  const [texto, setTexto] = useState(r.texto);
  const [pend, iniciar] = useTransition();
  const salvar = (mud: { texto?: string; categoria?: string; ativa?: boolean }) => iniciar(async () => { const x = await editarRegraAction(r.id, mud); aviso(x); if (x.erro) setTexto(r.texto); });
  return (
    <li className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${r.ativa ? "border-borda bg-painel" : "border-borda/50 bg-painel/40 opacity-70"}`} data-regra={r.id}>
      <button type="button" role="switch" aria-checked={r.ativa} aria-label={r.ativa ? "Desligar regra" : "Ligar regra"} disabled={pend} onClick={() => salvar({ ativa: !r.ativa })} className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition ${r.ativa ? "bg-destaque" : "bg-white/15"}`}>
        <span className={`block size-4 rounded-full bg-white transition ${r.ativa ? "translate-x-4" : ""}`} />
      </button>
      <select aria-label="Categoria" value={r.categoria} disabled={pend} onChange={(e) => salvar({ categoria: e.target.value })} className={`${campo} py-1 text-xs`}>
        {CATEGORIAS.map((c) => (
          <option key={c} value={c}>{ROTULO_CATEGORIA[c]}</option>
        ))}
      </select>
      <input
        aria-label="Texto da regra"
        value={texto}
        maxLength={300}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => texto.trim() && texto !== r.texto && salvar({ texto })}
        className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 py-1 text-sm outline-none hover:border-borda focus:border-destaque"
      />
      {r.origem === "aprendida" && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-zinc-400" title={r.evidencia}>aprendida · {r.episodio}</span>}
      <button type="button" disabled={pend} onClick={() => iniciar(async () => aviso(await excluirRegraAction(r.id)))} className="text-xs text-zinc-500 hover:text-red-400">excluir</button>
    </li>
  );
}
