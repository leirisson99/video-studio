import type { ReactNode } from "react";

/** Painel de editor: barra de título pequena + conteúdo. */
export function Painel({ titulo, acao, children, className = "" }: { titulo: string; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`flex min-h-0 flex-col border-borda bg-painel ${className}`}>
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-borda px-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{titulo}</h2>
        {acao}
      </header>
      <div className="relative min-h-0 flex-1 overflow-auto">{children}</div>
    </section>
  );
}

export function Pagina({ titulo, subtitulo, acao, children }: { titulo: string; subtitulo?: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl p-8">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-zinc-500">{subtitulo}</p>}
        </div>
        {acao}
      </div>
      {children}
    </div>
  );
}
