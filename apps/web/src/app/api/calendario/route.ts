import { gerarIcs, listarPosts } from "@videos-studio/core";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

/** Baixa os posts agendados e em rascunho como arquivo .ics (Google Agenda, Apple Calendário, Outlook). */
export function GET() {
  return new Response(gerarIcs(listarPosts(RAIZ)), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="videos-studio.ics"' },
  });
}
