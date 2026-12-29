"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarGuiaAction } from "@/app/actions-tipografia";

export function GuiaDetalhado({ id, guia }: { id: string; guia?: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  return (
    <div className="mt-3 rounded-lg bg-white/[0.03] p-3" data-guia>
      <div className="flex items-center gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Guia detalhado</h4>
        <button type="button" disabled={pendente} onClick={() => iniciar(async () => { setErro(""); const r = await criarGuiaAction(id); if (r.erro) setErro(r.erro); else router.refresh(); })} className="ml-auto rounded-md border border-borda px-2.5 py-1 text-xs hover:border-destaque disabled:opacity-40">
          {pendente ? "O Claude está escrevendo…" : guia ? "↻ Refazer" : "Gerar guia detalhado"}
        </button>
      </div>
      {guia ? (
        <details className="mt-2"><summary className="cursor-pointer text-sm text-zinc-300">Ler o guia</summary><pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap font-sans text-sm text-zinc-300">{guia}</pre></details>
      ) : <p className="mt-2 text-xs text-zinc-500">O Claude olha os quadros da referência e descreve legendas, transições e como reproduzir. Usado na montagem de tipografia mista. Leva alguns minutos.</p>}
      {erro && <p className="mt-2 text-sm text-red-400">{erro}</p>}
    </div>
  );
}
