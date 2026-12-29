import type { Efeito } from "@videos-studio/core/efeitos-meta";

/** Mini animação em CSS só para dar uma ideia do efeito. Não é o render real. */
export function Previa({ efeito }: { efeito: Efeito }) {
  const ms = efeito.parametros.find((p) => p.unidade === "ms")?.valor;
  const d = `${Math.max(1.2, (ms ?? 800) / 1000 + 0.9)}s`;
  const L = (nome: string, extra: object = {}) => ({ animationName: nome, ["--d" as string]: d, ...extra }) as React.CSSProperties;
  const Txt = ({ nome, children = "Texto" }: { nome: string; children?: React.ReactNode }) => (
    <span className="fx-txt fx-loop" style={L(nome)}>{children}</span>
  );
  let corpo: React.ReactNode;
  switch (efeito.previa) {
    case "entrada": corpo = <Txt nome="fx-entrada" />; break;
    case "mascara": corpo = <Txt nome="fx-mascara">Manchete</Txt>; break;
    case "palavras": corpo = <span className="fx-txt flex gap-1.5">{["Uma", "por", "vez"].map((w, i) => <span key={w} className="fx-loop" style={L("fx-palavra", { animationDelay: `${i * 0.18}s` })}>{w}</span>)}</span>; break;
    case "janela": corpo = <span className="text-4xl font-black text-transparent" style={{ backgroundImage: "linear-gradient(90deg,#ff7a00,#3a8bff)", WebkitBackgroundClip: "text" }}>ABRE</span>; break;
    case "zoom-in": corpo = <div className="fx-loop size-12 rounded-full bg-zinc-500" style={L("fx-zoom-in")} />; break;
    case "zoom-out": corpo = <div className="fx-loop size-12 rounded-full bg-zinc-500" style={L("fx-zoom-out")} />; break;
    case "pullback": corpo = <div className="fx-loop size-12 rounded-full bg-zinc-500" style={L("fx-pullback")} />; break;
    case "corte-zoom": corpo = <div className="fx-loop size-12 rounded-full bg-zinc-500" style={L("fx-corte", { animationTimingFunction: "steps(1,end)" })} />; break;
    case "wipe": corpo = <div className="fx-loop absolute inset-0 bg-orange-500" style={L("fx-wipe", { animationTimingFunction: "cubic-bezier(.7,0,.3,1)" })} />; break;
    case "glitch": corpo = <Txt nome="fx-glitch">ERRO</Txt>; break;
    case "blur": corpo = <div className="fx-loop h-8 w-20 rounded bg-sky-500" style={L("fx-blur")} />; break;
    case "glow": corpo = <Txt nome="fx-glow">100%</Txt>; break;
    case "paralaxe": corpo = (
      <>
        <div className="fx-loop absolute left-4 top-6 size-14 rounded bg-zinc-700" style={L("fx-paralaxe", { animationTimingFunction: "ease-in-out", animationDuration: "3s" })} />
        <div className="fx-loop absolute left-[44%] top-9 size-12 rounded-full bg-zinc-500" style={L("fx-paralaxe", { animationTimingFunction: "ease-in-out", animationDuration: "3s", animationDirection: "reverse" })} />
        <span className="fx-txt fx-loop relative" style={L("fx-paralaxe", { animationTimingFunction: "ease-in-out", animationDuration: "1.5s" })}>Texto</span>
      </>
    ); break;
    case "som": corpo = <div className="flex h-10 items-end gap-1">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="fx-loop h-full w-1.5 origin-bottom rounded bg-destaque" style={L("fx-som", { animationDelay: `${i * 0.12}s`, animationDuration: "0.9s" })} />)}</div>; break;
    case "grain": corpo = <><span className="fx-txt">Vídeo</span><div className="fx-loop absolute inset-0 opacity-30" style={L("fx-grao", { backgroundImage: "radial-gradient(#fff 1px, transparent 1.2px)", backgroundSize: "5px 5px", animationDuration: ".5s", animationTimingFunction: "steps(4)" })} /></>; break;
    case "atras": corpo = <><span className="absolute text-4xl font-black text-white">TEXTO</span><div className="absolute bottom-0 h-14 w-12 rounded-t-full bg-zinc-600" /></>; break;
    case "match": corpo = <div className="fx-loop h-10 bg-destaque" style={L("fx-match", { animationTimingFunction: "ease-in-out", animationDirection: "alternate" })} />; break;
    default: corpo = <span className="fx-txt text-zinc-500">✦</span>;
  }
  return <div className="fx-palco" aria-hidden>{corpo}</div>;
}
