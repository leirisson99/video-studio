"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { Tipografia } from "@videos-studio/core/tipografia-meta";
import { aplicarMontagemAction, feedbackAction } from "@/app/actions-tipografia";

interface Status { rodando: boolean; concluida: boolean; erro: boolean; log: string }

/** Como o episódio é montado: o padrão do app ou a tipografia mista. */
export function Montagem({ slug, atual, temProjeto }: { slug: string; atual: Tipografia; temProjeto: boolean }) {
  const router = useRouter();
  const [montagem, setMontagem] = useState(atual.montagem);
  const [trocarFundo, setTrocarFundo] = useState(atual.fundo !== "original");
  const [cor, setCor] = useState(atual.fundo === "original" ? "#b5592b" : atual.fundo);
  const [observacoes, setObservacoes] = useState(atual.observacoes);
  const [iniciando, iniciar] = useTransition();
  const [status, setStatus] = useState<Status | null>(null);
  const [erro, setErro] = useState("");
  const [vez, setVez] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [aprendido, setAprendido] = useState("");
  const [aprendendo, ensinar] = useTransition();

  useEffect(() => {
    let vivo = true;
    let eraRodando = false;
    let t: ReturnType<typeof setTimeout>;
    const consultar = async () => {
      const s: Status = await (await fetch(`/api/tarefa/${slug}/tipografia`, { cache: "no-store" })).json();
      if (!vivo) return;
      setStatus(s);
      if (eraRodando && !s.rodando) router.refresh();
      eraRodando = s.rodando;
      if (s.rodando) t = setTimeout(consultar, 2000);
    };
    consultar();
    return () => { vivo = false; clearTimeout(t); };
  }, [slug, router, vez]);

  const rodando = iniciando || !!status?.rodando;
  const aplicar = (refazerTextos: boolean) =>
    iniciar(async () => {
      setErro("");
      const r = await aplicarMontagemAction(slug, { montagem, fundo: trocarFundo ? cor : "original", observacoes }, refazerTextos);
      if (r.erro) setErro(r.erro);
      else setVez((v) => v + 1);
    });

  return (
    <section className="mt-4 space-y-3 border-t border-borda pt-4" data-montagem>
      <h3 className="text-sm font-semibold">Montagem</h3>
      <select value={montagem} onChange={(e) => setMontagem(e.target.value as Tipografia["montagem"])} disabled={rodando} aria-label="Montagem" className="w-full rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm">
        <option value="padrao">Padrão (legendas e textos da tela)</option>
        <option value="tipografia">Tipografia mista (palavra-chave gigante)</option>
      </select>
      {montagem === "tipografia" && (
        <>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={trocarFundo} onChange={(e) => setTrocarFundo(e.target.checked)} disabled={rodando} className="accent-[#ffd02e]" />
            Trocar o fundo
            <input type="color" value={cor} onChange={(e) => setCor(e.target.value)} disabled={rodando || !trocarFundo} aria-label="Cor do fundo" className="h-6 w-10 bg-transparent" />
          </label>
          {trocarFundo && <p className="text-xs text-zinc-500">O recorte mantém só a pessoa: microfone, mesa ou objeto na mão podem sumir.</p>}
          <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} disabled={rodando} rows={3} aria-label="Regras para os textos" placeholder="Opcional: regras da série para os textos" className="w-full rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm" />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={rodando || !temProjeto} onClick={() => aplicar(false)} className="rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40">{rodando ? "Gerando a prévia…" : "Aplicar e gerar prévia"}</button>
        {montagem === "tipografia" && atual.blocos.length > 0 && <button type="button" disabled={rodando || !temProjeto} onClick={() => aplicar(true)} className="rounded-md border border-borda px-3 py-1.5 text-xs disabled:opacity-40">Refazer os textos</button>}
      </div>
      {!temProjeto && <p className="text-xs text-zinc-500">Disponível depois que o projeto do episódio for montado.</p>}
      {erro && <p className="text-xs text-red-400">{erro}</p>}
      {status?.erro && !rodando && <p className="text-xs text-red-400">Falhou. Veja o log abaixo.</p>}
      {status?.log && (rodando || status.erro) && <pre className="max-h-40 overflow-auto rounded-lg bg-black/60 p-2 text-[11px] text-zinc-400">{status.log}</pre>}
      <div className="space-y-2 border-t border-borda pt-3">
        <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} disabled={aprendendo} rows={3} aria-label="Feedback sobre o vídeo" placeholder="O que melhorar? O editor aprende para este e os próximos vídeos." className="w-full rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm" />
        <button type="button" disabled={aprendendo || rodando || !feedback.trim()} onClick={() => ensinar(async () => { setErro(""); setAprendido(""); const r = await feedbackAction(slug, feedback); if (r.erro) setErro(r.erro); else { setFeedback(""); setAprendido(r.resumo ?? ""); } })} className="rounded-md border border-borda px-3 py-1.5 text-xs disabled:opacity-40">{aprendendo ? "Aprendendo…" : "Enviar feedback"}</button>
        {aprendido && <p role="status" className="whitespace-pre-line text-xs text-emerald-300">{aprendido}{"\n"}Gere a prévia de novo para ver.</p>}
      </div>
      {atual.montagem === "tipografia" && atual.blocos.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-zinc-400">{atual.blocos.length} blocos de texto</summary>
          <ul className="mt-2 space-y-1">
            {atual.blocos.map((b, i) => (
              <li key={i} className="rounded border border-borda px-2 py-1">
                <span className="mr-2 text-[11px] text-zinc-500 tabular-nums">{b.linhas[0].t.toFixed(1)}s</span>
                {b.linhas.map((l, j) => <span key={j} className={l.papel === "k" ? "font-bold text-destaque" : ""}>{l.texto} </span>)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
