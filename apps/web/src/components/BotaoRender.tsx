"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { renderizarFinal } from "@/app/actions";

interface Status { rodando: boolean; concluido: boolean; erro: boolean; log: string }

export function BotaoRender({ slug, aprovado, jaTemFinal }: { slug: string; aprovado: boolean; jaTemFinal: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [status, setStatus] = useState<Status | null>(null);
  const [falha, setFalha] = useState<string>();

  // consulta o andamento enquanto houver render rodando e atualiza a página quando terminar
  useEffect(() => {
    let vivo = true;
    let eraRodando = false;
    const consultar = async () => {
      const s: Status = await (await fetch(`/api/render/${slug}`, { cache: "no-store" })).json();
      if (!vivo) return;
      setStatus(s);
      if (eraRodando && !s.rodando) router.refresh();
      eraRodando = s.rodando;
    };
    consultar();
    const t = setInterval(() => (eraRodando || pendente) && consultar(), 2000);
    const t2 = setInterval(consultar, 10000);
    return () => { vivo = false; clearInterval(t); clearInterval(t2); };
  }, [slug, router, pendente]);

  const rodando = pendente || status?.rodando;
  return (
    <section className="rounded-lg border border-borda bg-black/20 p-4">
      <h3 className="text-sm font-semibold">Render final</h3>
      <button
        disabled={!aprovado || rodando}
        onClick={() => { setFalha(undefined); iniciar(async () => { try { await renderizarFinal(slug); } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } }); }}
        className="mt-3 rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40"
      >
        {rodando ? "Renderizando…" : jaTemFinal ? "Renderizar de novo" : "Renderizar final"}
      </button>
      {!aprovado && <p className="mt-2 text-xs text-zinc-400">Aprove o plano para liberar o render final.</p>}
      {falha && <p className="mt-2 text-sm text-red-400">{falha}</p>}
      {status?.erro && !rodando && <p className="mt-2 text-sm text-red-400">O último render falhou. Veja o log abaixo.</p>}
      {status?.concluido && !rodando && <p className="mt-2 text-sm text-emerald-300">Render concluído.</p>}
      {status?.log && (rodando || status.erro) && (
        <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-black/60 p-3 text-xs text-zinc-400">{status.log}</pre>
      )}
    </section>
  );
}
