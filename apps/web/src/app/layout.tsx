import type { Metadata } from "next";
import { Sidebar } from "@/components/Sidebar";
import "./globals.css";

export const metadata: Metadata = { title: "Videos Studio", description: "Edição de vídeos curtos, local." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center justify-between border-b border-borda bg-[#0a0c11] px-5">
            <span className="text-xs text-zinc-500">Retrato 9:16 (1080×1920) ou paisagem 16:9 (1920×1080) · 30 fps</span>
            <span className="rounded-full bg-emerald-400/10 px-2.5 py-0.5 text-[11px] text-emerald-300">● local</span>
          </header>
          <main className="min-h-0 flex-1 overflow-auto">{children}</main>
        </div>
      </body>
    </html>
  );
}
