"use client";
import type { RefObject } from "react";
import type { Midia } from "../Estudio";
import { Icone } from "./Icones";

export const timecode = (s: number, fps = 30) => {
  const q = Math.round(s * fps);
  const f = q % fps;
  const t = Math.floor(q / fps);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}:${String(f).padStart(2, "0")}`;
};

interface Props {
  midias: Midia[];
  aba: number;
  aoAba: (i: number) => void;
  video: RefObject<HTMLVideoElement | null>;
  tempo: number;
  duracao: number;
  tocando: boolean;
  aoAlternar: () => void;
  aoBuscar: (t: number) => void;
  quadro?: string;
  aoVideo: { tempo: (t: number) => void; tocando: (v: boolean) => void; duracao: (d: number) => void };
}

/** Monitor no estilo dos editores de vídeo: tela com o quadro do vídeo e barra de controles própria. */
export function Monitor({ midias, aba, aoAba, video, tempo, duracao, tocando, aoAlternar, aoBuscar, aoVideo, quadro = "9:16" }: Props) {
  const atual = midias[aba];
  const ehVideo = atual?.tipo === "video";
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 bg-[#0c0c0f]">
        <div className="absolute inset-0 flex items-center justify-center p-4">
          {!atual ? (
            <p className="text-sm text-zinc-500">Nada para mostrar ainda.</p>
          ) : ehVideo ? (
            <video
              key={atual.url}
              ref={video}
              src={atual.url}
              preload="metadata"
              onClick={aoAlternar}
              onTimeUpdate={(e) => aoVideo.tempo(e.currentTarget.currentTime)}
              onPlay={() => aoVideo.tocando(true)}
              onPause={() => aoVideo.tocando(false)}
              onEnded={() => aoVideo.tocando(false)}
              onLoadedMetadata={(e) => aoVideo.duracao(e.currentTarget.duration)}
              className="max-h-full max-w-full cursor-pointer rounded-md bg-black shadow-2xl shadow-black/60"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={atual.url} src={atual.url} alt={atual.rotulo} className="max-h-full max-w-full rounded-md object-contain shadow-2xl shadow-black/60" />
          )}
        </div>
      </div>

      <div className="flex h-12 shrink-0 items-center gap-3 border-t border-white/5 px-3">
        <button
          type="button"
          onClick={aoAlternar}
          disabled={!ehVideo}
          title={tocando ? "Pausar (Espaço)" : "Reproduzir (Espaço)"}
          aria-label={tocando ? "Pausar" : "Reproduzir"}
          className="grid size-8 place-items-center rounded-full bg-white text-black transition hover:scale-105 disabled:opacity-30"
        >
          {tocando ? Icone.pausa({ className: "size-4" }) : Icone.play({ className: "size-4" })}
        </button>
        <span className="font-mono text-xs tabular-nums text-zinc-300">
          <span className="text-white">{timecode(tempo)}</span> <span className="text-zinc-600">/</span> {timecode(duracao)}
        </span>
        <input
          type="range"
          aria-label="Posição do vídeo"
          min={0}
          max={Math.max(duracao, 0.01)}
          step={0.01}
          value={Math.min(tempo, duracao)}
          disabled={!ehVideo}
          onChange={(e) => aoBuscar(Number(e.target.value))}
          className="h-1 min-w-0 flex-1 cursor-pointer accent-[#ffd60a] disabled:opacity-30"
        />
        <div className="flex rounded-lg bg-white/5 p-0.5" role="tablist" aria-label="O que mostrar">
          {midias.map((m, i) => (
            <button key={m.rotulo} role="tab" aria-selected={i === aba} type="button" onClick={() => aoAba(i)} className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${i === aba ? "bg-white/15 text-white" : "text-zinc-400 hover:text-zinc-200"}`}>
              {m.rotulo}
            </button>
          ))}
        </div>
        <span className="hidden rounded bg-white/5 px-2 py-1 text-[11px] text-zinc-400 xl:inline">{quadro}</span>
      </div>
    </div>
  );
}
