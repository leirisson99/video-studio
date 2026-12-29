"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Operacao } from "@videos-studio/core/edicao-ia-meta";
import { pedirEdicaoAction, type PropostaDeEdicao } from "@/app/actions";
import { esperar, usePonteiro } from "../Ponteiro";

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const q = (nome: string) => document.querySelector<HTMLElement>(`[data-pt="${nome}"]`);

/** Espera até a condição valer (a tela atualiza depois da ação no servidor). */
async function ate(cond: () => boolean, ms = 9000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("A tela demorou a atualizar. Confira o plano e tente de novo.");
    await esperar(80);
  }
  await esperar(120);
}
function escrever(el: HTMLInputElement, v: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const descrever = (o: Operacao) => (o.tipo === "remover" ? `Remover o trecho ${o.trecho} de ${o.bloco}` : `Tirar ${o.de?.toFixed(2)}s–${o.ate?.toFixed(2)}s do trecho ${o.trecho} de ${o.bloco}`);

/**
 * Pede ao Claude mudanças nos cortes em linguagem natural. Ele só propõe; ao aceitar, o cursor percorre a tela
 * (seleciona o trecho, escreve nos campos, clica nos botões) e cada passo usa os mesmos botões que você usaria.
 */
export function PedirAoClaude({ slug }: { slug: string }) {
  const [pedido, setPedido] = useState("");
  const [proposta, setProposta] = useState<PropostaDeEdicao | null>(null);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState("");
  const [ligado, setLigado] = useState(true);
  const [fazendo, setFazendo] = useState<string | null>(null);
  const [pend, iniciar] = useTransition();
  const parar = useRef(false);
  const { api, overlay } = usePonteiro(ligado);
  useEffect(() => { try { if (localStorage.getItem("ponteiro") === "off") setLigado(false); } catch {} }, []);

  const pedir = () =>
    iniciar(async () => {
      setErro(""); setFeito(""); setProposta(null);
      const r = await pedirEdicaoAction(slug, pedido);
      if ("erro" in r) setErro(r.erro); else setProposta(r);
    });

  async function selecionar(bloco: string, trecho: number) {
    const nome = `clip-${bloco}-${trecho - 1}`;
    await ate(() => !!q(nome));
    await api.ir(q(nome), "Claude");
    await api.clicar();
    q(nome)!.click();
    await ate(() => {
      const i = q("inicio") as HTMLInputElement | null;
      const f = q("fim") as HTMLInputElement | null;
      if (!i || !f) return false;
      const alvo = q(nome)!.dataset.origem?.split("-").map(Number); // "início-fim" do trecho clicado
      return !!alvo && Math.abs(Number(i.value) - alvo[0]) < 0.002 && Math.abs(Number(f.value) - alvo[1]) < 0.002;
    });
  }
  async function preencher(campo: string, valor: number) {
    const el = q(campo) as HTMLInputElement;
    await api.ir(el, "Claude");
    el.select?.();
    await api.digitar(el, String(r3(valor)), (t) => escrever(el, t));
  }
  async function apertar(botao: string) {
    const el = q(botao) as HTMLButtonElement;
    await api.ir(el, "Claude");
    await api.clicar();
    el.click();
  }
  const trechosDoBloco = (bloco: string) => document.querySelectorAll(`[data-pt^="clip-${bloco}-"]`).length;

  async function executar(op: Operacao) {
    const { bloco, trecho } = op;
    await selecionar(bloco, trecho);
    if (op.tipo === "remover") {
      const antes = trechosDoBloco(bloco);
      await apertar("remover");
      await ate(() => trechosDoBloco(bloco) < antes);
      return;
    }
    const a = q(`clip-${bloco}-${trecho - 1}`)!.dataset.origem!.split("-").map(Number);
    const de = op.de!, fim = op.ate!;
    const sobraAntes = de - a[0] >= 0.1, sobraDepois = a[1] - fim >= 0.1;
    if (!sobraAntes && !sobraDepois) { await apertar("remover"); return; }
    if (!sobraAntes) { await preencher("inicio", fim); await apertar("salvar-ajuste"); await ate(() => q(`clip-${bloco}-${trecho - 1}`)?.dataset.origem === `${r3(fim)}-${a[1]}`); return; }
    if (!sobraDepois) { await preencher("fim", de); await apertar("salvar-ajuste"); await ate(() => q(`clip-${bloco}-${trecho - 1}`)?.dataset.origem === `${a[0]}-${r3(de)}`); return; }
    // no meio: divide em "de" e corta o começo do segundo pedaço até "ate"
    const antes = trechosDoBloco(bloco);
    await preencher("divisao", de);
    await apertar("dividir");
    await ate(() => trechosDoBloco(bloco) > antes);
    await selecionar(bloco, trecho + 1);
    await preencher("inicio", fim);
    await apertar("salvar-ajuste");
    await ate(() => q(`clip-${bloco}-${trecho}`)?.dataset.origem === `${r3(fim)}-${a[1]}`);
  }

  async function aplicar() {
    if (!proposta) return;
    const ops = proposta.operacoes;
    setProposta(null); setErro(""); parar.current = false;
    let n = 0;
    try {
      for (const op of ops) {
        if (parar.current) break;
        setFazendo(`${n + 1} de ${ops.length}: ${descrever(op)}`);
        await executar(op);
        n++;
      }
      setFeito(parar.current ? `Parei depois de ${n} mudança(s).` : `Pronto: ${n} mudança(s) feita(s). Use ↶ na barra da linha do tempo para desfazer, uma etapa por vez. Depois clique em "Aplicar edições" para refazer a prévia.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      api.esconder();
      setFazendo(null);
    }
  }

  return (
    <section className="rounded-lg border border-destaque/30 bg-destaque/[0.04] p-3">
      <div className="flex items-center gap-2">
        <span>✨</span>
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-destaque">Pedir ao Claude</h3>
        <label className="ml-auto flex cursor-pointer items-center gap-1 text-[10px] text-zinc-500" title="Mostra o cursor animado enquanto o Claude edita">
          <input type="checkbox" checked={ligado} onChange={(e) => { setLigado(e.target.checked); try { localStorage.setItem("ponteiro", e.target.checked ? "on" : "off"); } catch {} }} className="accent-[#ffd02e]" /> ponteiro
        </label>
      </div>
      <textarea data-pt="pedido" rows={2} value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Ex.: tire a pausa e o “éé” do Gancho" className="mt-2 w-full rounded-md border border-borda bg-black/40 px-2.5 py-1.5 text-xs outline-none focus:border-destaque" />
      <button id="pedir-edicao" disabled={pend || !!fazendo || !pedido.trim()} onClick={pedir} className="mt-1.5 w-full rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40">{pend ? "O Claude está lendo os trechos…" : "Pedir"}</button>
      {erro && <p className="mt-2 rounded bg-red-500/10 px-2 py-1.5 text-xs text-red-300">{erro}</p>}
      {feito && <p className="mt-2 rounded bg-emerald-500/10 px-2 py-1.5 text-xs text-emerald-300">{feito}</p>}
      {proposta && (
        <div className="mt-2 rounded-md border border-borda bg-black/30 p-2 text-xs" data-proposta>
          <p className="text-zinc-300">{proposta.resumo}</p>
          {proposta.operacoes.length > 0 ? (
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-zinc-400">
              {proposta.operacoes.map((o, k) => <li key={k}><span className="text-zinc-200">{descrever(o)}</span><span className="block text-[11px] text-zinc-500">{o.motivo}</span></li>)}
            </ol>
          ) : <p className="mt-1 text-zinc-500">Nenhuma mudança proposta.</p>}
          {proposta.descartadas.length > 0 && <p className="mt-2 text-[11px] text-amber-300/90">⚠ {proposta.descartadas.length} sugestão(ões) não se aplicam ao plano e foram ignoradas.</p>}
          <div className="mt-2 flex items-center gap-2">
            {proposta.operacoes.length > 0 && <button id="aplicar-proposta" onClick={aplicar} className="rounded-md bg-destaque px-3 py-1 font-bold text-black">Executar</button>}
            <button onClick={() => setProposta(null)} className="text-zinc-400 hover:text-zinc-200">Descartar</button>
            {proposta.custoUsd !== undefined && <span className="ml-auto text-[10px] text-zinc-600">≈ US$ {proposta.custoUsd.toFixed(2)}</span>}
          </div>
        </div>
      )}
      <p className="mt-2 text-[10px] leading-snug text-zinc-600">O Claude só mexe nos cortes (tirar trechos). Você vê a proposta antes e pode desfazer. O plano muda, então a aprovação é removida.</p>

      {fazendo && (
        <>
          <div className="fixed inset-0 z-[90] cursor-progress" aria-hidden />
          <div id="claude-editando" className="fixed bottom-5 left-1/2 z-[95] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-destaque/50 bg-[#18181b] px-4 py-2.5 text-xs text-destaque shadow-2xl">
            <span className="inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
            <span>O Claude está editando · {fazendo}</span>
            <button onClick={() => { parar.current = true; }} className="rounded border border-destaque/40 px-2 py-0.5 hover:bg-destaque/20">Parar</button>
          </div>
        </>
      )}
      {overlay}
    </section>
  );
}
