"use client";
import type { EdicaoAoVivo as Dados } from "@videos-studio/core";
import { useEffect, useRef, useState, type RefObject } from "react";

type Momento = NonNullable<Extract<Dados, { edicao: unknown }>["edicao"]>["momentos"][number];

type Edicao = NonNullable<Extract<Dados, { edicao: unknown }>["edicao"]>;
type Ferramenta = "texto" | "camera" | "transicao" | "som";

const FERRAMENTAS: { id: Ferramenta; nome: string; icone: string; opcoes: Record<string, string> }[] = [
  { id: "texto", nome: "Texto", icone: "T", opcoes: {} },
  { id: "camera", nome: "Câmera", icone: "⤢", opcoes: { perto: "Aproximar", aproximar: "Zoom lento", afastar: "Afastar", impacto: "Impacto", abertura: "Abertura" } },
  { id: "transicao", nome: "Transição", icone: "⇄", opcoes: { wipe: "Passagem", glitch: "Glitch" } },
  { id: "som", nome: "Som", icone: "♪", opcoes: { pop: "Pop", whoosh: "Whoosh", clique: "Clique", ding: "Ding", subida: "Subida", batida: "Batida" } },
];
const relogio = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const suavizar: Record<string, (x: number) => number> = {
  "sine.inOut": (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  "expo.out": (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
};
const escalaEm = (m: Momento, t: number) => {
  const { inicio, duracao, de, para, ease } = m.movimento;
  if (!duracao) return para;
  return de + (para - de) * (suavizar[ease] ?? ((x: number) => x))(Math.min(1, Math.max(0, (t - inicio) / duracao)));
};

const fazendo = (d: Dados | null, passo: string) => {
  if (!d?.takes.length) return passo;
  if (!d.cortes.length) return d.takes.some((t) => t.nota !== undefined) ? "Escolhendo as melhores partes" : "Assistindo às suas gravações";
  if (!d.temVideo) return "Cortando erros e silêncios";
  return "edicao" in d ? "Colocando textos e movimentos de câmera" : "Planejando os textos e a câmera";
};

/** Mostra o agente editando: as gravações, os cortes e, momento a momento, o que ele coloca no vídeo. */
export function EdicaoAoVivo({ slug, passo, dados, pronto, aoTerminar }: { slug: string; passo: string; dados: Dados | null; pronto: boolean; aoTerminar: () => void }) {
  const edicao = dados && "edicao" in dados ? dados.edicao : undefined;
  const cortado = !!dados?.temVideo;
  return (
    <div className="space-y-4">
      <div role="status" className="flex items-center gap-3">
        <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-destaque" />
        <p className="text-base font-semibold">{pronto ? "Vídeo pronto. Veja como editei" : `${fazendo(dados, passo)}…`}</p>
        {pronto && <button type="button" onClick={aoTerminar} className="ml-auto rounded-lg bg-destaque px-4 py-2 text-xs font-bold text-black">Ver o vídeo</button>}
      </div>
      {!dados?.takes.length ? <p className="text-sm text-zinc-500">Preparando o seu vídeo…</p>
        : cortado ? <Mesa slug={slug} dados={dados} edicao={edicao} aoTerminar={pronto ? aoTerminar : undefined} />
        : <Gravacoes slug={slug} dados={dados} />}
      {!pronto && <p className="text-xs text-zinc-600">Leva alguns minutos. Pode deixar esta página aberta ou voltar depois.</p>}
    </div>
  );
}

/** O cursor do agente: vai até o elemento marcado com data-alvo e clica. */
function useCursor(area: RefObject<HTMLDivElement | null>) {
  const [c, setC] = useState({ x: 40, y: 40, cliques: 0 });
  const apontar = (alvo: string, fracao = 0.5) => {
    const base = area.current;
    const el = base?.querySelector<HTMLElement>(`[data-alvo="${alvo}"]`);
    if (!base || !el) return;
    const a = base.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    setC((v) => ({ ...v, x: r.left - a.left + r.width * fracao, y: r.top - a.top + r.height * 0.6 }));
  };
  const clicar = () => setC((v) => ({ ...v, cliques: v.cliques + 1 }));
  const cursor = (
    <div aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 transition-transform duration-500 ease-out" style={{ transform: `translate(${c.x}px, ${c.y}px)` }}>
      {c.cliques > 0 && <span key={c.cliques} className="absolute -left-4 -top-4 size-8 animate-ping rounded-full bg-destaque/60 [animation-iteration-count:1] [animation-fill-mode:forwards]" />}
      <svg width="20" height="24" viewBox="0 0 20 24" className="relative drop-shadow-lg"><path d="M1 1l17 12-8 1-4 8z" fill="#fff" stroke="#000" strokeWidth="1.5" /></svg>
      <span className="ml-4 rounded-full bg-destaque px-2 py-0.5 text-[10px] font-bold text-black">Claude</span>
    </div>
  );
  return { apontar, clicar, cursor };
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Antes do corte: o agente abre gravação por gravação e anota o que achou. */
function Gravacoes({ slug, dados }: { slug: string; dados: Dados }) {
  const area = useRef<HTMLDivElement>(null);
  const { apontar, clicar, cursor } = useCursor(area);
  const [i, setI] = useState(0);
  const atual = dados.takes[i % dados.takes.length];
  useEffect(() => {
    let vivo = true;
    (async () => {
      for (let n = 0; vivo; n = (n + 1) % dados.takes.length) {
        apontar(`take-${n}`, 0.25);
        await esperar(600);
        if (!vivo) break;
        clicar();
        setI(n);
        await esperar(3200);
      }
    })();
    return () => { vivo = false; };
  }, [dados.takes.length]);
  return (
    <div ref={area} className="relative flex flex-col gap-4 sm:flex-row">
      {cursor}
      <video key={atual.arquivo} autoPlay muted loop playsInline src={`/api/bruto/${slug}/${encodeURIComponent(atual.arquivo)}`} className="mx-auto max-h-[455px] w-auto max-w-full shrink-0 self-start rounded-2xl bg-black sm:max-w-[55%]" />
      <ul className="min-w-0 flex-1 space-y-2">
        {dados.takes.map((t, n) => (
          <li key={t.arquivo} data-alvo={`take-${n}`} className={`rounded-lg border px-3 py-2 text-sm ${n === i % dados.takes.length ? "border-destaque bg-painel" : "border-borda text-zinc-500"}`}>
            <div className="flex justify-between gap-2">
              <span className="font-semibold">Gravação {n + 1}</span>
              <span>{t.nota === undefined ? "" : `nota ${t.nota}`}</span>
            </div>
            {t.observacao && <p className="mt-1 text-xs text-zinc-400">{t.observacao}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** O editor, com o agente operando: cada momento do plano vira cliques, digitação e um trecho tocando. */
function Mesa({ slug, dados, edicao, aoTerminar }: { slug: string; dados: Dados; edicao?: Edicao; aoTerminar?: () => void }) {
  const area = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const tela = useRef<HTMLDivElement>(null);
  const { apontar, clicar, cursor } = useCursor(area);
  const [t, setT] = useState(0);
  const [largura, setLargura] = useState(256);
  const [formato, setFormato] = useState({ largura: 1080, altura: 1920 });
  const [passo, setPasso] = useState({ indice: -1, ferramenta: null as Ferramenta | null, letras: 0, camera: false, escolhido: "" });
  const [feitos, setFeitos] = useState(0);
  const [acabou, setAcabou] = useState(false);
  const plano = useRef(edicao);
  plano.current = edicao;
  const temPlano = !!edicao;

  useEffect(() => {
    let id = 0;
    const tique = () => {
      setT(video.current?.currentTime ?? 0);
      if (tela.current) setLargura(tela.current.clientWidth);
      id = requestAnimationFrame(tique);
    };
    id = requestAnimationFrame(tique);
    return () => cancelAnimationFrame(id);
  }, []);

  // o roteiro do agente. `parar` interrompe no próximo passo quando a tela sai ou o plano chega
  useEffect(() => {
    let vivo = true;
    const parar = new Error("parou");
    const dormir = async (ms: number) => { await esperar(ms); if (!vivo) throw parar; };
    const clique = async (alvo: string, fracao?: number) => { apontar(alvo, fracao); await dormir(560); clicar(); await dormir(180); };
    const tocar = () => void video.current?.play().catch(() => {});
    (async () => {
      await dormir(300);
      const edicao = plano.current;
      if (!edicao) {
        // enquanto pensa nos textos, o agente revisa os cortes um a um
        for (let i = 0; ; i = (i + 1) % dados.cortes.length) {
          await clique(`corte-${i}`);
          if (video.current) video.current.currentTime = dados.cortes[i].inicio;
          tocar();
          await dormir(1400);
        }
      }
      setFeitos(0);
      for (let i = 0; i < edicao.momentos.length; i++) {
        const m = plano.current!.momentos[i] ?? edicao.momentos[i];
        video.current?.pause();
        if (video.current) video.current.currentTime = m.inicio + 0.01;
        setPasso({ indice: i, ferramenta: null, letras: 0, camera: false, escolhido: "" });
        await clique("linha", m.inicio / dados.duracao);
        await clique("ferramenta-texto");
        setPasso((p) => ({ ...p, ferramenta: "texto" }));
        await clique("campo", 0.1);
        const total = m.linhas.reduce((s, l) => s + l.texto.length, 0);
        for (let n = 1; n <= total; n++) {
          setPasso((p) => ({ ...p, letras: n }));
          await dormir(32);
        }
        await dormir(250);
        for (const [ferramenta, valor] of [["camera", m.camera], ["transicao", m.transicao], ["som", m.som]] as const) {
          if (valor === "normal" || valor === "nenhuma" || valor === "nenhum") continue;
          await clique(`ferramenta-${ferramenta}`);
          setPasso((p) => ({ ...p, ferramenta, escolhido: "" }));
          await dormir(120);
          await clique(`opcao-${valor}`);
          setPasso((p) => ({ ...p, escolhido: valor, camera: p.camera || ferramenta === "camera" }));
          await dormir(350);
        }
        setPasso((p) => ({ ...p, camera: true }));
        setFeitos(i + 1);
        tocar();
        await dormir(Math.min(2500, (m.fim - m.inicio) * 1000));
      }
      await clique("exportar");
      setAcabou(true);
      setPasso((p) => ({ ...p, ferramenta: null }));
      if (video.current) video.current.currentTime = 0;
      tocar();
    })().catch((e) => { if (e !== parar) throw e; });
    return () => { vivo = false; };
  }, [temPlano]);

  // só vai para o vídeo pronto depois que a pessoa viu a edição inteira
  useEffect(() => { if (acabou && aoTerminar) aoTerminar(); }, [acabou, !!aoTerminar]);

  const momentos = edicao?.momentos ?? [];
  // terminada a edição, o vídeo toca inteiro com tudo aplicado
  const atual = acabou ? momentos.findLast((m) => m.inicio <= t) : momentos[passo.indice];
  const escrevendo = !acabou && passo.ferramenta !== null && feitos <= passo.indice;
  const escala = atual && (acabou || passo.camera) ? (escrevendo ? atual.movimento.para : escalaEm(atual, t)) : 1;
  const v = edicao?.video;
  let restam = acabou || !escrevendo ? Infinity : passo.letras;
  const linhas = (atual?.linhas ?? []).map((l) => {
    const texto = l.texto.slice(0, Math.max(0, restam));
    restam -= l.texto.length;
    return { ...l, parcial: texto, visivel: escrevendo ? texto.length > 0 : acabou ? t >= l.t - 0.02 : true };
  });
  const quadro = edicao?.quadro ?? formato;
  const deitado = quadro.largura > quadro.altura;
  const ferramenta = FERRAMENTAS.find((f) => f.id === passo.ferramenta);

  return (
    <div ref={area} className="relative space-y-3 rounded-2xl border border-borda bg-painel p-3">
      {cursor}
      <div className="flex gap-1">
        {FERRAMENTAS.map((f) => (
          <span key={f.id} data-alvo={`ferramenta-${f.id}`} className={`flex-1 rounded-lg border py-1.5 text-center text-xs ${passo.ferramenta === f.id ? "border-destaque bg-destaque font-bold text-black" : "border-borda text-zinc-300"}`}>{f.icone} {f.nome}</span>
        ))}
        <span data-alvo="exportar" className={`rounded-lg border px-3 py-1.5 text-xs ${acabou ? "border-emerald-500 text-emerald-300" : "border-borda text-zinc-300"}`}>Exportar</span>
      </div>
      <div className={`flex flex-col gap-3 ${deitado ? "" : "sm:flex-row"}`}>
        <div ref={tela} className={`relative mx-auto shrink-0 overflow-hidden rounded-xl bg-black ${deitado ? "w-full" : "w-64"}`} style={{ aspectRatio: `${quadro.largura} / ${quadro.altura}` }}>
          <style>{`@font-face{font-family:"TipoVivo";src:url("/api/episodio/${slug}/midia/fonte")}`}</style>
          {/* mesmas coordenadas do render, reduzidas para caber */}
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: quadro.largura, height: quadro.altura, transform: `scale(${largura / quadro.largura})`, fontFamily: "TipoVivo, Montserrat, sans-serif", fontWeight: 800 }}>
            <div className="absolute inset-0 transition-transform duration-150" style={{ transform: `scale(${escala})`, transformOrigin: edicao ? `${edicao.origem.x}px ${edicao.origem.y}px` : "center" }}>
              <video ref={video} muted loop playsInline preload="auto" src={`/api/episodio/${slug}/midia/cortado`} className="absolute max-w-none object-cover"
                onLoadedMetadata={(e) => { const { videoWidth: w, videoHeight: h } = e.currentTarget; if (w > h) setFormato({ largura: 1920, altura: 1080 }); }}
                style={v ? { left: v.esquerda, top: v.topo, width: v.largura, height: v.altura } : { left: 0, top: 0, width: quadro.largura, height: quadro.altura }} />
            </div>
            {atual && edicao && (
              <div className="absolute flex flex-col" style={{ top: atual.lugar.topo, left: atual.lugar.esquerda, width: atual.lugar.largura, filter: "drop-shadow(0 3px 5px rgba(0,0,0,.65))" }}>
                {linhas.map((l, j) => (
                  <span key={j} className="whitespace-nowrap text-white" style={{
                    fontSize: atual.lugar.tamanhos[j], lineHeight: 1.08, letterSpacing: "-0.03em", marginBottom: "-0.14em", opacity: l.visivel ? 1 : 0,
                    alignSelf: linhas.length === 1 || l.papel === "k" ? "center" : j === 0 ? "flex-start" : "flex-end",
                    ...(l.papel === "k" ? { background: `linear-gradient(100deg, ${edicao.destaque[0]}, ${edicao.destaque[1]})`, WebkitBackgroundClip: "text", color: "transparent", padding: "0 0.04em" } : {}),
                  }}>{escrevendo ? l.parcial || "\u00a0" : l.texto}</span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          {!edicao && <p className="text-sm text-zinc-400">Cortes feitos: {dados.cortes.length} trechos. Revisando enquanto decido os textos e a câmera…</p>}
          {ferramenta?.id === "texto" && atual && (
            <div data-alvo="campo" className="min-h-20 rounded-lg border border-destaque bg-fundo px-3 py-2 text-sm">
              {linhas.map((l) => l.parcial).join(" ").trim()}<span className="ml-px animate-pulse text-destaque">|</span>
            </div>
          )}
          {ferramenta && ferramenta.id !== "texto" && (
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(ferramenta.opcoes).map(([id, nome]) => (
                <span key={id} data-alvo={`opcao-${id}`} className={`rounded-lg border px-2 py-3 text-center text-xs ${passo.escolhido === id ? "border-destaque bg-destaque/20 font-bold" : "border-borda text-zinc-400"}`}>{nome}</span>
              ))}
            </div>
          )}
          {edicao && <p className="text-xs text-zinc-500">{acabou ? "Edição pronta: tocando o resultado." : `Momento ${passo.indice + 1} de ${momentos.length}`}</p>}
          <ul className="space-y-1 text-xs text-zinc-500">
            {momentos.slice(Math.max(0, feitos - 5), feitos).map((m) => <li key={m.inicio} className="truncate">✓ {relogio(m.inicio)} {m.linhas.map((l) => l.texto).join(" ")}</li>)}
          </ul>
        </div>
      </div>
      <div data-alvo="linha" className="relative flex h-9 overflow-hidden rounded-lg border border-borda bg-fundo" aria-label="Linha do tempo">
        {dados.cortes.map((c, i) => (
          <span key={i} data-alvo={`corte-${i}`} title={c.bloco} className="h-full truncate border-r border-black px-1 text-[10px] leading-6 text-zinc-300 odd:bg-zinc-800 even:bg-zinc-700" style={{ width: `${((c.fim - c.inicio) / dados.duracao) * 100}%` }}>{c.bloco}</span>
        ))}
        {momentos.slice(0, feitos).map((m) => <span key={m.inicio} className="pointer-events-none absolute bottom-0 h-1.5 w-1 rounded-full bg-destaque" style={{ left: `${(m.inicio / dados.duracao) * 100}%` }} />)}
        <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${(t / dados.duracao) * 100}%` }} />
      </div>
    </div>
  );
}
