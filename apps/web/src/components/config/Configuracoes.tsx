"use client";
import { useState, useTransition, type ReactNode } from "react";
import { EstiloSchema, ESTILO_PADRAO, ZONA_SEGURA, alturaDaLegenda, avisosDeLayout, topoDaLegenda, topoDasTelas, type Estilo } from "@videos-studio/core/estilo-meta";
import { restaurarConfigAction, salvarConfigAction } from "@/app/actions-config";

const POS_LEGENDA = [["topo", "Topo"], ["meio", "Meio"], ["inferior", "Embaixo"], ["personalizada", "Personalizada"]] as const;
const POS_TELA = [["auto", "Automática (lado oposto)"], ["topo", "Topo"], ["inferior", "Inferior"], ["personalizada", "Personalizada"]] as const;
const ESCALA = 0.27;

export function Configuracoes({ inicial }: { inicial: Estilo }) {
  const [e, setE] = useState<Estilo>(inicial);
  const [salvo, setSalvo] = useState<Estilo>(inicial);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [, iniciar] = useTransition();
  const sujo = JSON.stringify(e) !== JSON.stringify(salvo);
  const avisos = avisosDeLayout(e);

  function mudar<K extends "legendas" | "telas" | "video" | "cores" | "audio">(grupo: K, campo: keyof Estilo[K], valor: Estilo[K][keyof Estilo[K]]) {
    setE((a) => ({ ...a, [grupo]: { ...a[grupo], [campo]: valor } }));
    setMsg(null);
  }
  /** O zoom parte do rosto: se o vídeo desce ou sobe, o ponto do zoom vai junto (o padrão é rosto em 860 com o vídeo em -440). */
  function mudarAltura(topo: number) {
    setE((a) => ({ ...a, video: { ...a.video, topo, origemY: 860 + (topo + 440) } }));
    setMsg(null);
  }
  const num = (v: string, padrao: number) => (v.trim() === "" || Number.isNaN(Number(v)) ? padrao : Number(v));

  function salvar() {
    const ok = EstiloSchema.safeParse(e);
    if (!ok.success) return setMsg({ tipo: "erro", texto: "Algum valor é inválido." });
    iniciar(async () => {
      const r = await salvarConfigAction({ legendas: e.legendas, telas: e.telas, video: e.video, cores: e.cores, audio: e.audio });
      if (r.erro) setMsg({ tipo: "erro", texto: r.erro });
      else {
        setSalvo(e);
        setMsg({ tipo: "ok", texto: "Salvo. Vale para os próximos vídeos que você montar (o plano de cortes não muda)." });
      }
    });
  }
  function restaurar() {
    iniciar(async () => {
      const r = await restaurarConfigAction();
      if (r.erro) return setMsg({ tipo: "erro", texto: r.erro });
      setE(ESTILO_PADRAO);
      setSalvo(ESTILO_PADRAO);
      setMsg({ tipo: "ok", texto: "Voltou ao padrão. O arquivo anterior ficou em workspace/estilo.anterior.json." });
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <Grupo titulo="Legenda">
          <Escolha id="cfg-legenda-pos" valor={e.legendas.posicao} opcoes={POS_LEGENDA} onChange={(v) => mudar("legendas", "posicao", v)} />
          {e.legendas.posicao === "personalizada" && (
            <Campo rotulo="Distância do topo (px, de 0 a 1920)">
              <input id="cfg-legenda-topo" type="number" value={e.legendas.topo} onChange={(ev) => mudar("legendas", "topo", num(ev.target.value, 300))} className="w-28 rounded-lg border border-borda bg-fundo px-2 py-1 text-sm" />
            </Campo>
          )}
          <Campo rotulo={`Tamanho da letra: ${e.legendas.tamanho}px`}>
            <input id="cfg-legenda-tam" type="range" min={44} max={96} step={2} value={e.legendas.tamanho} onChange={(ev) => mudar("legendas", "tamanho", Number(ev.target.value))} className="w-full accent-destaque" />
          </Campo>
          <Campo rotulo={`Palavras por vez: ${e.legendas.maxPalavras}`}>
            <input id="cfg-legenda-palavras" type="range" min={1} max={6} value={e.legendas.maxPalavras} onChange={(ev) => mudar("legendas", "maxPalavras", Number(ev.target.value))} className="w-full accent-destaque" />
          </Campo>
          <div className="flex gap-4">
            <Cor rotulo="Palavra atual" valor={e.cores.acento} onChange={(v) => mudar("cores", "acento", v)} id="cfg-cor-acento" />
            <Cor rotulo="Demais palavras" valor={e.cores.texto} onChange={(v) => mudar("cores", "texto", v)} id="cfg-cor-texto" />
          </div>
        </Grupo>

        <Grupo titulo="Texto da tela (títulos e listas)">
          <Escolha id="cfg-tela-pos" valor={e.telas.posicao} opcoes={POS_TELA} onChange={(v) => mudar("telas", "posicao", v)} />
          <p className="text-xs text-zinc-500">Automática: se a legenda está no topo, o texto da tela vai para baixo, e o contrário. Assim um não cobre o outro.</p>
          {e.telas.posicao === "personalizada" && (
            <div className="flex gap-4">
              <Campo rotulo="Título, do topo (px)">
                <input id="cfg-tela-titulo" type="number" value={e.telas.topoTitulo} onChange={(ev) => mudar("telas", "topoTitulo", num(ev.target.value, 300))} className="w-28 rounded-lg border border-borda bg-fundo px-2 py-1 text-sm" />
              </Campo>
              <Campo rotulo="Lista, do topo (px)">
                <input id="cfg-tela-lista" type="number" value={e.telas.topoLista} onChange={(ev) => mudar("telas", "topoLista", num(ev.target.value, 300))} className="w-28 rounded-lg border border-borda bg-fundo px-2 py-1 text-sm" />
              </Campo>
            </div>
          )}
          <Campo rotulo={`Tamanho da lista: ${e.telas.tamanhoLista}px`}>
            <input type="range" min={32} max={64} step={2} value={e.telas.tamanhoLista} onChange={(ev) => mudar("telas", "tamanhoLista", Number(ev.target.value))} className="w-full accent-destaque" />
          </Campo>
        </Grupo>

        <Grupo titulo="Vídeo e áudio">
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input id="cfg-altura-auto" type="checkbox" checked={e.video.alturaAuto} onChange={(ev) => mudar("video", "alturaAuto", ev.target.checked)} className="accent-destaque" />
            Ajustar a altura sozinho quando o texto atrás da pessoa precisar de espaço acima da cabeça
          </label>
          <Campo rotulo={`Altura do vídeo: ${e.video.topo === 0 ? "no topo" : `${-e.video.topo}px mais para cima`}`}>
            <input id="cfg-video-topo" type="range" min={-900} max={0} step={10} value={e.video.topo} onChange={(ev) => mudarAltura(Number(ev.target.value))} className="w-full accent-destaque" />
          </Campo>
          <p className="text-xs text-zinc-500">
            Com o ajuste sozinho ligado, o vídeo só desce quando é preciso, e este controle vale para o resto. Mais para cima deixa o rosto no alto e o espaço de baixo livre; no topo deixa espaço acima da cabeça, que o texto atrás da pessoa precisa. Vídeos gravados em pé (9:16) quase não sobem: o limite real depende do tamanho do vídeo. O ponto do zoom acompanha o rosto. O zoom dos cortes e os demais movimentos de câmera ficam em Efeitos.
          </p>
          <Campo rotulo={`Volume da voz: ${e.audio.lufs} LUFS`}>
            <input type="range" min={-20} max={-10} step={1} value={e.audio.lufs} onChange={(ev) => mudar("audio", "lufs", Number(ev.target.value))} className="w-full accent-destaque" />
          </Campo>
        </Grupo>

        <div className="flex flex-wrap items-center gap-3">
          <button id="cfg-salvar" onClick={salvar} disabled={!sujo} className="rounded-lg bg-destaque px-4 py-2 text-sm font-medium text-white disabled:opacity-40">Salvar</button>
          <button id="cfg-restaurar" onClick={restaurar} className="rounded-lg border border-borda px-4 py-2 text-sm text-zinc-300 hover:bg-white/5">Voltar ao padrão</button>
          {sujo && <span className="text-xs text-amber-400">Alterações não salvas</span>}
          {msg && <span className={`text-xs ${msg.tipo === "ok" ? "text-emerald-400" : "text-red-400"}`}>{msg.texto}</span>}
        </div>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-6 lg:self-start">
        <Previa e={e} />
        {avisos.length > 0 && (
          <ul id="cfg-avisos" className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-300">
            {avisos.map((a) => <li key={a}>⚠ {a}</li>)}
          </ul>
        )}
        <p className="text-xs text-zinc-600">As faixas listradas são a interface do app (Reels, Shorts), que cobre o topo e a parte de baixo (de 288 a 1248 px fica livre). Texto fora das faixas fica sempre visível.</p>
      </aside>
    </div>
  );
}

function Previa({ e }: { e: Estilo }) {
  const lt = topoDaLegenda(e);
  const t = topoDasTelas(e);
  const faixa = "absolute inset-x-0 bg-[repeating-linear-gradient(135deg,rgba(255,255,255,.07)_0_6px,transparent_6px_12px)]";
  return (
    <div id="cfg-previa" className="relative mx-auto overflow-hidden rounded-xl border border-borda bg-gradient-to-b from-zinc-800 to-zinc-900" style={{ width: 1080 * ESCALA, height: 1920 * ESCALA }}>
      <div className={faixa} style={{ top: 0, height: ZONA_SEGURA.topo * ESCALA }} />
      <div className={faixa} style={{ top: ZONA_SEGURA.base * ESCALA, height: (1920 - ZONA_SEGURA.base) * ESCALA }} />
      <div className="absolute left-1/2 size-24 -translate-x-1/2 rounded-full bg-zinc-700" style={{ top: (e.video.origemY - 130) * ESCALA }} />
      <div className="absolute inset-x-[5.5%] rounded-lg bg-black/50 px-2 py-1 text-center font-extrabold text-white" style={{ top: t.titulo * ESCALA, fontSize: 40 * ESCALA }}>
        Título na tela<br /><span style={{ color: e.cores.acento }}>segunda linha</span>
      </div>
      <div className="absolute inset-x-0 flex justify-center" style={{ top: lt * ESCALA }}>
        <div className="flex gap-1.5 whitespace-nowrap rounded-lg bg-black/50 px-2 font-extrabold" style={{ fontSize: e.legendas.tamanho * ESCALA, height: alturaDaLegenda(e.legendas.tamanho) * ESCALA, alignItems: "center" }}>
          <span style={{ color: e.cores.acento }}>Legenda</span>
          <span style={{ color: e.cores.texto }}>de exemplo</span>
        </div>
      </div>
    </div>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}
function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs text-zinc-400">
      <span>{rotulo}</span>
      {children}
    </label>
  );
}
function Cor({ rotulo, valor, onChange, id }: { rotulo: string; valor: string; onChange: (v: string) => void; id: string }) {
  const hex = /^#[0-9a-fA-F]{6}$/.test(valor) ? valor : "#ffffff";
  return (
    <label className="flex items-center gap-2 text-xs text-zinc-400">
      <input id={id} type="color" value={hex} onChange={(ev) => onChange(ev.target.value.toUpperCase())} className="size-8 cursor-pointer rounded border border-borda bg-transparent" />
      {rotulo}
    </label>
  );
}
function Escolha<T extends string>({ id, valor, opcoes, onChange }: { id: string; valor: T; opcoes: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div id={id} className="flex flex-wrap gap-2" role="radiogroup">
      {opcoes.map(([v, r]) => (
        <button key={v} role="radio" aria-checked={v === valor} onClick={() => onChange(v)} className={`rounded-lg border px-3 py-1.5 text-sm ${v === valor ? "border-destaque bg-destaque/15 text-destaque" : "border-borda text-zinc-300 hover:bg-white/5"}`}>
          {r}
        </button>
      ))}
    </div>
  );
}
