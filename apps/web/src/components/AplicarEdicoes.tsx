"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { aplicarEdicoes } from "@/app/actions";

interface Status { rodando: boolean; concluida: boolean; erro: boolean; log: string }

/** Aviso de edições pendentes + botão que refaz legendas, projeto e prévia. */
export function AplicarEdicoes({ slug, pendente }: { slug: string; pendente: boolean }) {
  const router = useRouter();
  const [iniciando, iniciar] = useTransition();
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let vivo = true;
    let eraRodando = false;
    const consultar = async () => {
      const s: Status = await (await fetch(`/api/tarefa/${slug}/aplicar-edicoes`, { cache: "no-store" })).json();
      if (!vivo) return;
      setStatus(s);
      if (eraRodando && !s.rodando) router.refresh();
      eraRodando = s.rodando;
    };
    consultar();
    const t = setInterval(consultar, 2000);
    return () => { vivo = false; clearInterval(t); };
  }, [slug, router]);

  const rodando = iniciando || status?.rodando;
  if (!pendente && !rodando && !status?.erro) return null;

  return (
    <section className="rounded-lg border border-amber-400/40 bg-amber-400/5 p-4">
      <h3 className="text-sm font-semibold">Edições nos cortes</h3>
      <p className="mt-1 text-xs text-zinc-400">
        {rodando ? "Refazendo legendas, projeto e prévia…" : pendente ? "O plano mudou: o vídeo ao lado ainda é o anterior e a aprovação foi removida." : ""}
      </p>
      {!rodando && pendente && (
        <button onClick={() => iniciar(async () => { await aplicarEdicoes(slug); })} className="mt-3 rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black">Aplicar edições (refaz a prévia)</button>
      )}
      {status?.erro && !rodando && <p className="mt-2 text-xs text-red-400">Falhou. Veja o log abaixo.</p>}
      {status?.log && (rodando || status.erro) && <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-black/60 p-2 text-[11px] text-zinc-400">{status.log}</pre>}
    </section>
  );
}
