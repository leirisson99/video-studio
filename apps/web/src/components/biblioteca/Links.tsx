"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { LinkReferencia } from "@videos-studio/core";
import { adicionarLinkAction, atualizarPreviaAction, removerLinkAction } from "@/app/actions-biblioteca";

const campo = "mt-1 w-full rounded-md border border-borda bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-destaque";
const rotulo = "text-[10px] font-semibold uppercase tracking-wider text-zinc-500";
const REDES: Record<string, string> = { instagram: "Instagram", youtube: "YouTube", pinterest: "Pinterest", tiktok: "TikTok", linkedin: "LinkedIn", x: "X", vimeo: "Vimeo" };

export function Links({ links }: { links: LinkReferencia[] }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [mais, setMais] = useState(false);
  const [f, setF] = useState({ titulo: "", notas: "", tags: "" });
  const [msg, setMsg] = useState<{ tipo: "erro" | "aviso"; texto: string }>();
  const [ocupado, executar] = useTransition();
  const rodar = (fn: () => Promise<{ erro?: string; aviso?: string }>, ok?: () => void) =>
    executar(async () => {
      const r = await fn();
      if (r.erro) setMsg({ tipo: "erro", texto: r.erro });
      else {
        setMsg(r.aviso ? { tipo: "aviso", texto: r.aviso } : undefined);
        ok?.();
        router.refresh();
      }
    });
  const adicionar = () => rodar(() => adicionarLinkAction({ url, ...f, tags: f.tags.split(",") }), () => { setUrl(""); setF({ titulo: "", notas: "", tags: "" }); setMais(false); });

  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-300">Links de referência <span className="text-xs font-normal text-zinc-600">{links.length}</span></h2>
        <span className="text-[11px] text-zinc-600">Instagram, YouTube, Pinterest, TikTok… ou qualquer página</span>
      </div>
      <div className="rounded-xl border border-destaque/40 bg-painel p-3">
        <div className="flex gap-2">
          <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && url.trim() && !ocupado && adicionar()} placeholder="Cole aqui o link do reel, vídeo ou pin…" className="min-w-0 flex-1 rounded-md border border-borda bg-black/40 px-3 py-2 text-sm outline-none focus:border-destaque" />
          <button disabled={ocupado || !url.trim()} onClick={adicionar} className="rounded-md bg-destaque px-4 py-2 text-sm font-bold text-black disabled:opacity-40">{ocupado ? "Buscando prévia…" : "Adicionar"}</button>
          <button onClick={() => setMais(!mais)} className="rounded-md border border-borda px-3 text-xs text-zinc-400 hover:border-destaque">{mais ? "Menos" : "Notas e tags"}</button>
        </div>
        {mais && (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div><label className={rotulo}>Título (opcional — senão vem do site)</label><input className={campo} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></div>
            <div><label className={rotulo}>Tags (vírgula)</label><input className={campo} value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></div>
            <div className="md:col-span-2"><label className={rotulo}>Notas — o que vale copiar</label><textarea rows={2} className={campo} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} /></div>
          </div>
        )}
        {msg && <p className={`mt-2 text-xs ${msg.tipo === "erro" ? "text-red-400" : "text-amber-300"}`}>{msg.texto}</p>}
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {links.map((l) => (
          <div key={l.id} className="flex gap-3 rounded-lg border border-borda bg-painel p-3">
            <div className="grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded-md bg-black text-[10px] text-zinc-600">
              {l.miniatura ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/biblioteca/referencias/${l.miniatura}`} alt="" className="size-full object-cover" />
              ) : (
                "sem prévia"
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {REDES[l.plataforma] && <span className="mb-1 inline-block rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-300">{REDES[l.plataforma]}</span>}
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium hover:text-destaque">{l.titulo || l.url}</a>
                  <p className="truncate text-[11px] text-zinc-600">{l.autor ? `${l.autor} · ` : ""}{l.url}</p>
                </div>
                <div className="flex shrink-0 gap-2 text-[11px] text-zinc-500">
                  {!l.miniatura && <button disabled={ocupado} onClick={() => rodar(() => atualizarPreviaAction(l.id))} className="hover:text-destaque">buscar prévia</button>}
                  <button disabled={ocupado} onClick={() => confirm("Remover este link?") && rodar(() => removerLinkAction(l.id))} className="hover:text-red-400" aria-label="Remover link">remover</button>
                </div>
              </div>
              {l.notas && <p className="mt-1 line-clamp-2 text-xs text-zinc-400">{l.notas}</p>}
              {l.tags.length > 0 && <p className="mt-1 text-[11px] text-zinc-500">{l.tags.map((t) => `#${t}`).join(" ")}</p>}
            </div>
          </div>
        ))}
        {links.length === 0 && <p className="text-xs text-zinc-600">Nenhum link ainda. Cole o endereço de um reel, vídeo ou pin acima.</p>}
      </div>
    </section>
  );
}
