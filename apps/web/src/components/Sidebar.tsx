"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const I = (d: string) => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

const ITENS: { href: string; rotulo: string; icone: ReactNode }[] = [
  { href: "/", rotulo: "Dashboard", icone: I("M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10") },
  { href: "/roteirista", rotulo: "Roteirista", icone: I("M4 20l4-1 11-11a2.1 2.1 0 00-3-3L5 16l-1 4zM14 7l3 3") },
  { href: "/episodios", rotulo: "Episódios", icone: I("M4 5h16v14H4zM4 9h16M8 5v4M16 5v4") },
  { href: "/biblioteca", rotulo: "Biblioteca", icone: I("M4 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2z") },
  { href: "/calendario", rotulo: "Calendário", icone: I("M5 5h14v15H5zM5 9h14M9 3v4M15 3v4M9 13h2M13 13h2M9 16h2") },
  { href: "/carrosseis", rotulo: "Carrosséis", icone: I("M7 6h10v12H7zM3 8v8M21 8v8") },
  { href: "/memoria", rotulo: "Memória", icone: I("M9 3h6v3H9zM5 6h14v15H5zM9 11h6M9 15h6") },
  { href: "/efeitos", rotulo: "Efeitos", icone: I("M13 2L4 14h7l-1 8 9-12h-7z") },
  { href: "/estilos", rotulo: "Estilos", icone: I("M4 17V7l4 4 4-7 4 7 4-4v10zM4 20h16") },
  { href: "/skills", rotulo: "Skills", icone: I("M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z") },
  { href: "/conexoes", rotulo: "Conexões", icone: I("M9 7V3M15 7V3M7 7h10v4a5 5 0 01-10 0zM12 16v5") },
  { href: "/configuracoes", rotulo: "Configurações", icone: I("M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6") },
];

export function Sidebar() {
  const atual = usePathname();
  const ativo = (h: string) => (h === "/" ? atual === "/" : atual.startsWith(h));
  return (
    <aside className="flex w-16 shrink-0 flex-col border-r border-borda bg-[#0a0c11] lg:w-56">
      <Link href="/" className="flex h-12 items-center gap-2 border-b border-borda px-4 font-extrabold tracking-tight">
        <span className="grid size-6 place-items-center rounded bg-destaque text-xs text-black">▶</span>
        <span className="hidden lg:inline">Videos <span className="text-destaque">Studio</span></span>
      </Link>
      <nav className="flex flex-1 flex-col gap-1 p-2">
        {ITENS.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            title={i.rotulo}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${ativo(i.href) ? "bg-destaque/15 text-destaque" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"}`}
          >
            {i.icone}
            <span className="hidden lg:inline">{i.rotulo}</span>
          </Link>
        ))}
      </nav>
      <p className="hidden p-4 text-[11px] text-zinc-600 lg:block">Tudo roda local, na sua máquina.</p>
    </aside>
  );
}
