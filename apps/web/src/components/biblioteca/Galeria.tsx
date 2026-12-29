"use client";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { colarLinkAction, excluirArquivo, salvarAnotacao } from "@/app/actions-biblioteca";
import type { ItemComNotas } from "@/lib/biblioteca";

const url = (i: ItemComNotas) => `/api/biblioteca/${i.pasta}/${i.caminho.split("/").map(encodeURIComponent).join("/")}`;
const campo = "mt-1 w-full rounded-md border border-borda bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-destaque";
const rotulo = "text-[10px] font-semibold uppercase tracking-wider text-zinc-500";
const tam = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.ceil(b / 1e3)} KB`);

function Miniatura({ i, grande }: { i: ItemComNotas; grande?: boolean }) {
  if (i.tipo === "imagem")
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url(i)} alt={i.meta.titulo || i.nome} loading="lazy" className={grande ? "max-h-full max-w-full object-contain" : "size-full object-cover"} />;
  if (i.tipo === "video")
    return <video src={url(i)} preload="metadata" controls={grande} muted={!grande} className={grande ? "max-h-full max-w-full" : "size-full object-cover"} />;
  if (i.tipo === "audio")
    return grande ? <audio src={url(i)} controls autoPlay className="w-full max-w-md" /> : <span className="text-2xl" aria-label="áudio">♪</span>;
  return <span className="text-xs text-zinc-600">{i.nome.split(".").pop()}</span>;
}

function Detalhe({ i, aoFechar }: { i: ItemComNotas; aoFechar: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ titulo: i.meta.titulo, notas: i.meta.notas, fonte: i.meta.fonte, tags: i.meta.tags.join(", ") });
  const [erro, setErro] = useState<string>();
  const [ocupado, executar] = useTransition();
  const editavel = i.pasta !== "bruto";
  const rodar = (fn: () => Promise<{ erro?: string }>, fechar = false) =>
    executar(async () => {
      const r = await fn();
      if (r.erro) return setErro(r.erro);
      setErro(undefined);
      router.refresh();
      if (fechar) aoFechar();
    });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={aoFechar}>
      <div className="grid h-[88vh] w-full max-w-5xl grid-cols-1 overflow-hidden rounded-xl border border-borda bg-painel lg:grid-cols-[minmax(0,1fr)_22rem]" onClick={(e) => e.stopPropagation()}>
        <div className="grid min-h-0 place-items-center bg-black p-3"><div className="grid size-full place-items-center"><Miniatura i={i} grande /></div></div>
        <div className="min-h-0 space-y-3 overflow-auto p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><p className="truncate text-sm font-semibold" title={i.nome}>{i.nome}</p><p className="text-[11px] text-zinc-500">{tam(i.tamanho)} · workspace/{i.pasta}/{i.caminho}</p></div>
            <button onClick={aoFechar} className="rounded border border-borda px-2 text-sm hover:border-destaque" aria-label="Fechar">✕</button>
          </div>
          {editavel ? (
            <>
              <div><label className={rotulo}>Título</label><input className={campo} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></div>
              <div><label className={rotulo}>Notas</label><textarea rows={4} className={campo} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="o que vale copiar, onde usar…" /></div>
              <div><label className={rotulo}>Tags (separadas por vírgula)</label><input className={campo} value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} placeholder="gancho, tela-cheia" /></div>
              <div><label className={rotulo}>Fonte / créditos</label><input className={campo} value={f.fonte} onChange={(e) => setF({ ...f, fonte: e.target.value })} placeholder="link do post ou autor" /></div>
              {erro && <p className="text-xs text-red-400">{erro}</p>}
              <div className="flex gap-2">
                <button disabled={ocupado} onClick={() => rodar(() => salvarAnotacao(i.pasta, i.caminho, { ...f, tags: f.tags.split(",") }))} className="flex-1 rounded-md bg-destaque px-3 py-1.5 text-sm font-bold text-black disabled:opacity-50">Salvar</button>
                <button disabled={ocupado} onClick={() => { if (confirm(`Excluir "${i.nome}"? Ele vai para workspace/lixeira/ (não é apagado de vez).`)) rodar(() => excluirArquivo(i.pasta, i.caminho), true); }} className="rounded-md border border-borda px-3 py-1.5 text-sm text-red-300 hover:border-red-400 disabled:opacity-50">Excluir</button>
              </div>
            </>
          ) : (
            <p className="text-xs text-zinc-500">Brutos são somente leitura: o sistema nunca altera as gravações.</p>
          )}
          <button onClick={() => navigator.clipboard?.writeText(`workspace/${i.pasta}/${i.caminho}`)} className="text-[11px] text-zinc-500 underline hover:text-zinc-300">Copiar caminho</button>
        </div>
      </div>
    </div>
  );
}

export function EnviarArquivos({ pasta }: { pasta: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string>();
  const [erros, setErros] = useState<string[]>([]);
  const [ativo, setAtivo] = useState(false);
  const [link, setLink] = useState("");
  const [colando, colar] = useTransition();

  const colarLink = () =>
    colar(async () => {
      setErros([]);
      const r = await colarLinkAction(pasta, link);
      if (r.erro) setErros([r.erro]);
      else {
        setLink("");
        if (r.aviso) setErros([r.aviso]);
        router.refresh();
      }
    });

  async function enviar(files: FileList | File[]) {
    const lista = [...files];
    const falhas: string[] = [];
    for (const [k, f] of lista.entries()) {
      setMsg(`Enviando ${k + 1} de ${lista.length}: ${f.name}`);
      try {
        const r = await fetch(`/api/biblioteca/${pasta}?nome=${encodeURIComponent(f.name)}`, { method: "PUT", body: f });
        if (!r.ok) falhas.push(`${f.name}: ${(await r.json().catch(() => ({}))).erro ?? "falhou"}`);
      } catch {
        falhas.push(`${f.name}: falhou`);
      }
    }
    setMsg(undefined);
    setErros(falhas);
    router.refresh();
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setAtivo(true); }}
      onDragLeave={() => setAtivo(false)}
      onDrop={(e) => { e.preventDefault(); setAtivo(false); if (e.dataTransfer.files.length) enviar(e.dataTransfer.files); }}
      className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 text-sm ${ativo ? "border-destaque bg-destaque/10" : "border-borda"}`}
    >
      <span className="text-zinc-400">{msg ?? "Arraste arquivos para cá ou"}</span>
      <input ref={entrada} type="file" multiple className="hidden" onChange={(e) => e.target.files && enviar(e.target.files)} />
      <button disabled={!!msg} onClick={() => entrada.current?.click()} className="rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50">Enviar arquivos</button>
      <div className="flex basis-full gap-2">
        <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && link.trim() && !colando && colarLink()} placeholder={pasta === "referencias" ? "…ou cole um link (reel, vídeo, pin, imagem)" : "…ou cole o link direto de uma imagem/vídeo (.jpg, .png, .mp4)"} className="min-w-0 flex-1 rounded-md border border-borda bg-black/40 px-3 py-1.5 text-sm outline-none focus:border-destaque" />
        <button disabled={colando || !link.trim()} onClick={colarLink} className="rounded-md border border-borda px-3 py-1.5 text-xs hover:border-destaque disabled:opacity-40">{colando ? "Buscando…" : "Adicionar link"}</button>
      </div>
      {erros.length > 0 && <ul className="basis-full text-xs text-red-400">{erros.map((e) => <li key={e}>{e}</li>)}</ul>}
    </div>
  );
}

export function Galeria({ itens, editavel }: { itens: ItemComNotas[]; editavel: boolean }) {
  const [busca, setBusca] = useState("");
  const [tag, setTag] = useState<string>();
  const [tipo, setTipo] = useState<"todos" | "video" | "imagem" | "audio">("todos");
  const [aberto, setAberto] = useState<string>();
  const tags = useMemo(() => [...new Set(itens.flatMap((i) => i.meta.tags))].sort(), [itens]);
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return itens.filter((i) => (tipo === "todos" || i.tipo === tipo) && (!tag || i.meta.tags.includes(tag)) && (!q || `${i.nome} ${i.meta.titulo} ${i.meta.notas} ${i.meta.tags.join(" ")} ${i.meta.fonte}`.toLowerCase().includes(q)));
  }, [itens, busca, tag, tipo]);
  const atual = itens.find((i) => `${i.pasta}/${i.caminho}` === aberto);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, título, nota ou tag…" className="min-w-0 flex-1 rounded-md border border-borda bg-black/40 px-3 py-1.5 text-sm outline-none focus:border-destaque" />
        {(["todos", "video", "imagem", "audio"] as const).map((t) => (
          <button key={t} onClick={() => setTipo(t)} className={`rounded-md px-2.5 py-1 text-xs ${tipo === t ? "bg-destaque font-bold text-black" : "border border-borda text-zinc-300"}`}>{t === "todos" ? "Todos" : t === "video" ? "Vídeos" : t === "imagem" ? "Imagens" : "Áudios"}</button>
        ))}
      </div>
      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {tags.map((t) => <button key={t} onClick={() => setTag(tag === t ? undefined : t)} className={`rounded-full px-2.5 py-0.5 text-[11px] ${tag === t ? "bg-destaque text-black" : "bg-white/10 text-zinc-300 hover:bg-white/20"}`}>#{t}</button>)}
        </div>
      )}
      {filtrados.length === 0 ? (
        <div className="rounded-xl border border-dashed border-borda p-10 text-center text-sm text-zinc-500">{itens.length ? "Nada encontrado com esse filtro." : editavel ? "Vazio. Envie arquivos acima." : "Vazio."}</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
          {filtrados.map((i) => (
            <button key={`${i.pasta}/${i.caminho}`} onClick={() => setAberto(`${i.pasta}/${i.caminho}`)} className="overflow-hidden rounded-lg border border-borda bg-painel text-left transition hover:border-destaque">
              <div className="grid aspect-[9/16] place-items-center bg-black"><Miniatura i={i} /></div>
              <div className="p-2">
                <p className="truncate text-xs" title={i.nome}>{i.meta.titulo || i.nome}</p>
                <p className="truncate text-[10px] text-zinc-600">{i.meta.tags.length ? i.meta.tags.map((t) => `#${t}`).join(" ") : tam(i.tamanho)}</p>
              </div>
            </button>
          ))}
        </div>
      )}
      {atual && <Detalhe key={`${atual.pasta}/${atual.caminho}`} i={atual} aoFechar={() => setAberto(undefined)} />}
    </>
  );
}
