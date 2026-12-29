import { z } from "zod";

/** Calendário de postagens: parte pura (sem arquivos), usada também pela interface. */

export const CANAIS = ["instagram", "tiktok", "youtube", "linkedin"] as const;
export type Canal = (typeof CANAIS)[number];
export const ROTULO_CANAL: Record<Canal, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube Shorts", linkedin: "LinkedIn" };
/** Limites aproximados de texto por rede (só para avisar). */
export const LIMITE_LEGENDA: Record<Canal, number> = { instagram: 2200, tiktok: 2200, youtube: 100, linkedin: 3000 };

export const STATUS_POST = ["rascunho", "agendado", "postado", "cancelado"] as const;
export type StatusPost = (typeof STATUS_POST)[number];
export const ROTULO_STATUS_POST: Record<StatusPost, string> = { rascunho: "Rascunho", agendado: "Agendado", postado: "Postado", cancelado: "Cancelado" };

export const OrigemSchema = z.object({ tipo: z.enum(["episodio", "carrossel"]), slug: z.string().min(1).max(120) });
export type Origem = z.infer<typeof OrigemSchema>;

const QUANDO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const PostSchema = z.object({
  id: z.string(),
  titulo: z.string().trim().min(1, "Dê um título ao post.").max(120),
  origem: OrigemSchema.optional(),
  canais: z.array(z.enum(CANAIS)).min(1, "Escolha ao menos uma rede.").max(CANAIS.length),
  /** Data e hora locais, "AAAA-MM-DDTHH:mm" (sem fuso: é a hora do seu relógio). */
  quando: z.string().regex(QUANDO, "Use data e hora válidas.").refine((q) => !Number.isNaN(Date.parse(q)), "Data inválida."),
  legenda: z.string().max(5000).default(""),
  status: z.enum(STATUS_POST).default("rascunho"),
  notas: z.string().max(1000).default(""),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
  postadoEm: z.string().optional(),
});
export type Post = z.infer<typeof PostSchema>;
export type NovoPost = Omit<z.input<typeof PostSchema>, "id" | "criadoEm" | "atualizadoEm" | "postadoEm">;

export const dataDe = (quando: string) => quando.slice(0, 10);
export const horaDe = (quando: string) => quando.slice(11, 16);
export const agoraLocal = (d = new Date()) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Avisos em português sobre um post. Não bloqueiam nada. */
export function avisosDoPost(p: Post, agora: string, origem?: { pronta: boolean; rotulo: string }): string[] {
  const a: string[] = [];
  if (p.status === "agendado" && p.quando < agora) a.push("A hora já passou e o post ainda está como agendado. Marque como postado ou mude a data.");
  if (p.origem && origem && !origem.pronta && p.status !== "cancelado" && p.status !== "postado") a.push(`${origem.rotulo} ainda não está pronto para postar.`);
  if (!p.origem && p.status === "agendado") a.push("Não há vídeo ou carrossel ligado a este post.");
  for (const c of p.canais) {
    if (p.legenda.length > LIMITE_LEGENDA[c]) a.push(`A legenda passa do limite de ${LIMITE_LEGENDA[c]} caracteres do ${ROTULO_CANAL[c]}.`);
  }
  if (p.canais.includes("instagram") && (p.legenda.match(/#\p{L}[\p{L}\p{N}_]*/gu) ?? []).length > 30) a.push("O Instagram aceita no máximo 30 hashtags.");
  if (/\[[^\]]*\]/.test(p.legenda)) a.push("A legenda ainda tem [colchetes] para preencher.");
  return a;
}

/** Conflitos: dois posts ativos na mesma rede no mesmo dia. */
export function conflitosDoDia(posts: Post[]): Set<string> {
  const vistos = new Map<string, string>();
  const ruins = new Set<string>();
  for (const p of posts) {
    if (p.status === "cancelado") continue;
    for (const c of p.canais) {
      const k = `${dataDe(p.quando)}|${c}`;
      const outro = vistos.get(k);
      if (outro) {
        ruins.add(outro);
        ruins.add(p.id);
      } else vistos.set(k, p.id);
    }
  }
  return ruins;
}

/** Semanas do mês (domingo a sábado), com `null` fora do mês. */
export function gradeDoMes(ano: number, mes: number): (string | null)[][] {
  const p = (n: number) => String(n).padStart(2, "0");
  const dias = new Date(ano, mes, 0).getDate();
  const primeiro = new Date(ano, mes - 1, 1).getDay();
  const celulas: (string | null)[] = [...Array(primeiro).fill(null), ...Array.from({ length: dias }, (_, i) => `${ano}-${p(mes)}-${p(i + 1)}`)];
  while (celulas.length % 7) celulas.push(null);
  return Array.from({ length: celulas.length / 7 }, (_, i) => celulas.slice(i * 7, i * 7 + 7));
}

export const postsDoDia = (posts: Post[], dia: string) => posts.filter((p) => dataDe(p.quando) === dia).sort((a, b) => a.quando.localeCompare(b.quando));

/** Arquivo .ics (iCalendar) para importar no Google Agenda, Apple Calendário ou Outlook. Hora "flutuante" (a do seu relógio) e alerta 30 min antes. */
export function gerarIcs(posts: Post[]): string {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const fmt = (q: string) => q.replace(/[-:]/g, "") + "00";
  const dobrar = (l: string) => (l.length <= 74 ? l : l.match(/.{1,74}/g)!.join("\r\n "));
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Videos Studio//Calendario//PT-BR", "CALSCALE:GREGORIAN"];
  for (const p of posts.filter((x) => x.status === "agendado" || x.status === "rascunho")) {
    const fim = new Date(new Date(p.quando).getTime() + 30 * 60_000);
    linhas.push(
      "BEGIN:VEVENT",
      `UID:${p.id}@videos-studio`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `DTSTART:${fmt(p.quando)}`,
      `DTEND:${fmt(agoraLocal(fim))}`,
      dobrar(`SUMMARY:${esc(`Postar: ${p.titulo} (${p.canais.map((c) => ROTULO_CANAL[c]).join(", ")})`)}`),
      dobrar(`DESCRIPTION:${esc(p.legenda)}`),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Hora de postar", "TRIGGER:-PT30M", "END:VALARM",
      "END:VEVENT",
    );
  }
  linhas.push("END:VCALENDAR");
  return linhas.join("\r\n") + "\r\n";
}

/** Os 7 dias (domingo a sábado) da semana que contém `dia` ("AAAA-MM-DD"). */
export function semanaDoDia(dia: string): string[] {
  const [a, m, d] = dia.split("-").map(Number);
  const base = new Date(a, m - 1, d);
  const p = (n: number) => String(n).padStart(2, "0");
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(a, m - 1, d - base.getDay() + i);
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  });
}

/** Soma `n` dias a "AAAA-MM-DD". */
export function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  const x = new Date(a, m - 1, d + n);
  const p = (v: number) => String(v).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}
