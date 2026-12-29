"use client";
import { useState, useTransition, type ReactNode } from "react";
import { ETAPAS_CONEXAO, ROTULO_ETAPA_CONEXAO, type Conexao, type EtapaConexao } from "@videos-studio/core/conexoes-meta";
import { adicionarConexaoAction, atualizarConexaoAction, excluirConexaoAction, testarConexaoAction } from "@/app/actions-conexoes";

interface Item { conexao: Conexao; avisos: string[] }

const Plug = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 01-10 0zM12 16v5" /></svg>
);
const Spinner = () => <span className="inline-block size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />;

/** Interruptor liga/desliga. */
function Interruptor({ ligado, aoMudar, desabilitado, rotulo, dados }: { ligado: boolean; aoMudar: (v: boolean) => void; desabilitado?: boolean; rotulo: string; dados?: Record<string, string> }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} disabled={desabilitado} onClick={() => aoMudar(!ligado)} {...dados}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${ligado ? "bg-destaque" : "bg-white/15"}`}>
      <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${ligado ? "translate-x-5" : ""}`} />
    </button>
  );
}

export function Conexoes({ itens }: { itens: Item[] }) {
  const [aberto, setAberto] = useState(false);
  const ligadas = itens.filter((i) => i.conexao.ativa).length;
  const ferramentas = itens.reduce((n, i) => n + (i.conexao.ativa ? i.conexao.permitidas.length : 0), 0);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex gap-3">
          <Numero valor={itens.length} rotulo="conexões" />
          <Numero valor={ligadas} rotulo="ligadas" destaque={ligadas > 0} />
          <Numero valor={ferramentas} rotulo="ferramentas em uso" destaque={ferramentas > 0} />
        </div>
        <button id="cx-nova" onClick={() => setAberto((a) => !a)} className="ml-auto flex items-center gap-2 rounded-lg bg-destaque px-4 py-2 text-sm font-bold text-black hover:brightness-110">
          <span className="text-lg leading-none">{aberto ? "×" : "+"}</span> {aberto ? "Fechar" : "Adicionar conexão"}
        </button>
      </div>

      <Passos />
      {aberto && <Nova aoFechar={() => setAberto(false)} />}

      <div className="space-y-4">
        {itens.map((i) => <Cartao key={i.conexao.id} item={i} />)}
      </div>

      {itens.length === 0 && !aberto && (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-borda px-6 py-14 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-destaque/10 text-destaque"><Plug className="size-8" /></span>
          <h2 className="mt-4 text-lg font-semibold">Nenhuma conexão ainda</h2>
          <p className="mt-1 max-w-md text-sm text-zinc-500">Conecte o Videos Studio a outro serviço que fale MCP. O Claude passa a usar as ferramentas dele quando você ligar. Sem conexões, tudo funciona do jeito padrão.</p>
          <button onClick={() => setAberto(true)} className="mt-5 rounded-lg bg-destaque px-5 py-2 text-sm font-bold text-black hover:brightness-110">Adicionar a primeira conexão</button>
        </div>
      )}

      <details className="group rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-4 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-amber-200">
          <span className="grid size-5 place-items-center rounded-full bg-amber-500/20 text-xs">!</span> O que cuidar antes de conectar
          <span className="ml-auto text-xs text-amber-300/60 group-open:hidden">mostrar</span>
        </summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-amber-200/80">
          <li>Um servidor do tipo <em>comando</em> é um programa que roda no seu computador. Só cadastre os que você confia.</li>
          <li>Ao ligar, o Claude pode chamar as ferramentas liberadas no plano, na capa ou no carrossel, e o serviço externo recebe o que ele enviar. Libere só o necessário.</li>
          <li>A conexão não aprova o plano nem faz a renderização final: essas etapas continuam sendo suas.</li>
          <li>Ela entrega ferramentas ao Claude nas etapas de texto. Não traz arquivos (vídeos, takes) para dentro do projeto sozinha.</li>
        </ul>
      </details>
    </div>
  );
}

function Numero({ valor, rotulo, destaque }: { valor: number; rotulo: string; destaque?: boolean }) {
  return (
    <div className="rounded-xl border border-borda bg-painel px-4 py-2">
      <p className={`text-xl font-bold leading-tight ${destaque ? "text-destaque" : ""}`}>{valor}</p>
      <p className="text-[11px] text-zinc-500">{rotulo}</p>
    </div>
  );
}

function Passos() {
  const passos = [
    ["1", "Cadastre", "Comando local ou endereço https do servidor."],
    ["2", "Teste e libere", "Veja as ferramentas e marque só as que o Claude pode usar."],
    ["3", "Ligue", "Escolha as etapas: plano, capa ou carrossel."],
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {passos.map(([n, t, d]) => (
        <li key={n} className="flex gap-3 rounded-xl border border-borda bg-painel p-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-destaque/15 text-sm font-bold text-destaque">{n}</span>
          <span><span className="block text-sm font-semibold">{t}</span><span className="block text-xs text-zinc-500">{d}</span></span>
        </li>
      ))}
    </ol>
  );
}

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2 text-sm outline-none transition focus:border-destaque";

function Rotulo({ texto, dica, children }: { texto: string; dica?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-zinc-300">{texto}</span>
      {children}
      {dica && <span className="block text-[11px] text-zinc-600">{dica}</span>}
    </label>
  );
}

function Nova({ aoFechar }: { aoFechar: () => void }) {
  const [f, setF] = useState({ nome: "", tipo: "stdio" as "stdio" | "http", comando: "", args: "", env: "", url: "", headers: "" });
  const [erro, setErro] = useState("");
  const [pend, iniciar] = useTransition();
  return (
    <div className="rounded-2xl border border-destaque/40 bg-painel p-5 shadow-lg shadow-black/20">
      <h2 className="text-base font-semibold">Nova conexão</h2>
      <p className="text-xs text-zinc-500">Ela é criada desligada. Você testa, escolhe as ferramentas e só então liga.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Rotulo texto="Nome"><input id="cx-nome" placeholder="Ex.: Meu serviço" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} className={campo} /></Rotulo>
        <div className="space-y-1">
          <span className="text-xs font-medium text-zinc-300">Como o servidor é acessado</span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-fundo p-1" role="radiogroup">
            {([["stdio", "Comando local"], ["http", "Endereço https"]] as const).map(([v, r]) => (
              <button key={v} role="radio" aria-checked={f.tipo === v} onClick={() => setF({ ...f, tipo: v })} className={`rounded-md py-1.5 text-xs font-medium transition ${f.tipo === v ? "bg-destaque text-black" : "text-zinc-400 hover:text-zinc-200"}`}>{r}</button>
            ))}
          </div>
        </div>
        {f.tipo === "stdio" ? (
          <>
            <Rotulo texto="Comando" dica="O programa que inicia o servidor."><input id="cx-comando" placeholder="npx" value={f.comando} onChange={(e) => setF({ ...f, comando: e.target.value })} className={`${campo} font-mono`} /></Rotulo>
            <Rotulo texto="Argumentos" dica="Um por linha."><textarea id="cx-args" rows={3} placeholder={"-y\nnome-do-pacote"} value={f.args} onChange={(e) => setF({ ...f, args: e.target.value })} className={`${campo} font-mono`} /></Rotulo>
            <div className="md:col-span-2"><Rotulo texto="Variáveis (opcional)" dica="CHAVE=valor, uma por linha. Chaves e tokens ficam guardados em texto na sua máquina."><textarea id="cx-env" rows={2} placeholder="MINHA_CHAVE=abc123" value={f.env} onChange={(e) => setF({ ...f, env: e.target.value })} className={`${campo} font-mono`} /></Rotulo></div>
          </>
        ) : (
          <>
            <div className="md:col-span-2"><Rotulo texto="Endereço" dica="Precisa começar com https:// (http:// só para localhost)."><input id="cx-url" placeholder="https://servidor.exemplo.com/mcp" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} className={`${campo} font-mono`} /></Rotulo></div>
            <div className="md:col-span-2"><Rotulo texto="Cabeçalhos (opcional)" dica="CHAVE=valor, um por linha. Ex.: Authorization=Bearer …"><textarea id="cx-headers" rows={2} value={f.headers} onChange={(e) => setF({ ...f, headers: e.target.value })} className={`${campo} font-mono`} /></Rotulo></div>
          </>
        )}
      </div>
      {erro && <p id="cx-erro" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}
      <div className="mt-4 flex gap-2">
        <button id="cx-criar" disabled={pend} onClick={() => iniciar(async () => { const r = await adicionarConexaoAction(f); setErro(r.erro ?? ""); if (!r.erro) aoFechar(); })} className="rounded-lg bg-destaque px-5 py-2 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40">Guardar conexão</button>
        <button onClick={aoFechar} className="rounded-lg border border-borda px-4 py-2 text-sm text-zinc-300 hover:bg-white/5">Cancelar</button>
      </div>
    </div>
  );
}

function Cartao({ item }: { item: Item }) {
  const { conexao: c, avisos } = item;
  const [erro, setErro] = useState("");
  const [pend, iniciar] = useTransition();
  const [etapas, setEtapas] = useState<EtapaConexao[]>(c.etapas);
  const [permitidas, setPermitidas] = useState<string[]>(c.permitidas);
  const agir = (fn: () => Promise<{ erro?: string }>, aoErro?: () => void) => iniciar(async () => { const r = await fn(); setErro(r.erro ?? ""); if (r.erro) aoErro?.(); });
  const alvo = c.tipo === "stdio" ? [c.comando, ...c.args].join(" ") : c.url;
  const segredos = Object.entries({ ...c.env, ...c.headers });
  const todas = c.descobertas.length;

  return (
    <article id={`cx-${c.id}`} className={`overflow-hidden rounded-2xl border bg-painel transition ${c.ativa ? "border-destaque/50" : "border-borda"}`}>
      <header className="flex items-center gap-4 p-4">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${c.ativa ? "bg-destaque text-black" : "bg-white/10 text-zinc-400"}`}><Plug /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-semibold">{c.nome}</h3>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">{c.tipo === "stdio" ? "comando" : "https"}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${c.ativa ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-zinc-500"}`}>{c.ativa ? "● ligada" : "desligada"}</span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500" title={alvo}>{alvo}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-zinc-500 sm:inline">{c.ativa ? "Ligada" : "Ligar"}</span>
          <Interruptor ligado={c.ativa} desabilitado={pend} rotulo={`Ligar ${c.nome}`} dados={{ "data-ligar": c.id }} aoMudar={(v) => agir(() => atualizarConexaoAction(c.id, { ativa: v }))} />
        </div>
      </header>

      <div className="grid gap-5 border-t border-borda p-4 lg:grid-cols-[260px_1fr]">
        <div className="space-y-4">
          <section>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Etapas</h4>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ETAPAS_CONEXAO.map((e) => {
                const on = etapas.includes(e);
                return (
                  <button key={e} aria-pressed={on} onClick={() => { const n = on ? etapas.filter((x) => x !== e) : [...etapas, e]; setEtapas(n); agir(() => atualizarConexaoAction(c.id, { etapas: n }), () => setEtapas(c.etapas)); }}
                    className={`rounded-full border px-3 py-1 text-xs transition ${on ? "border-destaque bg-destaque/15 text-destaque" : "border-borda text-zinc-400 hover:bg-white/5"}`}>
                    {on && "✓ "}{ROTULO_ETAPA_CONEXAO[e]}
                  </button>
                );
              })}
            </div>
          </section>
          {segredos.length > 0 && (
            <section>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Segredos guardados</h4>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {segredos.map(([k, v]) => <span key={k} className="rounded-md bg-white/5 px-2 py-1 font-mono text-[10px] text-zinc-400" title="Valor mascarado">🔒 {k}={v}</span>)}
              </div>
            </section>
          )}
        </div>

        <section>
          <div className="flex items-center gap-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Ferramentas que o Claude pode chamar</h4>
            {todas > 0 && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300">{permitidas.length} de {todas} liberadas</span>}
            <button data-testar={c.id} disabled={pend} onClick={() => agir(() => testarConexaoAction(c.id))}
              className="ml-auto flex items-center gap-2 rounded-lg border border-borda px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-destaque disabled:opacity-60"
              title={c.tipo === "stdio" ? "Executa o comando e lista as ferramentas. Nenhuma é chamada." : "Conecta e lista as ferramentas. Nenhuma é chamada."}>
              {pend ? <><Spinner /> Conectando…</> : todas ? "↻ Testar de novo" : "Testar e listar"}
            </button>
          </div>
          {todas === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-borda px-4 py-6 text-center text-xs text-zinc-500">Ainda não testada. Clique em “Testar e listar” para ver o que este servidor oferece.</div>
          ) : (
            <ul className="mt-3 grid gap-2 xl:grid-cols-2">
              {c.descobertas.map((d) => {
                const on = permitidas.includes(d.nome);
                return (
                  <li key={d.nome} className={`flex items-start gap-3 rounded-xl border p-3 transition ${on ? "border-destaque/40 bg-destaque/[0.06]" : "border-borda bg-fundo/40"}`}>
                    <Interruptor ligado={on} rotulo={`Liberar ${d.nome}`} dados={{ "data-ferramenta": `${c.id}-${d.nome}` }} aoMudar={(v) => { const n = v ? [...permitidas, d.nome] : permitidas.filter((x) => x !== d.nome); setPermitidas(n); agir(() => atualizarConexaoAction(c.id, { permitidas: n }), () => setPermitidas(c.permitidas)); }} />
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-zinc-100">{d.nome}</p>
                      {d.descricao && <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-500" title={d.descricao}>{d.descricao}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {(avisos.length > 0 || erro) && (
        <div className="space-y-2 border-t border-borda px-4 py-3">
          {erro && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}
          {avisos.length > 0 && (
            <details className="text-xs text-amber-300/90">
              <summary className="cursor-pointer select-none">⚠ {avisos.length} aviso(s)</summary>
              <ul className="mt-2 space-y-1 pl-4">{avisos.map((a) => <li key={a} className="list-disc">{a}</li>)}</ul>
            </details>
          )}
        </div>
      )}
      <footer className="flex border-t border-borda px-4 py-2">
        <button onClick={() => agir(() => excluirConexaoAction(c.id))} className="ml-auto text-xs text-zinc-500 transition hover:text-red-400">Excluir conexão</button>
      </footer>
    </article>
  );
}
