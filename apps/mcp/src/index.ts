import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as f from "./ferramentas.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const ctx: f.Contexto = { raiz: process.env.VIDEOS_RAIZ || repo, repo };

const server = new McpServer({ name: "videos-studio", version: "0.1.0" });

/** Devolve o resultado como JSON legível; erros viram mensagem para o Claude explicar à pessoa. */
const responder = async (fn: () => unknown | Promise<unknown>) => {
  try {
    return { content: [{ type: "text" as const, text: JSON.stringify(await fn(), null, 2) }] };
  } catch (e) {
    return { isError: true, content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }] };
  }
};

server.tool("listar_episodios", "Lista os episódios de vídeo do Videos Studio com a situação de cada um.", {}, () => responder(() => f.listarEpisodios(ctx)));
server.tool("status_episodio", "Mostra etapas, blocos e se o plano de cortes já foi aprovado.", { slug: z.string().describe("ex.: ep01-de-suporte-a-dev-de-ia") }, ({ slug }) =>
  responder(() => f.resumoDoEpisodio(slug, ctx)),
);
server.tool(
  "iniciar_episodio",
  "Começa um episódio (transcrição, plano de cortes, legendas, projeto, capa e prévia) em segundo plano. Para no checkpoint: a pessoa aprova e manda renderizar pela interface. Use ver_tarefa para acompanhar.",
  { roteiro: z.string().describe("caminho do roteiro .md"), bruto: z.string().describe("caminho do vídeo bruto ou da pasta de takes") },
  (e) => responder(() => f.iniciarEpisodio(e, ctx)),
);
server.tool("ver_tarefa", "Mostra o andamento de uma tarefa iniciada por iniciar_episodio.", { id: z.string() }, ({ id }) => responder(() => f.verTarefa(id, ctx)));
server.tool("listar_carrosseis", "Lista os carrosséis criados.", {}, () => responder(() => f.listarDeCarrosseis(ctx)));
server.tool("mostrar_carrossel", "Mostra os slides e os avisos de um carrossel.", { slug: z.string() }, ({ slug }) => responder(() => f.mostrarCarrossel(slug, ctx)));
server.tool(
  "criar_carrossel",
  "Cria um carrossel. modo 'rascunho' pede os slides ao Claude (usa o plano da pessoa); 'branco' cria só a estrutura. Não invente conteúdo além do tema/roteiro dado.",
  {
    modo: z.enum(["rascunho", "branco"]),
    titulo: z.string().optional(),
    tema: z.string().optional(),
    roteiro: z.string().optional().describe("caminho de um .md/.txt"),
    slides: z.number().int().min(3).max(12).optional(),
    formato: z.enum(["4:5", "1:1"]).optional(),
  },
  (e) => responder(() => f.criarDeCarrossel(e, ctx)),
);
server.tool("exportar_carrossel", "Exporta um carrossel em PNG e PDF.", { slug: z.string() }, ({ slug }) => responder(() => f.exportarDoCarrossel(slug, ctx)));
server.tool("listar_skills", "Lista as skills (guias de estilo) cadastradas e se estão ligadas.", {}, () => responder(() => f.skillsDoUsuario(ctx)));
server.tool("abrir_interface", "Abre a interface local do Videos Studio no navegador.", {}, () => responder(() => f.abrirInterface(ctx)));

await server.connect(new StdioServerTransport());
