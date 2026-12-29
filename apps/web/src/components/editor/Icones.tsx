import type { ReactNode } from "react";

const Svg = ({ d, className = "size-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export const Icone: Record<string, (p?: { className?: string }) => ReactNode> = {
  desfazer: (p) => <Svg d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" {...p} />,
  refazer: (p) => <Svg d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3" {...p} />,
  dividir: (p) => <Svg d="M12 3v18M7 7l-3 3 3 3M17 7l3 3-3 3" {...p} />,
  lixeira: (p) => <Svg d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" {...p} />,
  play: (p) => <Svg d="M7 4l13 8-13 8z" {...p} />,
  pausa: (p) => <Svg d="M8 4v16M16 4v16" {...p} />,
  mais: (p) => <Svg d="M12 5v14M5 12h14" {...p} />,
  menos: (p) => <Svg d="M5 12h14" {...p} />,
  video: (p) => <Svg d="M3 6h13v12H3zM16 10l5-3v10l-5-3" {...p} />,
  texto: (p) => <Svg d="M5 6V4h14v2M12 4v16M9 20h6" {...p} />,
  legenda: (p) => <Svg d="M3 5h18v14H3zM7 10h4M13 10h4M7 14h6" {...p} />,
  audio: (p) => <Svg d="M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z" {...p} />,
  plano: (p) => <Svg d="M4 5h16v4H4zM4 11h10v4H4zM4 17h16v2H4z" {...p} />,
  filtro: (p) => <Svg d="M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M3 12h18" {...p} />,
  efeito: (p) => <Svg d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" {...p} />,
  transicao: (p) => <Svg d="M3 7h6v10H3zM15 7h6v10h-6zM9 12h6M13 10l2 2-2 2" {...p} />,
  exportar: (p) => <Svg d="M12 15V3M7 8l5-5 5 5M4 15v5h16v-5" {...p} />,
  voltar: (p) => <Svg d="M15 5l-7 7 7 7" {...p} />,
  fechar: (p) => <Svg d="M6 6l12 12M18 6L6 18" {...p} />,
};
