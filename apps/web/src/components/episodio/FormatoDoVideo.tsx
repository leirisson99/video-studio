"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { aplicarFormatoAction, escolherFormatoAction, layoutDoBlocoAction, sugerirFormatoAction } from "@/app/actions-formato";
import { BLOCOS_SO_CAMERA, LAYOUTS_DE_VIDEO, ROTULO_LAYOUT, type LayoutDeVideo } from "@videos-studio/core/formato-meta";

interface Resumo {
  efetivo: "retrato" | "paisagem";
  escolhido: "retrato" | "paisagem" | null;
  sugestao: { formato: "retrato" | "paisagem"; motivo: string; blocos: { bloco: string; layout: LayoutDeVideo; motivo: string }[] } | null;
  origem: "claude" | "regras" | null;
  telas: string[];
  brolls: number;
}
interface Status { rodando: boolean; concluida: boolean; erro: boolean; log: string }
const NOME = { retrato: "Retrato 9:16", paisagem: "Paisagem 16:9" } as const;

/** Aba Formato: retrato ou paisagem, layout de cada bloco, conteúdo disponível e aplicação ao vídeo. */
export function FormatoDoVideo({ slug, resumo, temProjeto }: { slug: string; resumo: Resumo; temProjeto: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ erro?: string; aviso?: string }>({});
  const [pend, iniciar] = useTransition();
  const [status, setStatus] = useState<Status | null>(null);
  const [mudou, setMudou] = useState(false);

  useEffect(() => {
    let vivo = true;
    let era = false;
    const consultar = async () => {
      const s: Status = await (await fetch(`/api/tarefa/${slug}/aplicar-formato`, { cache: "no-store" })).json();
      if (!vivo) return;
      setStatus(s);
      if (era && !s.rodando) { setMudou(false); router.refresh(); }
      era = s.rodando;
    };
    void consultar();
    const t = setInterval(consultar, 3000);
    return () => { vivo = false; clearInterval(t); };
  }, [slug, router]);

  const rodando = !!status?.rodando;
  const agir = (fn: () => Promise<{ erro?: string; aviso?: string }>, alteraVideo = false) =>
    iniciar(async () => { const r = await fn(); setMsg(r); if (!r.erro && alteraVideo) setMudou(true); router.refresh(); });
  const s = resumo.sugestao;
  const paisagem = resumo.efetivo === "paisagem";

  return (
    <div id="formato-painel" className="space-y-4 p-3 text-sm">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Formato do vídeo</h3>
        <p className="mt-1 text-xs text-zinc-400">A escolha é sua. O Claude só sugere, e a sugestão nunca muda o vídeo sozinha.</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["retrato", "paisagem"] as const).map((f) => (
            <button key={f} type="button" id={`formato-${f}`} aria-pressed={resumo.efetivo === f} disabled={pend || rodando}
              onClick={() => agir(() => escolherFormatoAction(slug, f), f !== resumo.efetivo)}
              className={`rounded-lg border p-2.5 text-left text-xs transition disabled:opacity-50 ${resumo.efetivo === f ? "border-destaque bg-destaque/10" : "border-white/10 hover:bg-white/5"}`}>
              <span className="block font-semibold">{resumo.efetivo === f && "✓ "}{NOME[f]}</span>
              <span className="text-zinc-500">{f === "retrato" ? "Reels e Shorts, câmera em tela cheia" : "Câmera e conteúdo lado a lado"}</span>
            </button>
          ))}
        </div>
        {!resumo.escolhido && <p className="mt-1 text-[11px] text-zinc-500">Você ainda não escolheu: vale o retrato de sempre.</p>}
      </div>

      <div className="rounded-lg bg-white/5 p-3 text-xs">
        <p className="font-medium text-zinc-300">Sugestão {resumo.origem === "claude" ? "do Claude" : resumo.origem === "regras" ? "(regras simples)" : ""}</p>
        {s ? (
          <>
            <p id="formato-sugestao" className="mt-1 text-zinc-300">{NOME[s.formato]}. <span className="text-zinc-400">{s.motivo}</span></p>
            {s.formato !== resumo.efetivo && (
              <button type="button" id="formato-aceitar" disabled={pend || rodando} onClick={() => agir(() => escolherFormatoAction(slug, s.formato), true)} className="mt-2 rounded-md border border-white/10 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-50">Usar a sugestão</button>
            )}
          </>
        ) : <p className="mt-1 text-zinc-500">Ainda não há sugestão.</p>}
        <button type="button" id="formato-pedir" disabled={pend || rodando} onClick={() => agir(() => sugerirFormatoAction(slug))} className="mt-2 block rounded-md border border-white/10 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-50">
          {pend ? "Pensando…" : s ? "Pedir de novo ao Claude" : "Pedir sugestão ao Claude"} <span className="text-zinc-500">(~US$ 0,03)</span>
        </button>
      </div>

      <div className="rounded-lg bg-white/5 p-3 text-xs">
        <p className="font-medium text-zinc-300">Conteúdo para mostrar ao lado da câmera</p>
        <ul className="mt-1 space-y-0.5 text-zinc-400">
          <li id="formato-telas">{resumo.telas.length ? `Gravação de tela: ${resumo.telas.join(", ")}` : "Gravação de tela: nenhuma. Ponha ao lado dos takes um arquivo com “tela” no nome (ex.: take1-tela.mp4)."}</li>
          <li>{resumo.brolls ? `${resumo.brolls} arquivo(s) em broll/` : "Nada em broll/."}</li>
        </ul>
      </div>

      {s && (
        <div id="formato-blocos">
          <p className="text-xs font-medium text-zinc-300">Layout de cada bloco</p>
          {!paisagem && <p className="mt-1 text-[11px] text-zinc-500">O lado a lado só existe na paisagem. No retrato, todos os blocos ficam só com a câmera.</p>}
          <ul className="mt-2 space-y-2">
            {s.blocos.map((b) => {
              const fixo = BLOCOS_SO_CAMERA.test(b.bloco);
              return (
                <li key={b.bloco} className="rounded-lg border border-white/10 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">{b.bloco}</span>
                    <select data-bloco={b.bloco} value={paisagem ? b.layout : "camera"} disabled={!paisagem || fixo || pend || rodando}
                      onChange={(e) => agir(() => layoutDoBlocoAction(slug, b.bloco, e.target.value as LayoutDeVideo), true)}
                      className="max-w-[11rem] rounded-md border border-white/10 bg-[#0f0f12] px-1.5 py-1 text-[11px] disabled:opacity-50">
                      {LAYOUTS_DE_VIDEO.map((l) => <option key={l} value={l}>{ROTULO_LAYOUT[l]}</option>)}
                    </select>
                  </div>
                  {(fixo || b.motivo) && <p className="mt-1 text-[11px] text-zinc-500">{fixo ? "O rosto aparece aqui: só a câmera." : b.motivo}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {msg.erro && <p role="alert" className="text-xs text-red-400">{msg.erro}</p>}
      {msg.aviso && <p className="text-xs text-emerald-400">{msg.aviso}</p>}

      <div className="border-t border-white/10 pt-3">
        <button type="button" id="formato-aplicar" disabled={pend || rodando || !temProjeto} onClick={() => agir(() => aplicarFormatoAction(slug))}
          className={`w-full rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40 ${mudou ? "bg-destaque text-black" : "border border-white/10 text-zinc-300 hover:bg-white/5"}`}>
          {rodando ? "Aplicando…" : mudou ? "Aplicar ao vídeo (mudou desde a última montagem)" : "Aplicar ao vídeo"}
        </button>
        <p className="mt-1 text-[11px] text-zinc-500">Refaz os cortes, os textos e a capa neste formato e gera a prévia. Leva alguns minutos. O render final só acontece depois da sua aprovação.</p>
        {!temProjeto && <p className="mt-1 text-[11px] text-zinc-500">Disponível depois que o projeto for montado.</p>}
        {status && (rodando || status.erro) && status.log && <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-2 text-[10px] text-zinc-400">{status.log}</pre>}
      </div>
    </div>
  );
}
