"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  CANAIS, ROTULO_CANAL, ROTULO_STATUS_POST, STATUS_POST, agoraLocal, avisosDoPost, conflitosDoDia, dataDe, gradeDoMes, horaDe, postsDoDia, semanaDoDia, somarDias,
  type Canal, type Post, type StatusPost,
} from "@videos-studio/core/calendario-meta";
import type { PedidoPlano, PlanoSaneado, PostProposto } from "@videos-studio/core/calendario-ia-meta";
import { adicionarPlanoAction, excluirPostAction, marcarPostadoAction, planejarCalendarioAction, salvarPostAction } from "@/app/actions-calendario";

export interface OpcaoOrigem { tipo: "episodio" | "carrossel"; slug: string; rotulo: string; pronta: boolean }

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** Uma cor por rede, para reconhecer de relance. */
const COR_CANAL: Record<Canal, string> = { instagram: "#e1306c", tiktok: "#25f4ee", youtube: "#ff4d4d", linkedin: "#4a9eff" };
const ESTILO_STATUS: Record<StatusPost, string> = {
  rascunho: "border-dashed border-white/20 bg-white/[0.03] text-zinc-300",
  agendado: "border-transparent bg-white/10 text-zinc-100",
  postado: "border-transparent bg-emerald-500/15 text-emerald-200",
  cancelado: "border-transparent bg-white/[0.03] text-zinc-500 line-through",
};
const chave = (o: { tipo: string; slug: string }) => `${o.tipo}:${o.slug}`;
const rotuloDia = (d: string) => { const [a, m, x] = d.split("-").map(Number); return `${DIAS_LONGOS[new Date(a, m - 1, x).getDay()]}, ${x} de ${MESES[m - 1]}`; };

type Visao = "mes" | "semana" | "lista";
interface Form { id: string | null; titulo: string; origem: string; canais: Canal[]; data: string; hora: string; legenda: string; status: StatusPost; notas: string }
const vazio = (data: string): Form => ({ id: null, titulo: "", origem: "", canais: ["instagram"], data, hora: "18:00", legenda: "", status: "agendado", notas: "" });

function Pontos({ canais }: { canais: Canal[] }) {
  return <span className="inline-flex shrink-0 gap-0.5">{canais.map((c) => <span key={c} title={ROTULO_CANAL[c]} className="size-1.5 rounded-full" style={{ background: COR_CANAL[c] }} />)}</span>;
}

function Cartao({ p, aviso, conflito, fantasma, aoClicar, grande }: { p: Post; aviso?: boolean; conflito?: boolean; fantasma?: boolean; aoClicar: () => void; grande?: boolean }) {
  return (
    <button data-post={p.id} onClick={(e) => { e.stopPropagation(); aoClicar(); }} title={`${horaDe(p.quando)} · ${p.canais.map((c) => ROTULO_CANAL[c]).join(", ")}${fantasma ? " · proposta do Claude" : ""}`}
      className={`flex w-full gap-1.5 rounded-md border px-1.5 text-left transition hover:brightness-125 ${grande ? "flex-wrap items-center py-1.5 text-xs" : "items-center py-0.5 text-[11px]"} ${fantasma ? "border-dashed border-amber-400/70 bg-amber-400/10 text-amber-100" : ESTILO_STATUS[p.status]}`}>
      <Pontos canais={p.canais} />
      <span className="shrink-0 tabular-nums text-zinc-400">{horaDe(p.quando)}</span>
      <span className={`min-w-0 flex-1 ${grande ? "basis-full whitespace-normal break-words" : "truncate"}`}>{p.titulo}</span>
      {p.status === "postado" && <span aria-label="postado" className="text-emerald-400">✓</span>}
      {(conflito || aviso) && <span title={conflito ? "Outro post na mesma rede neste dia" : "Tem aviso"} className="text-amber-400">⚠</span>}
    </button>
  );
}

function Resumo({ rotulo, valor, tom }: { rotulo: string; valor: number; tom: string }) {
  return (
    <div className="rounded-xl border border-borda bg-painel px-4 py-2.5">
      <p className={`text-xl font-bold tabular-nums ${tom}`}>{valor}</p>
      <p className="text-[11px] text-zinc-500">{rotulo}</p>
    </div>
  );
}

export function Calendario({ posts, origens }: { posts: Post[]; origens: OpcaoOrigem[] }) {
  const [hoje, setHoje] = useState("2000-01-01T00:00");
  useEffect(() => setHoje(agoraLocal()), []);
  const [ano, setAno] = useState(() => new Date().getFullYear());
  const [mes, setMes] = useState(() => new Date().getMonth() + 1);
  const [visao, setVisao] = useState<Visao>("mes");
  const [ref, setRef] = useState(() => agoraLocal().slice(0, 10)); // dia da semana mostrada
  const [filtro, setFiltro] = useState<Canal[]>([...CANAIS]);
  const [form, setForm] = useState<Form | null>(null);
  const [erro, setErro] = useState("");
  const [pend, iniciar] = useTransition();

  // planejar com o Claude
  const [planejando, setPlanejando] = useState(false);
  const [pedido, setPedido] = useState<PedidoPlano>({ dias: 14, porSemana: 3, canais: ["instagram"], orientacao: "" });
  const [plano, setPlano] = useState<PlanoSaneado | null>(null);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [erroPlano, setErroPlano] = useState("");
  const [gerando, gerar] = useTransition();

  const conflitos = useMemo(() => conflitosDoDia(posts), [posts]);
  const porOrigem = useMemo(() => new Map(origens.map((o) => [chave(o), o])), [origens]);
  const infoOrigem = (p: Post) => {
    const o = p.origem && porOrigem.get(chave(p.origem));
    return p.origem ? { pronta: Boolean(o?.pronta), rotulo: p.origem.tipo === "episodio" ? "O episódio" : "O carrossel" } : undefined;
  };
  const visiveis = useMemo(() => posts.filter((p) => p.canais.some((c) => filtro.includes(c))), [posts, filtro]);
  // propostas do Claude aparecem no calendário como cartões tracejados até você decidir
  const fantasmas: Post[] = useMemo(() => (plano?.posts ?? []).map((p, i) => ({ id: `g${i}`, titulo: p.titulo, canais: p.canais, quando: p.quando, legenda: p.legenda, status: "rascunho" as const, notas: p.motivo, criadoEm: "", atualizadoEm: "", origem: p.origem ?? undefined })).filter((_, i) => marcados.includes(i)), [plano, marcados]);
  const todos = useMemo(() => [...visiveis, ...fantasmas.filter((p) => p.canais.some((c) => filtro.includes(c)))], [visiveis, fantasmas, filtro]);

  const grade = useMemo(() => gradeDoMes(ano, mes), [ano, mes]);
  const semana = useMemo(() => semanaDoDia(ref), [ref]);
  const mesStr = `${ano}-${String(mes).padStart(2, "0")}`;
  const doMes = useMemo(() => visiveis.filter((p) => p.quando.startsWith(mesStr)), [visiveis, mesStr]);

  const mover = (d: number) => {
    if (visao === "semana") {
      const novo = somarDias(ref, 7 * d);
      setRef(novo); setAno(Number(novo.slice(0, 4))); setMes(Number(novo.slice(5, 7)));
      return;
    }
    const n = new Date(ano, mes - 1 + d, 1);
    setAno(n.getFullYear());
    setMes(n.getMonth() + 1);
  };
  const irHoje = () => { const h = agoraLocal().slice(0, 10); setRef(h); setAno(Number(h.slice(0, 4))); setMes(Number(h.slice(5, 7))); };
  const titulo = visao === "semana" ? `${semana[0].slice(8)} ${MESES[Number(semana[0].slice(5, 7)) - 1].slice(0, 3)} – ${semana[6].slice(8)} ${MESES[Number(semana[6].slice(5, 7)) - 1].slice(0, 3)} ${semana[6].slice(0, 4)}` : `${MESES[mes - 1]} de ${ano}`;

  const novo = (dia: string) => { setErro(""); setPlanejando(false); setForm(vazio(dia)); };
  const editar = (p: Post) => {
    if (p.id.startsWith("g")) { setMarcados((m) => m.filter((x) => `g${x}` !== p.id)); return; }
    setErro(""); setPlanejando(false);
    setForm({ id: p.id, titulo: p.titulo, origem: p.origem ? chave(p.origem) : "", canais: p.canais, data: dataDe(p.quando), hora: horaDe(p.quando), legenda: p.legenda, status: p.status, notas: p.notas });
  };
  const rodar = (fn: () => Promise<{ erro?: string }>, aoOk?: () => void) => iniciar(async () => { const r = await fn(); setErro(r.erro ?? ""); if (!r.erro) aoOk?.(); });

  function salvar() {
    if (!form) return;
    const [tipo, ...resto] = form.origem.split(":");
    rodar(
      () => salvarPostAction(form.id, { titulo: form.titulo, origem: form.origem ? { tipo: tipo as "episodio" | "carrossel", slug: resto.join(":") } : undefined, canais: form.canais, quando: `${form.data}T${form.hora}`, legenda: form.legenda, status: form.status, notas: form.notas }),
      () => setForm(null),
    );
  }
  const escolherOrigem = (v: string) => {
    const o = porOrigem.get(v);
    setForm((f) => f && { ...f, origem: v, titulo: f.titulo || o?.rotulo || "" });
  };

  const pedirPlano = () => gerar(async () => {
    setErroPlano(""); setPlano(null);
    const r = await planejarCalendarioAction(pedido);
    if ("erro" in r) { setErroPlano(r.erro); return; }
    setPlano(r); setMarcados(r.posts.map((_, i) => i));
    if (r.posts.length) { const d = r.posts[0].quando; setAno(Number(d.slice(0, 4))); setMes(Number(d.slice(5, 7))); setRef(d.slice(0, 10)); }
  });
  const aceitarPlano = () => gerar(async () => {
    if (!plano) return;
    const r = await adicionarPlanoAction(plano.posts.filter((_, i) => marcados.includes(i)) as PostProposto[]);
    if (r.erro) setErroPlano(r.erro); else { setPlano(null); setPlanejando(false); }
  });

  const dataHoje = hoje.slice(0, 10);
  const proximos = posts.filter((p) => p.status === "agendado" && p.quando >= hoje).slice(0, 5);
  const avisosForm = form && form.data && form.hora
    ? avisosDoPost({ id: "x", titulo: form.titulo || "x", canais: form.canais.length ? form.canais : ["instagram"], quando: `${form.data}T${form.hora}`, legenda: form.legenda, status: form.status, notas: "", criadoEm: "", atualizadoEm: "", origem: form.origem ? { tipo: form.origem.startsWith("carrossel") ? "carrossel" : "episodio", slug: form.origem.split(":").slice(1).join(":") } : undefined }, hoje, form.origem ? { pronta: porOrigem.get(form.origem)?.pronta ?? false, rotulo: form.origem.startsWith("carrossel") ? "O carrossel" : "O episódio" } : undefined)
    : [];
  const nAvisos = posts.filter((p) => p.status === "agendado" && avisosDoPost(p, hoje, infoOrigem(p)).length > 0).length;
  const cartao = (p: Post, grande = false) => <Cartao key={p.id} p={p} grande={grande} fantasma={p.id.startsWith("g")} conflito={conflitos.has(p.id)} aviso={p.status === "agendado" && avisosDoPost(p, hoje, infoOrigem(p)).length > 0} aoClicar={() => editar(p)} />;

  const botaoVisao = (v: Visao, r: string) => (
    <button key={v} data-visao={v} onClick={() => { setVisao(v); if (v === "semana") { const d = `${mesStr}-${dataHoje.startsWith(mesStr) ? dataHoje.slice(8) : "01"}`; setRef(d); } }} className={`px-3 py-1 text-xs font-medium ${visao === v ? "bg-destaque text-black" : "text-zinc-300 hover:bg-white/5"}`}>{r}</button>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Resumo rotulo="agendados daqui para frente" valor={posts.filter((p) => p.status === "agendado" && p.quando >= hoje).length} tom="text-destaque" />
        <Resumo rotulo="rascunhos" valor={posts.filter((p) => p.status === "rascunho").length} tom="text-zinc-200" />
        <Resumo rotulo={`postados em ${MESES[mes - 1]}`} valor={doMes.filter((p) => p.status === "postado").length} tom="text-emerald-300" />
        <Resumo rotulo="agendados com aviso" valor={nAvisos} tom={nAvisos ? "text-amber-300" : "text-zinc-500"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button id="cal-ant" onClick={() => mover(-1)} className="rounded-lg border border-borda px-3 py-1 text-sm hover:bg-white/5">←</button>
            <h2 id="cal-mes" className="min-w-44 text-center text-lg font-semibold first-letter:uppercase">{titulo}</h2>
            <button id="cal-prox" onClick={() => mover(1)} className="rounded-lg border border-borda px-3 py-1 text-sm hover:bg-white/5">→</button>
            <button onClick={irHoje} className="rounded-lg border border-borda px-3 py-1 text-xs text-zinc-300 hover:bg-white/5">Hoje</button>
            <div className="ml-2 flex overflow-hidden rounded-lg border border-borda">{botaoVisao("mes", "Mês")}{botaoVisao("semana", "Semana")}{botaoVisao("lista", "Lista")}</div>
            <a href="/api/calendario" className="ml-auto text-xs text-zinc-400 underline hover:text-zinc-200" title="Importe no Google Agenda, Apple Calendário ou Outlook para receber o alerta no celular">Baixar .ics</a>
            <button id="cal-planejar" onClick={() => { setForm(null); setPlanejando(true); }} className="rounded-lg border border-amber-400/50 px-3 py-1.5 text-sm font-semibold text-amber-300 hover:bg-amber-400/10">✨ Planejar com o Claude</button>
            <button id="cal-novo" onClick={() => novo(dataHoje)} className="rounded-lg bg-destaque px-3 py-1.5 text-sm font-bold text-black">+ Novo post</button>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500">Redes:</span>
            {CANAIS.map((c) => {
              const on = filtro.includes(c);
              return (
                <button key={c} data-filtro={c} aria-pressed={on} onClick={() => setFiltro(on ? filtro.filter((x) => x !== c) : [...filtro, c])} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition ${on ? "border-white/20 bg-white/5 text-zinc-100" : "border-borda text-zinc-600"}`}>
                  <span className="size-2 rounded-full" style={{ background: on ? COR_CANAL[c] : "#52525b" }} />{ROTULO_CANAL[c]}
                </button>
              );
            })}
            <span className="ml-auto flex items-center gap-3 text-[11px] text-zinc-500">
              <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border border-dashed border-white/30" />rascunho</span>
              <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded bg-white/15" />agendado</span>
              <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded bg-emerald-500/25" />postado</span>
              <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border border-dashed border-amber-400/70 bg-amber-400/10" />proposta</span>
            </span>
          </div>

          {visao === "mes" && (
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-borda bg-borda text-xs">
              {DIAS.map((d) => <div key={d} className="bg-painel px-2 py-1.5 text-center uppercase tracking-wider text-zinc-500">{d}</div>)}
              {grade.flat().map((dia, i) => {
                if (!dia) return <div key={i} className="min-h-28 bg-fundo/60" />;
                const doDia = postsDoDia(todos, dia);
                const fimDeSemana = i % 7 === 0 || i % 7 === 6;
                return (
                  <div key={dia} data-dia={dia} onClick={() => novo(dia)} className={`group min-h-28 cursor-pointer p-1.5 transition hover:bg-white/5 ${fimDeSemana ? "bg-[#12141b]" : "bg-painel"} ${dia < dataHoje ? "opacity-70" : ""}`}>
                    <div className="flex items-center justify-between">
                      <span className={dia === dataHoje ? "grid size-5 place-items-center rounded-full bg-destaque text-[11px] font-bold text-black" : "text-zinc-500"}>{Number(dia.slice(8))}</span>
                      <span className="text-sm leading-none text-zinc-700 opacity-0 group-hover:opacity-100">+</span>
                    </div>
                    <div className="mt-1 space-y-1">
                      {doDia.slice(0, 3).map((p) => cartao(p))}
                      {doDia.length > 3 && <p className="px-1 text-[10px] text-zinc-500">+{doDia.length - 3} outros</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {visao === "semana" && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
              {semana.map((dia, i) => {
                const doDia = postsDoDia(todos, dia);
                return (
                  <div key={dia} data-dia={dia} onClick={() => novo(dia)} className={`min-h-64 cursor-pointer rounded-xl border p-2 transition hover:bg-white/5 ${dia === dataHoje ? "border-destaque/60 bg-destaque/5" : "border-borda bg-painel"}`}>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500">{DIAS[i]} <span className={dia === dataHoje ? "font-bold text-destaque" : "text-zinc-300"}>{Number(dia.slice(8))}</span></p>
                    <div className="mt-2 space-y-1.5">
                      {doDia.map((p) => cartao(p, true))}
                      {doDia.length === 0 && <p className="pt-6 text-center text-[11px] text-zinc-700">livre</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {visao === "lista" && (
            <div className="space-y-4">
              {(() => {
                const dias = [...new Set(todos.filter((p) => p.quando.startsWith(mesStr)).map((p) => dataDe(p.quando)))].sort();
                if (!dias.length) return <p className="rounded-xl border border-dashed border-borda p-8 text-center text-sm text-zinc-500">Nenhum post neste mês. Clique em “+ Novo post” ou deixe o Claude sugerir um plano.</p>;
                return dias.map((dia) => (
                  <div key={dia}>
                    <p className="mb-1.5 text-xs font-medium capitalize text-zinc-400">{rotuloDia(dia)}{dia === dataHoje && <span className="ml-2 rounded-full bg-destaque px-2 py-0.5 text-[10px] font-bold text-black">hoje</span>}</p>
                    <div className="space-y-1.5">{postsDoDia(todos, dia).map((p) => cartao(p, true))}</div>
                  </div>
                ));
              })()}
            </div>
          )}
          <p className="mt-2 text-xs text-zinc-600">"Agendado" é um lembrete seu. O Videos Studio não publica nada sozinho; ligar o Instagram para postar direto é uma etapa futura.</p>
        </section>

        <aside className="space-y-4">
          {form ? (
            <div id="cal-form" className="space-y-3 rounded-xl border border-borda bg-painel p-4 text-sm">
              <h3 className="font-semibold">{form.id ? "Editar post" : "Novo post"}</h3>
              <label className="block space-y-1 text-xs text-zinc-400">Vídeo ou carrossel
                <select id="cal-origem" value={form.origem} onChange={(e) => escolherOrigem(e.target.value)} className="w-full rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm">
                  <option value="">(nenhum ainda)</option>
                  {origens.map((o) => <option key={chave(o)} value={chave(o)}>{o.tipo === "episodio" ? "Vídeo" : "Carrossel"}: {o.rotulo}{o.pronta ? "" : " (não pronto)"}</option>)}
                </select>
              </label>
              <label className="block space-y-1 text-xs text-zinc-400">Título
                <input id="cal-titulo" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm" />
              </label>
              <div className="flex flex-wrap gap-2">
                {CANAIS.map((c) => {
                  const on = form.canais.includes(c);
                  return (
                    <label key={c} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${on ? "border-white/25 bg-white/10 text-zinc-100" : "border-borda text-zinc-500"}`}>
                      <input type="checkbox" data-canal={c} checked={on} onChange={(e) => setForm({ ...form, canais: e.target.checked ? [...form.canais, c] : form.canais.filter((x) => x !== c) })} className="sr-only" />
                      <span className="size-2 rounded-full" style={{ background: COR_CANAL[c] }} />{ROTULO_CANAL[c]}
                    </label>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input id="cal-data" type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm" />
                <input id="cal-hora" type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} className="rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm" />
                <select id="cal-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusPost })} className="rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm">
                  {STATUS_POST.map((s) => <option key={s} value={s}>{ROTULO_STATUS_POST[s]}</option>)}
                </select>
              </div>
              <label className="block space-y-1 text-xs text-zinc-400">Legenda do post <span className="text-zinc-600">({form.legenda.length} caracteres)</span>
                <textarea id="cal-legenda" rows={5} value={form.legenda} onChange={(e) => setForm({ ...form, legenda: e.target.value })} className="w-full rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm" />
              </label>
              <label className="block space-y-1 text-xs text-zinc-400">Notas
                <input value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} className="w-full rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm" />
              </label>
              {avisosForm.length > 0 && <ul id="cal-avisos" className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-300">{avisosForm.map((a) => <li key={a}>⚠ {a}</li>)}</ul>}
              {erro && <p id="cal-erro" className="text-xs text-red-400">{erro}</p>}
              <div className="flex flex-wrap gap-2">
                <button id="cal-salvar" disabled={pend} onClick={salvar} className="rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black">Salvar</button>
                <button onClick={() => setForm(null)} className="rounded-lg border border-borda px-3 py-1.5 text-sm text-zinc-300">Fechar</button>
                {form.id && form.status !== "postado" && <button onClick={() => rodar(() => marcarPostadoAction(form.id!), () => setForm(null))} className="rounded-lg border border-emerald-500/40 px-3 py-1.5 text-sm text-emerald-300">Marcar como postado</button>}
                {form.id && <button onClick={() => rodar(() => excluirPostAction(form.id!), () => setForm(null))} className="ml-auto text-xs text-zinc-500 hover:text-red-400">excluir</button>}
              </div>
            </div>
          ) : planejando ? (
            <div id="cal-plano" className="space-y-3 rounded-xl border border-amber-400/40 bg-painel p-4 text-sm">
              <div className="flex items-center">
                <h3 className="font-semibold">✨ Planejar com o Claude</h3>
                <button onClick={() => { setPlanejando(false); setPlano(null); }} className="ml-auto text-xs text-zinc-500 hover:text-zinc-200">fechar</button>
              </div>
              {!plano && (
                <>
                  <p className="text-xs text-zinc-500">O Claude olha seus vídeos, carrosséis e o que já está marcado e propõe datas, redes e legendas. Nada é gravado até você aceitar, e tudo entra como rascunho. Cerca de US$ 0,03.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-xs text-zinc-400">Período
                      <select id="plano-dias" value={pedido.dias} onChange={(e) => setPedido({ ...pedido, dias: Number(e.target.value) })} className="w-full rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm">
                        {[7, 14, 30, 60].map((d) => <option key={d} value={d}>Próximos {d} dias</option>)}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs text-zinc-400">Posts por semana
                      <select id="plano-semana" value={pedido.porSemana} onChange={(e) => setPedido({ ...pedido, porSemana: Number(e.target.value) })} className="w-full rounded-lg border border-borda bg-fundo px-2 py-1.5 text-sm">
                        {[1, 2, 3, 4, 5, 7].map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CANAIS.map((c) => {
                      const on = pedido.canais.includes(c);
                      return (
                        <label key={c} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${on ? "border-white/25 bg-white/10 text-zinc-100" : "border-borda text-zinc-500"}`}>
                          <input type="checkbox" checked={on} onChange={() => setPedido({ ...pedido, canais: on ? pedido.canais.filter((x) => x !== c) : [...pedido.canais, c] })} className="sr-only" />
                          <span className="size-2 rounded-full" style={{ background: COR_CANAL[c] }} />{ROTULO_CANAL[c]}
                        </label>
                      );
                    })}
                  </div>
                  <label className="block space-y-1 text-xs text-zinc-400">Quer algum foco? <span className="text-zinc-600">(opcional)</span>
                    <textarea id="plano-orientacao" rows={2} maxLength={500} value={pedido.orientacao} onChange={(e) => setPedido({ ...pedido, orientacao: e.target.value })} placeholder="Ex.: começar pelos vídeos de carreira" className="w-full rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm" />
                  </label>
                  {erroPlano && <p id="plano-erro" className="text-xs text-red-400">{erroPlano}</p>}
                  <button id="plano-gerar" disabled={gerando || pedido.canais.length === 0} onClick={pedirPlano} className="rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">{gerando ? "O Claude está planejando…" : "Gerar plano"}</button>
                </>
              )}
              {plano && (
                <>
                  <p className="text-xs text-zinc-400">{plano.resumo}</p>
                  {plano.posts.length === 0 && <p className="text-xs text-amber-300">O plano não trouxe nenhum post válido. Ajuste o período ou o foco e tente de novo.</p>}
                  <ul className="max-h-[26rem] space-y-2 overflow-auto pr-1">
                    {plano.posts.map((p, i) => (
                      <li key={i} className={`rounded-lg border p-2.5 text-xs ${marcados.includes(i) ? "border-amber-400/40 bg-amber-400/5" : "border-borda opacity-60"}`}>
                        <label className="flex cursor-pointer items-start gap-2">
                          <input type="checkbox" data-proposta={i} checked={marcados.includes(i)} onChange={() => setMarcados(marcados.includes(i) ? marcados.filter((x) => x !== i) : [...marcados, i])} className="mt-0.5 accent-destaque" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 text-[11px] text-zinc-500"><Pontos canais={p.canais} />{new Date(p.quando).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}{p.origem ? ` · ${p.origem.tipo === "episodio" ? "vídeo" : "carrossel"} ${p.origem.slug}` : " · ideia sem conteúdo ainda"}</span>
                            <span className="mt-0.5 block text-sm font-medium text-zinc-100">{p.titulo}</span>
                            <span className="mt-0.5 block text-zinc-400">{p.motivo}</span>
                            {p.legenda && <span className="mt-1 block whitespace-pre-wrap rounded bg-black/30 p-1.5 text-zinc-300">{p.legenda}</span>}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {plano.descartados.length > 0 && <details className="text-[11px] text-zinc-500"><summary className="cursor-pointer">{plano.descartados.length} sugestão(ões) descartada(s) por não passar na conferência</summary><ul className="mt-1 list-disc pl-4">{plano.descartados.map((d) => <li key={d}>{d}</li>)}</ul></details>}
                  {erroPlano && <p className="text-xs text-red-400">{erroPlano}</p>}
                  <div className="flex gap-2">
                    <button id="plano-aceitar" disabled={gerando || marcados.length === 0} onClick={aceitarPlano} className="rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">Adicionar {marcados.length} como rascunho</button>
                    <button onClick={() => { setPlano(null); setErroPlano(""); }} className="rounded-lg border border-borda px-3 py-1.5 text-sm text-zinc-300">Refazer</button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-borda bg-painel p-4">
              <h3 className="text-sm font-semibold">Próximos posts</h3>
              {proximos.length === 0 && <p className="mt-2 text-xs text-zinc-500">Nada agendado. Clique num dia do calendário ou peça um plano ao Claude.</p>}
              <ul className="mt-2 space-y-2">
                {proximos.map((p) => (
                  <li key={p.id}>
                    <button onClick={() => { setMes(Number(p.quando.slice(5, 7))); setAno(Number(p.quando.slice(0, 4))); editar(p); }} className="w-full rounded-lg bg-white/5 px-3 py-2 text-left hover:bg-white/10">
                      <span className="flex items-center gap-1.5 text-[11px] text-zinc-500"><Pontos canais={p.canais} />{new Date(p.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {p.canais.map((c) => ROTULO_CANAL[c]).join(", ")}</span>
                      <span className="block text-sm">{p.titulo}</span>
                      {avisosDoPost(p, hoje, infoOrigem(p)).length > 0 && <span className="block text-[11px] text-amber-400">⚠ {avisosDoPost(p, hoje, infoOrigem(p))[0]}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
