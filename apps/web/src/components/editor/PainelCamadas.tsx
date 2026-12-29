"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { recortarPessoaAction } from "@/app/actions-sons";

export type EstadoRecorte = "pronto" | "falta" | "velho";
interface Status { rodando: boolean; erro: boolean; log: string }

/** Aba Camadas: recorte da pessoa, para o texto passar atrás dela. */
export function PainelCamadas({ slug, estado, textoAtras, temProjeto }: { slug: string; estado: EstadoRecorte; textoAtras: number; temProjeto: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [pend, iniciar] = useTransition();

  useEffect(() => {
    let vivo = true;
    let era = false;
    const consultar = async () => {
      const s: Status = await (await fetch(`/api/tarefa/${slug}/recortar-pessoa`, { cache: "no-store" })).json();
      if (!vivo) return;
      setStatus(s);
      if (era && !s.rodando) router.refresh();
      era = s.rodando;
    };
    void consultar();
    const t = setInterval(consultar, 3000);
    return () => { vivo = false; clearInterval(t); };
  }, [slug, router]);

  const rodando = status?.rodando;
  const progresso = status?.log.match(/Frame (\d+)\/(\d+)/g)?.pop();
  return (
    <div className="space-y-3 p-3 text-sm">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Texto atrás da pessoa</h3>
      <p className="text-xs text-zinc-400">
        A pessoa é recortada do vídeo e fica na frente do título, que passa por trás dela. Roda no seu computador: leva cerca de 18 segundos por segundo de vídeo, e a primeira vez baixa o modelo de recorte.
      </p>
      <div id="camadas-estado" className="rounded-lg bg-white/5 p-3 text-xs">
        {estado === "pronto" && <p className="text-emerald-400">Recorte pronto para este vídeo.</p>}
        {estado === "velho" && <p className="text-amber-400">O recorte é de uma versão anterior dos cortes. Recorte de novo.</p>}
        {estado === "falta" && <p className="text-zinc-300">Ainda não há recorte.</p>}
        <p className="mt-1 text-zinc-500">
          {textoAtras > 0 ? `Os primeiros ${textoAtras} título(s) passam atrás da pessoa.` : "O efeito está desligado."} Ajuste em <Link href="/efeitos" className="underline hover:text-zinc-300">Efeitos</Link>.
        </p>
      </div>
      {!temProjeto && <p className="text-xs text-zinc-500">Monte o projeto antes (corte o vídeo).</p>}
      {rodando ? (
        <p className="text-xs text-zinc-300">Trabalhando… {progresso ?? "preparando o recorte"}. Depois renderiza a prévia sozinho.</p>
      ) : (
        <button
          type="button"
          id="camadas-recortar"
          disabled={pend || !temProjeto || textoAtras === 0 || estado === "pronto"}
          onClick={() => iniciar(async () => { await recortarPessoaAction(slug); })}
          className="rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40"
        >
          {estado === "velho" ? "Recortar de novo" : "Recortar a pessoa"}
        </button>
      )}
      {status?.erro && !rodando && status.log && <pre className="max-h-28 overflow-auto rounded bg-black/60 p-2 text-[10px] text-zinc-400">{status.log}</pre>}
      <p className="text-xs text-zinc-600">Cabelo e mãos em movimento podem sair com borda. Confira a prévia.</p>
    </div>
  );
}
