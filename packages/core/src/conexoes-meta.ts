import { z } from "zod";

/** Conexões com servidores MCP externos: parte pura, usada também pela interface. */

export const ETAPAS_CONEXAO = ["plano", "capa", "carrossel"] as const;
export type EtapaConexao = (typeof ETAPAS_CONEXAO)[number];
export const ROTULO_ETAPA_CONEXAO: Record<EtapaConexao, string> = { plano: "Plano de cortes", capa: "Capa", carrossel: "Carrossel" };

export const FerramentaSchema = z.object({ nome: z.string(), descricao: z.string().default("") });

const mapaTexto = z.record(z.string().max(2000)).default({});

export const ConexaoSchema = z
  .object({
    /** Vira o nome do servidor para o Claude (as ferramentas ficam `mcp__<id>__<ferramenta>`). */
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use minúsculas, números e hífens no id.").max(30),
    nome: z.string().trim().min(1, "Dê um nome à conexão.").max(60),
    tipo: z.enum(["stdio", "http"]),
    /** stdio: programa que o computador executa (sem shell) quando a conexão é usada. */
    comando: z.string().trim().max(300).optional(),
    args: z.array(z.string().max(500)).max(30).default([]),
    env: mapaTexto,
    /** http: endereço do servidor. */
    url: z.string().trim().max(500).optional(),
    headers: mapaTexto,
    ativa: z.boolean().default(false),
    etapas: z.array(z.enum(ETAPAS_CONEXAO)).default(["plano"]),
    /** Ferramentas que o Claude pode chamar. Vazio = nenhuma (a conexão fica sem efeito). */
    permitidas: z.array(z.string()).default([]),
    /** Ferramentas vistas no último teste. */
    descobertas: z.array(FerramentaSchema).default([]),
    criadoEm: z.string(),
  })
  .superRefine((c, ctx) => {
    if (c.tipo === "stdio" && !c.comando) ctx.addIssue({ code: "custom", path: ["comando"], message: "Informe o comando que inicia o servidor." });
    if (c.tipo === "http") {
      if (!c.url) return ctx.addIssue({ code: "custom", path: ["url"], message: "Informe o endereço do servidor." });
      let u: URL | undefined;
      try {
        u = new URL(c.url);
      } catch {
        /* inválida */
      }
      const local = u && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
      if (!u || !(u.protocol === "https:" || (u.protocol === "http:" && local))) ctx.addIssue({ code: "custom", path: ["url"], message: "Use um endereço https:// (http:// só para localhost)." });
    }
  });
export type Conexao = z.infer<typeof ConexaoSchema>;
export type NovaConexao = Omit<z.input<typeof ConexaoSchema>, "id" | "criadoEm" | "ativa" | "permitidas" | "descobertas"> & { id?: string };

export function slugDeConexao(nome: string): string {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "");
}

/** Mostra só o começo de um segredo (chave, token), para a tela. */
export const mascarar = (v: string) => (v.length <= 6 ? "••••" : `${v.slice(0, 2)}••••${v.slice(-2)}`);

/** Cópia para a tela: valores de env e headers mascarados. */
export function paraTela(c: Conexao): Conexao {
  const m = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, mascarar(v)]));
  return { ...c, env: m(c.env), headers: m(c.headers) };
}

export function avisosDaConexao(c: Conexao): string[] {
  const a: string[] = [];
  if (c.tipo === "stdio") a.push(`Ao testar ou usar, o computador executa: ${[c.comando, ...c.args].join(" ")}. Só ligue programas em que você confia.`);
  if (Object.keys(c.env).length || Object.keys(c.headers).length) a.push("Chaves e tokens ficam guardados em texto em workspace/conexoes/ (fora do git). Não compartilhe essa pasta.");
  if (!c.descobertas.length) a.push("Teste a conexão para ver as ferramentas dela.");
  else if (!c.permitidas.length) a.push("Escolha ao menos uma ferramenta para o Claude poder usá-la.");
  if (c.ativa && !c.etapas.length) a.push("Escolha em que etapas o Claude pode usar esta conexão.");
  return a;
}

/** "CHAVE=valor", um por linha, para a tela. Linhas em branco e comentários (#) são ignorados. */
export function parsearChaveValor(texto: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const linha of texto.split("\n")) {
    const l = linha.trim();
    if (!l || l.startsWith("#")) continue;
    const i = l.indexOf("=");
    if (i < 1) throw new Error(`Linha inválida: "${l.slice(0, 40)}". Use CHAVE=valor.`);
    out[l.slice(0, i).trim()] = l.slice(i + 1).trim();
  }
  return out;
}
