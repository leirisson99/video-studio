"use client";
import { useMemo, useState, useTransition } from "react";
import { CATEGORIAS_EFEITO, ROTULO_CATEGORIA_EFEITO, ROTULO_ORIGEM, filtrarEfeitos, paginar, type CategoriaEfeito, type Efeito, type SugestaoEfeito } from "@videos-studio/core/efeitos-meta";
import { aceitarSugestaoEfeitoAction, ajustarEfeitoAction, criarEfeitoAction, excluirEfeitoAction, recusarSugestaoEfeitoAction, restaurarEfeitoAction } from "@/app/actions-efeitos";
import { Previa } from "./Previa";

const POR_PAGINA = 6;
const ROTULO_STATUS = { aplicado: "Aplicado no vídeo", parcial: "Versão simples", planejado: "Ainda não é aplicado" } as const;
const COR_STATUS = { aplicado: "bg-emerald-500/15 text-emerald-400", parcial: "bg-amber-500/15 text-amber-400", planejado: "bg-zinc-700/50 text-zinc-400" } as const;

export function Efeitos({ efeitos, sugestoes }: { efeitos: Efeito[]; sugestoes: SugestaoEfeito[] }) {
  const [categoria, setCategoria] = useState<CategoriaEfeito | "todas">("todas");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const [erro, setErro] = useState("");
  const [, iniciar] = useTransition();

  const filtrados = useMemo(() => filtrarEfeitos(efeitos, { categoria, busca }), [efeitos, categoria, busca]);
  const pg = paginar(filtrados, pagina, POR_PAGINA);
  const rodar = (fn: () => Promise<{ erro?: string }>) => iniciar(async () => setErro((await fn()).erro ?? ""));

  return (
    <div className="space-y-5">
      {sugestoes.length > 0 && (
        <section id="efeitos-sugestoes" className="space-y-2 rounded-xl border border-destaque/40 bg-destaque/5 p-4">
          <h2 className="text-sm font-semibold">Efeitos sugeridos <span className="font-normal text-zinc-500">· só entram na biblioteca se você aceitar</span></h2>
          {sugestoes.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-borda bg-fundo p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.efeito.nome} <span className="text-xs text-zinc-500">· {ROTULO_CATEGORIA_EFEITO[s.efeito.categoria]}</span></p>
                <p className="text-xs text-zinc-400">{s.efeito.descricao}</p>
                <p className="text-xs text-zinc-500">Por quê: {s.motivo}</p>
              </div>
              <button onClick={() => rodar(() => aceitarSugestaoEfeitoAction(s.id))} className="rounded-md bg-destaque px-3 py-1 text-xs font-medium text-white">Aceitar</button>
              <button onClick={() => rodar(() => recusarSugestaoEfeitoAction(s.id))} className="rounded-md border border-borda px-3 py-1 text-xs text-zinc-300">Recusar</button>
            </div>
          ))}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["todas", ...CATEGORIAS_EFEITO] as const).map((c) => (
          <button key={c} data-cat={c} onClick={() => { setCategoria(c); setPagina(1); }} className={`rounded-full border px-3 py-1 text-xs ${c === categoria ? "border-destaque bg-destaque/15 text-destaque" : "border-borda text-zinc-400 hover:bg-white/5"}`}>
            {c === "todas" ? "Todos" : ROTULO_CATEGORIA_EFEITO[c]}
          </button>
        ))}
        <input id="efeitos-busca" value={busca} onChange={(ev) => { setBusca(ev.target.value); setPagina(1); }} placeholder="Buscar efeito…" className="ml-auto w-56 rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque" />
      </div>
      {erro && <p className="text-xs text-red-400">{erro}</p>}

      <div id="efeitos-grade" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {pg.itens.map((ef) => <Cartao key={`${ef.id}-${ef.parametros.map((p) => p.valor).join(",")}`} ef={ef} rodar={rodar} />)}
        {pg.total === 0 && <p className="text-sm text-zinc-500">Nenhum efeito com esse filtro.</p>}
      </div>

      <div className="flex items-center justify-center gap-3 text-sm">
        <button id="efeitos-ant" disabled={pg.pagina <= 1} onClick={() => setPagina(pg.pagina - 1)} className="rounded-lg border border-borda px-3 py-1 disabled:opacity-40">← Anterior</button>
        <span id="efeitos-pagina" className="text-zinc-400">Página {pg.pagina} de {pg.paginas} · {pg.total} efeito(s)</span>
        <button id="efeitos-prox" disabled={pg.pagina >= pg.paginas} onClick={() => setPagina(pg.pagina + 1)} className="rounded-lg border border-borda px-3 py-1 disabled:opacity-40">Próxima →</button>
      </div>

      <Novo rodar={rodar} />
      <p className="text-xs text-zinc-600">
        A prévia é só uma ideia do movimento. Efeitos marcados como "Ainda não é aplicado" já estão no catálogo, com seus números, mas o render ainda não os usa: serão ligados aos poucos.
      </p>
    </div>
  );
}

function Cartao({ ef, rodar }: { ef: Efeito; rodar: (fn: () => Promise<{ erro?: string }>) => void }) {
  const [valores, setValores] = useState<Record<string, string>>(() => Object.fromEntries(ef.parametros.map((p) => [p.chave, String(p.valor)])));
  const mudou = ef.parametros.some((p) => Number(valores[p.chave]) !== p.valor);
  const salvar = () => rodar(() => ajustarEfeitoAction(ef.id, { valores: Object.fromEntries(ef.parametros.map((p) => [p.chave, Number(valores[p.chave])])) }));
  return (
    <div id={`efeito-${ef.id}`} className={`flex flex-col gap-2 rounded-xl border border-borda bg-painel p-3 ${ef.ativo ? "" : "opacity-60"}`}>
      <Previa efeito={ef} />
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{ef.nome}</h3>
          <p className="text-[11px] text-zinc-500">{ROTULO_CATEGORIA_EFEITO[ef.categoria]} · {ROTULO_ORIGEM[ef.origem]}</p>
        </div>
        <label className="flex items-center gap-1 text-xs text-zinc-400" title="Desligado: o efeito não é usado nos próximos vídeos">
          <input type="checkbox" checked={ef.ativo} onChange={(ev) => rodar(() => ajustarEfeitoAction(ef.id, { ativo: ev.target.checked }))} className="accent-destaque" />
          Ligado
        </label>
      </div>
      <span className={`self-start rounded px-1.5 py-0.5 text-[10px] ${COR_STATUS[ef.status]}`}>{ROTULO_STATUS[ef.status]}</span>
      <p className="text-xs text-zinc-400">{ef.descricao}</p>
      {ef.uso && <p className="text-xs text-zinc-500">Usar em: {ef.uso}</p>}
      {ef.fonte && <p className="text-xs text-zinc-500">Veio de: {ef.fonte}</p>}
      {ef.parametros.length > 0 && (
        <div className="space-y-1 border-t border-borda pt-2">
          {ef.parametros.map((p) => (
            <label key={p.chave} className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="flex-1">{p.rotulo}</span>
              <input data-param={`${ef.id}-${p.chave}`} type="number" step="any" value={valores[p.chave]} min={p.min} max={p.max} onChange={(ev) => setValores((v) => ({ ...v, [p.chave]: ev.target.value }))} className="w-20 rounded border border-borda bg-fundo px-1.5 py-0.5 text-right text-xs" />
              <span className="w-6 text-zinc-600">{p.unidade}</span>
            </label>
          ))}
          <div className="flex gap-2 pt-1">
            <button disabled={!mudou} onClick={salvar} className="rounded-md bg-destaque px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40">Salvar números</button>
            <button onClick={() => rodar(() => restaurarEfeitoAction(ef.id))} className="rounded-md border border-borda px-2.5 py-1 text-xs text-zinc-300">Padrão</button>
          </div>
        </div>
      )}
      {ef.origem !== "padrao" && (
        <button onClick={() => rodar(() => excluirEfeitoAction(ef.id))} className="self-start text-xs text-red-400 hover:underline">Excluir</button>
      )}
    </div>
  );
}

function Novo({ rodar }: { rodar: (fn: () => Promise<{ erro?: string }>) => void }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState<CategoriaEfeito>("texto");
  const [descricao, setDescricao] = useState("");
  const [uso, setUso] = useState("");
  if (!aberto) return <button id="efeito-novo" onClick={() => setAberto(true)} className="rounded-lg border border-dashed border-borda px-4 py-2 text-sm text-zinc-400 hover:bg-white/5">+ Anotar um efeito meu</button>;
  return (
    <div className="space-y-2 rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">Novo efeito</h2>
      <p className="text-xs text-zinc-500">Fica na biblioteca como anotação sua. Ele só passa a ser aplicado no vídeo quando o render souber fazê-lo.</p>
      <div className="flex flex-wrap gap-2">
        <input id="efeito-nome" value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Nome" className="w-56 rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm" />
        <select value={categoria} onChange={(ev) => setCategoria(ev.target.value as CategoriaEfeito)} className="rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm">
          {CATEGORIAS_EFEITO.map((c) => <option key={c} value={c}>{ROTULO_CATEGORIA_EFEITO[c]}</option>)}
        </select>
      </div>
      <textarea id="efeito-descricao" value={descricao} onChange={(ev) => setDescricao(ev.target.value)} placeholder="Como é o efeito?" rows={2} className="w-full rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm" />
      <input value={uso} onChange={(ev) => setUso(ev.target.value)} placeholder="Onde usar" className="w-full rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm" />
      <div className="flex gap-2">
        <button id="efeito-criar" disabled={!nome.trim()} onClick={() => { rodar(() => criarEfeitoAction({ nome, categoria, descricao, uso })); setAberto(false); setNome(""); setDescricao(""); setUso(""); }} className="rounded-md bg-destaque px-3 py-1 text-xs font-medium text-white disabled:opacity-40">Guardar</button>
        <button onClick={() => setAberto(false)} className="rounded-md border border-borda px-3 py-1 text-xs text-zinc-300">Cancelar</button>
      </div>
    </div>
  );
}
