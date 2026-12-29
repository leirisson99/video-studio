"use client";
import { useRef, useState } from "react";
import { LAYOUTS, TIPOS_SLIDE, type Layout, type Slide, type TipoSlide } from "@videos-studio/core/carrossel";

const ROTULO: Record<TipoSlide, string> = { capa: "Capa", conteudo: "Conteúdo", lista: "Lista", cta: "Chamada final" };
const ROTULO_LAYOUT: Record<Layout, string> = {
  texto: "Só texto (imagem vira fundo)",
  "imagem-topo": "Imagem no topo + texto",
  "imagem-cheia": "Imagem em tela cheia + legenda",
  exemplo: "Exemplo (print/foto emoldurado)",
};
const campo = "mt-1 w-full rounded-md border border-borda bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-destaque";
const rotulo = "text-[10px] font-semibold uppercase tracking-wider text-zinc-500";

export function FormSlide({ slide, imagens, aoMudar, aoEnviar, aoGerar }: { slide: Slide; imagens: string[]; aoMudar: (s: Slide) => void; aoEnviar: (f: File) => Promise<string | undefined>; aoGerar: (descricao: string) => Promise<string | undefined> }) {
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string>();
  const entrada = useRef<HTMLInputElement>(null);
  const [desenho, setDesenho] = useState("");
  const [gerando, setGerando] = useState(false);
  const [erroGerar, setErroGerar] = useState<string>();
  const set = <K extends keyof Slide>(k: K, v: Slide[K]) => aoMudar({ ...slide, [k]: v });
  return (
    <div className="space-y-3">
      <div>
        <label className={rotulo}>Tipo</label>
        <select className={campo} value={slide.tipo} onChange={(e) => set("tipo", e.target.value as TipoSlide)}>
          {TIPOS_SLIDE.map((t) => <option key={t} value={t}>{ROTULO[t]}</option>)}
        </select>
      </div>
      <div>
        <label className={rotulo}>Título</label>
        <textarea data-pt="titulo" className={campo} rows={2} value={slide.titulo} onChange={(e) => set("titulo", e.target.value)} />
        <p className="mt-1 text-[10px] text-zinc-600">Use **palavra** para destacar em amarelo.</p>
      </div>
      {slide.tipo !== "lista" && (
        <div>
          <label className={rotulo}>Texto</label>
          <textarea data-pt="texto" className={campo} rows={4} value={slide.texto} onChange={(e) => set("texto", e.target.value)} />
        </div>
      )}
      {slide.tipo === "lista" && (
        <div>
          <label className={rotulo}>Itens (um por linha)</label>
          <textarea data-pt="itens" className={campo} rows={6} value={slide.itens.join("\n")} onChange={(e) => set("itens", e.target.value.split("\n"))} />
        </div>
      )}
      {slide.tipo === "cta" && (
        <div>
          <label className={rotulo}>Texto do botão</label>
          <input data-pt="destaque" className={campo} value={slide.destaque} onChange={(e) => set("destaque", e.target.value)} />
        </div>
      )}
      <div className="rounded-lg border border-borda bg-black/20 p-3">
        <label className={rotulo}>Imagem</label>
        {slide.imagem && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/biblioteca/imagens/${slide.imagem.split("/").map(encodeURIComponent).join("/")}`} alt="" className="mt-2 max-h-32 rounded-md border border-borda object-contain" />
        )}
        <select className={campo} value={slide.imagem ?? ""} onChange={(e) => set("imagem", e.target.value || undefined)}>
          <option value="">Nenhuma</option>
          {imagens.map((i) => <option key={i} value={i}>{i}</option>)}
        </select>
        <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setEnviando(true); setErroEnvio(undefined);
          const erro = await aoEnviar(f);
          setErroEnvio(erro); setEnviando(false);
          if (entrada.current) entrada.current.value = "";
        }} />
        <button type="button" disabled={enviando} onClick={() => entrada.current?.click()} className="mt-2 w-full rounded-md border border-dashed border-borda px-2 py-1.5 text-xs text-zinc-300 hover:border-destaque disabled:opacity-50">
          {enviando ? "Enviando…" : "Enviar imagem do computador"}
        </button>
        {erroEnvio && <p className="mt-1 text-xs text-red-400">{erroEnvio}</p>}
        <div className="mt-3 rounded-lg border border-destaque/30 bg-destaque/[0.04] p-2.5">
          <label className={rotulo}>✨ Gerar ilustração</label>
          <textarea data-pt="desenho" rows={2} value={desenho} onChange={(e) => setDesenho(e.target.value)} placeholder="Ex.: um funil com chamados entrando e uma lâmpada saindo" className={campo} />
          <button type="button" data-gerar-imagem disabled={gerando || !desenho.trim()} onClick={async () => { setGerando(true); setErroGerar(undefined); const e = await aoGerar(desenho); setErroGerar(e); setGerando(false); if (!e) setDesenho(""); }} className="mt-2 w-full rounded-md bg-destaque px-2 py-1.5 text-xs font-bold text-black disabled:opacity-40">
            {gerando ? "O Claude está desenhando… (até 1 min)" : "Gerar e usar no slide"}
          </button>
          {erroGerar && <p className="mt-1 text-xs text-red-400">{erroGerar}</p>}
          <p className="mt-1.5 text-[10px] leading-snug text-zinc-600">Desenho vetorial simples, sem texto, números nem logotipos (é feito pelo Claude, não é foto nem arte realista). Fica guardado na biblioteca de imagens.</p>
        </div>
        {slide.tipo !== "lista" && slide.imagem && (
          <div className="mt-3">
            <label className={rotulo}>Como usar a imagem</label>
            <select className={campo} value={slide.layout} onChange={(e) => set("layout", e.target.value as Layout)}>
              {LAYOUTS.map((l) => <option key={l} value={l}>{ROTULO_LAYOUT[l]}</option>)}
            </select>
          </div>
        )}
        {slide.layout === "exemplo" && slide.imagem && slide.tipo !== "lista" && (
          <>
            <div className="mt-3">
              <label className={rotulo}>Etiqueta</label>
              <input className={campo} value={slide.rotulo} onChange={(e) => set("rotulo", e.target.value)} placeholder="Exemplo" />
            </div>
            <p className="mt-2 text-[11px] text-amber-300/90">Prints: confira se não aparecem nomes, e-mails, tokens ou dados de clientes. Se aparecerem, desfoque a imagem antes de enviar.</p>
          </>
        )}
      </div>
    </div>
  );
}
