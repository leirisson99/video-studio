"use client";
import { useRef, useState, useTransition } from "react";
import { ETAPAS_SKILL, ROTULO_ETAPA, type EtapaSkill, type Skill } from "@videos-studio/core/skills-meta";
import type { ResultadoBusca, RecomendadaComEstado } from "@videos-studio/core";
import { buscarSkillsGithubAction, instalarSkillsGithubAction, adicionarSkillAction, alternarSkillAction, etapasSkillAction, excluirSkillAction, lerSkillAction, instalarRecomendadaAction, explicarSkillAction } from "@/app/actions-skills";

type Filtro = "todas" | "ligadas" | "desligadas";

export function Skills({ skills, recomendadas }: { skills: Skill[]; recomendadas: RecomendadaComEstado[] }) {
  const [filtro, setFiltro] = useState("");
  const [estado, setEstado] = useState<Filtro>("todas");
  const [adicionar, setAdicionar] = useState(skills.length === 0);
  const f = filtro.trim().toLowerCase();
  const ligadas = skills.filter((s) => s.ativa).length;
  const lista = skills.filter((s) => (estado === "todas" || (estado === "ligadas") === s.ativa) && (!f || `${s.nome} ${s.descricao} ${s.explicacao}`.toLowerCase().includes(f)));
  const chip = (v: Filtro, r: string, n: number) => (
    <button key={v} aria-pressed={estado === v} onClick={() => setEstado(v)} className={`rounded-full border px-3 py-1 text-xs transition ${estado === v ? "border-destaque bg-destaque/15 text-destaque" : "border-borda text-zinc-400 hover:bg-white/5"}`}>{r} <span className="opacity-60">{n}</span></button>
  );
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-borda bg-painel p-4 text-sm text-zinc-400">
        <p><strong className="text-zinc-200">O que é uma skill?</strong> Um texto com orientações de estilo (ex.: “ganchos curtos e diretos”). Quando está <strong className="text-zinc-200">ligada</strong>, o Claude lê esse texto antes de planejar os cortes, escolher a capa ou rascunhar um carrossel. Ela não executa nada e não muda as regras do projeto. Sem skills, tudo funciona do jeito padrão.</p>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold">Minha biblioteca <span className="text-sm font-normal text-zinc-500">· {skills.length} instalada(s), {ligadas} ligada(s)</span></h2>
          <button id="skills-adicionar" onClick={() => setAdicionar((a) => !a)} className="ml-auto rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black hover:brightness-110">{adicionar ? "× Fechar" : "+ Adicionar skill"}</button>
        </div>
        {skills.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {chip("todas", "Todas", skills.length)}
            {chip("ligadas", "Ligadas", ligadas)}
            {chip("desligadas", "Desligadas", skills.length - ligadas)}
            {skills.length > 3 && <input id="skills-filtro" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar skill…" className="ml-auto w-56 rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque" />}
          </div>
        )}
        <div className="grid gap-3 lg:grid-cols-2">
          {lista.map((s) => (
            <Cartao key={s.id} skill={s} />
          ))}
        </div>
        {skills.length > 0 && lista.length === 0 && <p className="text-sm text-zinc-500">Nenhuma skill neste filtro.</p>}
        {skills.length === 0 && (
          <div className="rounded-2xl border border-dashed border-borda px-6 py-10 text-center text-sm text-zinc-500">
            Nenhuma skill instalada ainda. Use “+ Adicionar skill” para escolher uma recomendada, instalar do GitHub ou colar a sua.
          </div>
        )}
      </section>

      {adicionar && (
        <section className="space-y-4 rounded-2xl border border-destaque/30 bg-black/10 p-4">
          <h2 className="text-base font-semibold">Adicionar skills</h2>
          <Recomendadas itens={recomendadas} />
          <DoGithub />
          <Nova />
          <p className="text-xs text-zinc-600">Só o texto da skill é enviado ao Claude. Nada que esteja dentro dela é executado. Skills que dependem de programas ou scripts não funcionam por aqui.</p>
        </section>
      )}
    </div>
  );
}

function DoGithub() {
  const [link, setLink] = useState("");
  const [busca, setBusca] = useState<ResultadoBusca | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ tipo: "erro" | "aviso" | "ok"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  function buscar(l = link) {
    iniciar(async () => {
      setMsg(null);
      setBusca(null);
      const r = await buscarSkillsGithubAction(l);
      if ("erro" in r) return setMsg({ tipo: "erro", texto: r.erro });
      setBusca(r.resultado);
      setMarcadas(new Set(r.resultado.skills.length === 1 ? [r.resultado.skills[0].rawUrl] : []));
    });
  }
  function instalar() {
    if (!busca) return;
    const escolhidas = busca.skills.filter((s) => marcadas.has(s.rawUrl)).map((s) => ({ rawUrl: s.rawUrl, arquivosExtras: s.arquivosExtras }));
    iniciar(async () => {
      const r = await instalarSkillsGithubAction(escolhidas);
      if ("erro" in r) return setMsg({ tipo: "erro", texto: r.erro });
      setBusca(null);
      setLink("");
      setMsg({ tipo: r.falhas.length ? "aviso" : "ok", texto: `${r.instaladas} skill(s) instalada(s), desligadas. Leia o conteúdo e ligue abaixo.${r.falhas.length ? ` Falhou: ${r.falhas.join("; ")}` : ""}` });
    });
  }
  const alternar = (u: string) => setMarcadas((m) => { const n = new Set(m); if (n.has(u)) n.delete(u); else n.add(u); return n; });

  return (
    <div className="rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">Instalar do GitHub</h2>
      <p className="mt-1 text-xs text-zinc-500">Cole o link de um repositório, de uma pasta ou de um SKILL.md. Aparece a lista do que há lá e você escolhe o que instalar.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id="skills-github-link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && link.trim() && !pendente && buscar()}
          placeholder="https://github.com/dono/repositorio"
          className="min-w-0 flex-1 rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque"
        />
        <button type="button" disabled={pendente || !link.trim()} onClick={() => buscar()} className="rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">
          {pendente && !busca ? "Buscando…" : "Buscar"}
        </button>
      </div>
      <button type="button" disabled={pendente} onClick={() => { const l = "https://github.com/anthropics/skills"; setLink(l); buscar(l); }} className="mt-2 text-xs text-zinc-500 underline hover:text-zinc-300">
        Ver skills de exemplo (anthropics/skills)
      </button>
      {msg && <p className={`mt-2 text-sm ${msg.tipo === "erro" ? "text-red-400" : msg.tipo === "aviso" ? "text-amber-300" : "text-emerald-300"}`}>{msg.texto}</p>}

      {busca && (
        <div className="mt-3">
          <p className="text-xs text-zinc-400">{busca.skills.length} skill(s) em {busca.repositorio}{busca.incompleto ? " (lista parcial: o repositório é grande)" : ""}</p>
          <ul className="mt-2 max-h-80 space-y-1 overflow-auto">
            {busca.skills.map((s) => (
              <li key={s.rawUrl}>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-white/5 px-3 py-2 hover:bg-white/10">
                  <input type="checkbox" checked={marcadas.has(s.rawUrl)} onChange={() => alternar(s.rawUrl)} className="mt-1 accent-[#ffd02e]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{s.nome} <span className="font-mono text-[11px] font-normal text-zinc-500">{s.pasta || "raiz"}</span></span>
                    {s.descricao && <span className="block text-xs text-zinc-400">{s.descricao}</span>}
                    {s.arquivosExtras > 0 && <span className="block text-xs text-amber-300">⚠ tem {s.arquivosExtras} outro(s) arquivo(s) (scripts/referências) que não serão baixados</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" onClick={() => setMarcadas(new Set(busca.skills.map((s) => s.rawUrl)))} className="text-xs text-zinc-400 underline">marcar todas</button>
            <button type="button" disabled={pendente || marcadas.size === 0} onClick={instalar} className="ml-auto rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">
              {pendente ? "Instalando…" : `Instalar ${marcadas.size || ""}`.trim()}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Nova() {
  const [texto, setTexto] = useState("");
  const [nome, setNome] = useState("");
  const [msg, setMsg] = useState<{ tipo: "erro" | "aviso"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const arquivo = useRef<HTMLInputElement>(null);

  async function lerArquivo(f?: File) {
    if (!f) return;
    if (f.size > 200_000) return setMsg({ tipo: "erro", texto: "Esse arquivo é grande demais para uma skill." });
    setTexto(await f.text());
    if (!nome) setNome(f.name.replace(/\.(md|txt)$/i, "").replace(/^SKILL$/i, ""));
    setMsg(null);
  }
  function guardar() {
    iniciar(async () => {
      const r = await adicionarSkillAction(texto, nome);
      if (r.erro) return setMsg({ tipo: "erro", texto: r.erro });
      setTexto("");
      setNome("");
      setMsg({ tipo: "aviso", texto: r.aviso ? `Guardada, desligada. ${r.aviso}` : "Guardada, desligada. Leia o conteúdo e ligue quando quiser usar." });
    });
  }
  return (
    <div className="rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">Adicionar skill</h2>
      <textarea
        id="skill-texto"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={"Cole aqui o conteúdo do SKILL.md…\n\n---\nname: Gancho forte\ndescription: ganchos curtos\n---\nComece pela promessa em até 8 palavras."}
        rows={7}
        className="mt-2 w-full rounded-lg border border-borda bg-fundo p-3 font-mono text-xs outline-none focus:border-destaque"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input id="skill-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (opcional)" className="w-56 rounded-lg border border-borda bg-fundo px-3 py-1.5 text-sm outline-none focus:border-destaque" />
        <input ref={arquivo} type="file" accept=".md,.txt,text/markdown,text/plain" hidden onChange={(e) => lerArquivo(e.target.files?.[0])} />
        <button type="button" onClick={() => arquivo.current?.click()} className="rounded-lg border border-borda px-3 py-1.5 text-sm text-zinc-300 hover:border-destaque">Enviar arquivo .md</button>
        <button type="button" disabled={pendente || !texto.trim()} onClick={guardar} className="ml-auto rounded-lg bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">
          {pendente ? "Guardando…" : "Guardar"}
        </button>
      </div>
      {msg && <p className={`mt-2 text-sm ${msg.tipo === "erro" ? "text-red-400" : "text-amber-300"}`}>{msg.texto}</p>}
    </div>
  );
}

function Interruptor({ ligado, aoMudar, desabilitado, rotulo }: { ligado: boolean; aoMudar: () => void; desabilitado?: boolean; rotulo: string }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} disabled={desabilitado} onClick={aoMudar} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${ligado ? "bg-destaque" : "bg-white/15"}`}>
      <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${ligado ? "translate-x-5" : ""}`} />
    </button>
  );
}

function Cartao({ skill }: { skill: Skill }) {
  const [aberto, setAberto] = useState(false);
  const [lida, setLida] = useState(false);
  const [conteudo, setConteudo] = useState("");
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const [explicando, setExplicando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [etapas, setEtapas] = useState<EtapaSkill[]>(skill.etapas);
  const [explicacao, setExplicacao] = useState(skill.explicacao);

  async function ver() {
    const r = await lerSkillAction(skill.id);
    if ("erro" in r) return setErro(r.erro);
    setConteudo(r.texto);
    setLida(true);
    setAberto(true);
  }
  function alternar(ativa: boolean) {
    iniciar(async () => {
      const r = await alternarSkillAction(skill.id, ativa);
      setErro(r.erro ?? "");
    });
  }
  // primeira vez que liga: mostra o que o Claude vai ler antes
  function aoInterruptor() {
    if (skill.ativa) return alternar(false);
    if (!lida) return void ver();
    alternar(true);
  }
  function marcarEtapa(e: EtapaSkill) {
    const antes = etapas;
    const novas = antes.includes(e) ? antes.filter((x) => x !== e) : [...antes, e];
    setEtapas(novas);
    iniciar(async () => {
      const r = await etapasSkillAction(skill.id, novas);
      if (r.erro) setEtapas(antes);
      setErro(r.erro ?? "");
    });
  }
  async function explicar() {
    setExplicando(true);
    setErro("");
    const r = await explicarSkillAction(skill.id);
    setExplicando(false);
    if ("erro" in r) setErro(r.erro);
    else setExplicacao(r.explicacao);
  }
  function remover() {
    iniciar(async () => {
      const r = await excluirSkillAction(skill.id);
      if (r.erro) setErro(r.erro);
    });
  }
  const origem = skill.origem ? skill.origem.replace("https://raw.githubusercontent.com/", "github.com/") : "colada por você";
  return (
    <article className={`flex flex-col rounded-2xl border bg-painel p-4 transition ${skill.ativa ? "border-destaque/50" : "border-borda"}`} data-skill={skill.id}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{skill.nome}</h3>
          <p className="mt-0.5 truncate text-[11px] text-zinc-600" title={origem}>{origem}</p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${skill.ativa ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-zinc-500"}`}>{skill.ativa ? "● ligada" : "desligada"}</span>
        <Interruptor ligado={skill.ativa} desabilitado={pendente} rotulo={`Ligar ${skill.nome}`} aoMudar={aoInterruptor} />
      </div>

      <div className="mt-3 rounded-xl bg-white/[0.03] p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">O que ela faz</p>
        {explicacao ? (
          <p className="mt-1 text-sm leading-snug text-zinc-300">{explicacao}</p>
        ) : (
          <>
            {skill.descricao ? <p className="mt-1 text-sm leading-snug text-zinc-400">{skill.descricao}</p> : <p className="mt-1 text-sm text-zinc-500">Sem descrição no arquivo.</p>}
            <button type="button" disabled={explicando} onClick={explicar} className="mt-2 text-xs text-destaque hover:underline disabled:opacity-50">{explicando ? "Lendo a skill…" : "✨ Explicar em português simples"}</button>
          </>
        )}
      </div>

      <div className="mt-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Usar em</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {ETAPAS_SKILL.map((e) => {
            const on = etapas.includes(e);
            return (
              <button key={e} type="button" aria-pressed={on} onClick={() => marcarEtapa(e)} className={`rounded-full border px-3 py-1 text-xs transition ${on ? "border-destaque bg-destaque/15 text-destaque" : "border-borda text-zinc-400 hover:bg-white/5"}`}>
                {on && "✓ "}{ROTULO_ETAPA[e]}
              </button>
            );
          })}
        </div>
      </div>

      {skill.avisos.map((a) => (
        <p key={a} className="mt-2 text-xs text-amber-300/90">⚠ {a}</p>
      ))}
      {erro && <p className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}

      {aberto && (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">O que o Claude vai ler</p>
          <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-borda bg-fundo p-3 text-xs text-zinc-300">{conteudo}</pre>
          {!skill.ativa && <button type="button" disabled={pendente} onClick={() => alternar(true)} className="mt-2 rounded-lg bg-destaque px-3 py-1.5 text-sm font-bold text-black">Li o conteúdo, ligar</button>}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-3 pt-3">
        <button type="button" onClick={() => (aberto ? setAberto(false) : ver())} className="text-xs text-zinc-400 hover:text-zinc-200">{aberto ? "Esconder conteúdo" : "Ver conteúdo"}</button>
        {explicacao && <button type="button" disabled={explicando} onClick={explicar} className="text-xs text-zinc-500 hover:text-zinc-300">{explicando ? "Lendo…" : "↻ explicar de novo"}</button>}
        <span className="ml-auto" />
        {confirmar ? (
          <span className="flex items-center gap-2 text-xs">
            <span className="text-zinc-400">Remover da biblioteca?</span>
            <button type="button" disabled={pendente} onClick={remover} className="rounded-md bg-red-500/20 px-2.5 py-1 font-medium text-red-300 hover:bg-red-500/30">Sim, remover</button>
            <button type="button" onClick={() => setConfirmar(false)} className="text-zinc-500 hover:text-zinc-300">cancelar</button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmar(true)} className="text-xs text-zinc-500 hover:text-red-400">Remover</button>
        )}
      </div>
    </article>
  );
}

const ROTULO_TIPO = { skill: "Skill", ferramenta: "Programa", mcp: "MCP" } as const;

function Recomendadas({ itens }: { itens: RecomendadaComEstado[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  function instalar(id: string) {
    setOcupada(id);
    setMsg(null);
    iniciar(async () => {
      const r = await instalarRecomendadaAction(id);
      setOcupada(null);
      if (r.erro) setMsg(r.erro);
    });
  }
  return (
    <div className="rounded-xl border border-borda bg-painel p-4">
      <h2 className="text-sm font-semibold">Recomendadas <span className="font-normal text-zinc-500">· lista inicial, baixada do GitHub só quando você pedir</span></h2>
      <p className="mt-1 text-xs text-zinc-500">As skills entram desligadas: leia antes de ligar. Programas e MCPs não são skills e se instalam à parte, pelo link.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {itens.map((r) => (
          <div key={r.id} id={`rec-${r.id}`} className="rounded-lg border border-borda bg-fundo p-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{r.nome}</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] uppercase text-zinc-400">{ROTULO_TIPO[r.tipo]}</span>
              <a href={r.link} target="_blank" rel="noreferrer" className="ml-auto text-xs text-zinc-500 hover:text-zinc-300">GitHub ↗</a>
            </div>
            <p className="mt-1 text-xs text-zinc-400">{r.resumo}</p>
            {r.exige?.map((e) => <p key={e} className="mt-1 text-xs text-amber-400">Precisa de: {e}</p>)}
            {r.avisos.map((a) => <p key={a} className="mt-1 text-xs text-zinc-500">• {a}</p>)}
            {r.instalavel && (
              <button disabled={r.instalada || ocupada === r.id} onClick={() => instalar(r.id)} className="mt-2 rounded-md bg-destaque px-3 py-1 text-xs font-medium text-white disabled:opacity-50">
                {r.instalada ? "Já instalada" : ocupada === r.id ? "Baixando…" : "Instalar (desligada)"}
              </button>
            )}
          </div>
        ))}
      </div>
      {msg && <p className="mt-2 text-xs text-red-400">{msg}</p>}
    </div>
  );
}
