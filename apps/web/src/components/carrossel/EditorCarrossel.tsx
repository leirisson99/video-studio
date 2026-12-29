"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { avisosDoCarrossel, FORMATOS, slideNovo, type Carrossel, type Formato, type OpcoesHtml, type Slide, type TipoSlide } from "@videos-studio/core/carrossel";
import { enviarImagem, exportarCarrosselAction, gerarImagemAction, gerarTextoAction, salvarCarrosselAction } from "@/app/actions-carrossel";
import { aplicarTexto } from "@videos-studio/core/carrossel";
import { esperar, usePonteiro } from "../Ponteiro";
import { FormSlide } from "./FormSlide";
import { TextoIA } from "./TextoIA";
import { opcoesWeb, PreviaSlide } from "./PreviaSlide";

const botao = "rounded-md border border-borda px-2.5 py-1 text-xs hover:border-destaque disabled:opacity-30";

export function EditorCarrossel({ inicial, imagens: imagensIniciais, cores }: { inicial: Carrossel; imagens: string[]; cores: OpcoesHtml["estilo"] }) {
  const [c, setC] = useState<Carrossel>(inicial);
  const [imagens, setImagens] = useState(imagensIniciais);
  const [sel, setSel] = useState(0);
  const [sujo, setSujo] = useState(false);
  const [erro, setErro] = useState<string>();
  const [exportado, setExportado] = useState<number>();
  const [salvando, salvarT] = useTransition();
  const [exportando, exportarT] = useTransition();
  const [ponteiroLigado, setPonteiroLigado] = useState(true);
  const [trabalhando, setTrabalhando] = useState<string | null>(null);
  const [desfazer, setDesfazer] = useState<Carrossel | null>(null);
  const parar = useRef(false);
  const cRef = useRef(c);
  cRef.current = c;
  const { api: ponteiro, overlay } = usePonteiro(ponteiroLigado);
  useEffect(() => { try { if (localStorage.getItem("ponteiro") === "off") setPonteiroLigado(false); } catch {} }, []);
  const alternarPonteiro = (v: boolean) => { setPonteiroLigado(v); try { localStorage.setItem("ponteiro", v ? "on" : "off"); } catch {} };
  const opcoes = useMemo(() => opcoesWeb(cores), [cores]);
  const avisos = useMemo(() => avisosDoCarrossel(c), [c]);
  const atual = c.slides[Math.min(sel, c.slides.length - 1)];
  const i = Math.min(sel, c.slides.length - 1);

  const mudar = (fn: (c: Carrossel) => Carrossel) => { setC(fn); setSujo(true); };
  const trocarSlide = (s: Slide) => mudar((x) => ({ ...x, slides: x.slides.map((y, k) => (k === i ? s : y)) }));
  const mover = (d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= c.slides.length) return;
    mudar((x) => { const s = [...x.slides]; [s[i], s[j]] = [s[j], s[i]]; return { ...x, slides: s }; });
    setSel(j);
  };
  const adicionar = (tipo: TipoSlide) => { mudar((x) => ({ ...x, slides: [...x.slides.slice(0, i + 1), slideNovo(tipo), ...x.slides.slice(i + 1)] })); setSel(i + 1); };
  const duplicar = () => { mudar((x) => ({ ...x, slides: [...x.slides.slice(0, i + 1), structuredClone(x.slides[i]), ...x.slides.slice(i + 1)] })); setSel(i + 1); };
  const remover = () => {
    if (c.slides.length <= 1 || !confirm(`Remover o slide ${i + 1}?`)) return;
    mudar((x) => ({ ...x, slides: x.slides.filter((_, k) => k !== i) }));
    setSel(Math.max(0, i - 1));
  };

  const editarSlide = (k: number, fn: (s: Slide) => Slide) => mudar((x) => ({ ...x, slides: x.slides.map((y, j) => (j === k ? fn(y) : y)) }));
  const campoDe = (nome: string) => document.querySelector(`[data-pt="${nome}"]`);

  /** Escreve o slide novo campo a campo, com o cursor mostrando onde o Claude está editando. */
  async function aplicarAnimado(k: number, novo: Slide) {
    setTrabalhando("O Claude está escrevendo o slide " + (k + 1) + "…");
    try {
      setSel(k);
      await esperar(80);
      const velho = cRef.current.slides[k];
      if (novo.titulo !== velho.titulo) {
        await ponteiro.ir(campoDe("titulo"), "Claude");
        await ponteiro.clicar();
        await ponteiro.digitar(campoDe("titulo"), novo.titulo, (t) => editarSlide(k, (s) => ({ ...s, titulo: t })));
      }
      if (novo.tipo === "lista") {
        if (novo.itens.join("\n") !== velho.itens.join("\n")) {
          await ponteiro.ir(campoDe("itens"), "Claude");
          await ponteiro.clicar();
          await ponteiro.digitar(campoDe("itens"), novo.itens.join("\n"), (t) => editarSlide(k, (s) => ({ ...s, itens: t.split("\n") })));
        }
      } else if (novo.texto !== velho.texto) {
        await ponteiro.ir(campoDe("texto"), "Claude");
        await ponteiro.clicar();
        await ponteiro.digitar(campoDe("texto"), novo.texto, (t) => editarSlide(k, (s) => ({ ...s, texto: t })));
      }
      if (novo.tipo === "cta" && novo.destaque !== velho.destaque) {
        await ponteiro.ir(campoDe("destaque"), "Claude");
        await ponteiro.digitar(campoDe("destaque"), novo.destaque, (t) => editarSlide(k, (s) => ({ ...s, destaque: t })));
      }
      editarSlide(k, () => novo); // garante o resultado final exato
    } finally {
      ponteiro.esconder();
      setTrabalhando(null);
    }
  }

  /** Percorre os slides vazios: o cursor vai até cada um, o Claude escreve e o texto aparece sendo digitado. */
  async function preencherVazios() {
    const vazio = (s: Slide) => !s.titulo.trim() && !s.texto.trim() && !s.itens.some((x) => x.trim());
    const alvos = cRef.current.slides.map((s, k) => ({ s, k })).filter(({ s }) => vazio(s)).map(({ k }) => k);
    if (!alvos.length) return setErro("Não há slides vazios.");
    if (alvos.length === cRef.current.slides.length && !cRef.current.origem?.tema && !cRef.current.origem?.roteiro)
      return setErro("Escreva ao menos o título de um slide (ou crie o carrossel com tema/roteiro): sem material, o Claude não tem o que usar.");
    setErro(undefined);
    parar.current = false;
    setDesfazer(structuredClone(cRef.current));
    try {
      for (const k of alvos) {
        if (parar.current) break;
        setTrabalhando(`O Claude está lendo o slide ${k + 1}…`);
        await ponteiro.ir(document.querySelector(`[data-pt="slide-${k}"]`), "Claude");
        await ponteiro.clicar();
        setSel(k);
        const atual = cRef.current;
        const r = await gerarTextoAction(atual.slug, { titulo: atual.titulo, formato: atual.formato, marca: atual.marca, slides: atual.slides }, k, "gerar");
        if ("erro" in r) { setErro(r.erro); break; }
        if (parar.current) break;
        await aplicarAnimado(k, aplicarTexto(cRef.current.slides[k], r.texto));
      }
    } finally {
      ponteiro.esconder();
      setTrabalhando(null);
    }
  }

  // envia a imagem, guarda na biblioteca e já usa no slide atual (os slides com imagem ganham o layout "imagem no topo")
  const enviar = async (f: File): Promise<string | undefined> => {
    const fd = new FormData();
    fd.set("arquivo", f);
    const r = await enviarImagem(fd);
    if ("erro" in r) return r.erro;
    setImagens((l) => (l.includes(r.caminho) ? l : [r.caminho, ...l]));
    mudar((x) => ({ ...x, slides: x.slides.map((s, k) => (k === i ? { ...s, imagem: r.caminho, layout: s.layout === "texto" && s.tipo !== "lista" ? "imagem-topo" : s.layout } : s)) }));
    return undefined;
  };

  // pede o desenho ao Claude, guarda na biblioteca e usa no slide atual (mesmo caminho do envio)
  const gerarImagem = async (descricao: string): Promise<string | undefined> => {
    const k = i;
    await ponteiro.ir(campoDe("desenho"), "Claude");
    const cur = c.slides[k];
    const r = await gerarImagemAction(c.slug, descricao, [cur.titulo, cur.texto, ...cur.itens].filter(Boolean).join(" — "), cur.layout === "imagem-cheia");
    ponteiro.esconder();
    if ("erro" in r) return r.erro;
    setImagens((l) => (l.includes(r.caminho) ? l : [r.caminho, ...l]));
    editarSlide(k, (s) => ({ ...s, imagem: r.caminho, layout: s.layout === "texto" && s.tipo !== "lista" ? "imagem-topo" : s.layout }));
    return undefined;
  };

  const salvar = () => salvarT(async () => {
    setErro(undefined);
    const r = await salvarCarrosselAction(c.slug, { titulo: c.titulo, formato: c.formato, marca: c.marca, slides: c.slides });
    if ("erro" in r) setErro(r.erro); else setSujo(false);
  });
  const exportar = () => exportarT(async () => {
    setErro(undefined);
    if (sujo) { const s = await salvarCarrosselAction(c.slug, { titulo: c.titulo, formato: c.formato, marca: c.marca, slides: c.slides }); if ("erro" in s) return setErro(s.erro); setSujo(false); }
    const r = await exportarCarrosselAction(c.slug);
    if ("erro" in r) setErro(r.erro); else setExportado(r.em);
  });

  // Ctrl/Cmd+S salva
  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); salvarRef.current(); } };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  // avisa antes de sair com alterações não salvas
  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [sujo]);

  const { altura, largura } = FORMATOS[c.formato];
  const larguraPrevia = Math.min(440, Math.round((520 * largura) / altura));

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-borda bg-[#0d1016] px-4">
        <a href="/carrosseis" className="text-xs text-zinc-500 hover:text-zinc-200">← Carrosséis</a>
        <input value={c.titulo} onChange={(e) => mudar((x) => ({ ...x, titulo: e.target.value }))} className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" placeholder="Título do carrossel" />
        <select value={c.formato} onChange={(e) => mudar((x) => ({ ...x, formato: e.target.value as Formato }))} className="rounded-md border border-borda bg-black/40 px-2 py-1 text-xs" title="Formato">
          <option value="4:5">4:5 · 1080×1350</option>
          <option value="1:1">1:1 · 1080×1080</option>
        </select>
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400" title="Mostra um cursor animado onde o Claude está editando">
          <input id="ponteiro-ligado" type="checkbox" checked={ponteiroLigado} onChange={(e) => alternarPonteiro(e.target.checked)} className="accent-[#ffd02e]" /> Ponteiro
        </label>
        <span className="text-[11px] text-zinc-500">{sujo ? "alterações não salvas" : "salvo"}</span>
        <button onClick={salvar} disabled={!sujo || salvando} className={botao}>Salvar</button>
        <button onClick={exportar} disabled={exportando || avisos.some((a) => /vazio|sem slides/.test(a))} className="rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40">{exportando ? "Exportando…" : "Exportar PNG + PDF"}</button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[9rem_minmax(0,1fr)_20rem]">
        {/* trilho de slides */}
        <div className={`flex flex-col gap-3 overflow-auto border-r border-borda bg-painel p-3 ${trabalhando ? "pointer-events-none" : ""}`}>
          {c.slides.map((_, k) => (
            <button key={k} data-pt={`slide-${k}`} onClick={() => setSel(k)} className="text-left">
              <PreviaSlide c={c} indice={k} largura={110} opcoes={opcoes} destaque={k === i} />
              <span className="mt-1 block text-[10px] text-zinc-500">{k + 1}</span>
            </button>
          ))}
          <div className="relative">
            <select value="" onChange={(e) => e.target.value && adicionar(e.target.value as TipoSlide)} className="w-full rounded-md border border-dashed border-borda bg-transparent px-2 py-1.5 text-xs text-zinc-400">
              <option value="">+ slide</option>
              <option value="conteudo">Conteúdo</option>
              <option value="lista">Lista</option>
              <option value="capa">Capa</option>
              <option value="cta">Chamada final</option>
            </select>
          </div>
        </div>

        {/* palco */}
        <div className="flex min-h-0 flex-col items-center gap-3 overflow-auto bg-black/40 p-5">
          {atual && <PreviaSlide c={c} indice={i} largura={larguraPrevia} opcoes={opcoes} />}
          <div className="flex gap-1.5">
            <button className={botao} onClick={() => mover(-1)} disabled={i === 0}>← Mover</button>
            <button className={botao} onClick={() => mover(1)} disabled={i === c.slides.length - 1}>Mover →</button>
            <button className={botao} onClick={duplicar}>Duplicar</button>
            <button className={`${botao} text-red-300`} onClick={remover} disabled={c.slides.length <= 1}>Remover</button>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button id="preencher-vazios" disabled={Boolean(trabalhando)} onClick={preencherVazios} className="rounded-md border border-destaque/50 bg-destaque/10 px-3 py-1.5 text-xs font-medium text-destaque hover:bg-destaque/20 disabled:opacity-40">✨ Preencher slides vazios com o Claude</button>
            {desfazer && !trabalhando && <button id="desfazer-ia" onClick={() => { setC(desfazer); setSujo(true); setDesfazer(null); }} className={botao}>↶ Desfazer o que o Claude fez</button>}
          </div>
          {trabalhando && (
            <div id="ia-trabalhando" className="flex items-center gap-3 rounded-lg border border-destaque/40 bg-destaque/10 px-3 py-2 text-xs text-destaque">
              <span className="inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent" /> {trabalhando}
              <button onClick={() => { parar.current = true; }} className="ml-2 rounded border border-destaque/40 px-2 py-0.5 hover:bg-destaque/20">Parar</button>
            </div>
          )}
          {erro && <p className="max-w-md text-sm text-red-400">{erro}</p>}
          {avisos.length > 0 && <ul className="max-w-md space-y-1 text-xs text-amber-300">{avisos.map((a) => <li key={a}>⚠ {a}</li>)}</ul>}
          {exportado && !exportando && (
            <div className="w-full max-w-md rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
              <p className="font-semibold text-emerald-300">Exportado.</p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {c.slides.map((_, k) => <a key={k} className="underline" href={`/api/carrossel/${c.slug}/slide-${String(k + 1).padStart(2, "0")}.png?t=${exportado}`} target="_blank">slide {k + 1}</a>)}
                <a className="font-semibold underline" href={`/api/carrossel/${c.slug}/${c.slug}.pdf?t=${exportado}`} target="_blank">PDF</a>
              </p>
            </div>
          )}
        </div>

        {/* inspetor */}
        <div className={`overflow-auto border-l border-borda bg-painel p-4 ${trabalhando ? "pointer-events-none" : ""}`}>
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Slide {i + 1} de {c.slides.length}</h2>
          {atual && <TextoIA key={i} carrossel={c} indice={i} aoUsar={(n) => aplicarAnimado(i, n)} />}
          {atual && <FormSlide slide={atual} imagens={imagens} aoMudar={trocarSlide} aoEnviar={enviar} aoGerar={gerarImagem} />}
          <div className="mt-5 border-t border-borda pt-3">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Marca no topo</label>
            <input value={c.marca} onChange={(e) => mudar((x) => ({ ...x, marca: e.target.value }))} className="mt-1 w-full rounded-md border border-borda bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-destaque" placeholder="ex.: nome da série" />
          </div>
        </div>
      </div>
      {overlay}
    </div>
  );
}
