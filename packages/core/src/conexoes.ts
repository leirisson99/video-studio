import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
import { ConexaoSchema, ETAPAS_CONEXAO, slugDeConexao, type Conexao, type EtapaConexao, type NovaConexao } from "./conexoes-meta.js";

export * from "./conexoes-meta.js";

const ArquivoSchema = z.object({ conexoes: z.array(ConexaoSchema).default([]) });
const arquivo = (raiz: string) => join(raiz, "workspace", "conexoes", "conexoes.json");

function ler(raiz: string): Conexao[] {
  const f = arquivo(raiz);
  if (!existsSync(f)) return [];
  try {
    return ArquivoSchema.parse(JSON.parse(readFileSync(f, "utf8"))).conexoes;
  } catch {
    throw new Error("O arquivo workspace/conexoes/conexoes.json está inválido. Corrija ou apague para recomeçar.");
  }
}

function gravar(c: Conexao[], raiz: string) {
  const f = arquivo(raiz);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f + ".tmp", JSON.stringify({ conexoes: c }, null, 2) + "\n", { mode: 0o600 });
  renameSync(f + ".tmp", f);
  try {
    chmodSync(f, 0o600); // pode ter chaves: só o seu usuário lê
  } catch {
    /* sistemas sem chmod */
  }
}

export const listarConexoes = (raiz = process.cwd()): Conexao[] => ler(raiz);

/** Cria desligada e sem ferramentas liberadas: a pessoa testa, escolhe e só então liga. */
export function adicionarConexao(nova: NovaConexao, raiz = process.cwd()): Conexao {
  const todas = ler(raiz);
  let id = nova.id ?? slugDeConexao(nova.nome);
  if (!id) throw new Error("Dê um nome à conexão.");
  const base = id;
  for (let i = 2; todas.some((c) => c.id === id); i++) id = `${base}-${i}`;
  const c = ConexaoSchema.parse({ ...nova, id, ativa: false, permitidas: [], descobertas: [], criadoEm: new Date().toISOString() });
  gravar([...todas, c], raiz);
  return c;
}

type Mudanca = { ativa?: boolean; etapas?: EtapaConexao[]; permitidas?: string[]; nome?: string };

export function atualizarConexao(id: string, m: Mudanca, raiz = process.cwd()): Conexao {
  const todas = ler(raiz);
  const i = todas.findIndex((c) => c.id === id);
  if (i < 0) throw new Error("Conexão não encontrada.");
  const c = todas[i];
  const permitidas = m.permitidas ?? c.permitidas;
  if (m.permitidas) {
    const desconhecida = m.permitidas.find((p) => !c.descobertas.some((d) => d.nome === p));
    if (desconhecida) throw new Error(`Ferramenta desconhecida: ${desconhecida}. Teste a conexão para listar as ferramentas.`);
  }
  if (m.ativa && !permitidas.length) throw new Error("Teste a conexão e escolha ao menos uma ferramenta antes de ligar.");
  const etapas = (m.etapas ?? c.etapas).filter((e) => (ETAPAS_CONEXAO as readonly string[]).includes(e));
  todas[i] = ConexaoSchema.parse({ ...c, nome: m.nome ?? c.nome, ativa: m.ativa ?? c.ativa, etapas, permitidas });
  gravar(todas, raiz);
  return todas[i];
}

/** Move a conexão (com as chaves) para workspace/lixeira/conexoes/. */
export function excluirConexao(id: string, raiz = process.cwd()) {
  const todas = ler(raiz);
  const c = todas.find((x) => x.id === id);
  if (!c) throw new Error("Conexão não encontrada.");
  gravar(todas.filter((x) => x.id !== id), raiz);
  const lix = join(raiz, "workspace", "lixeira", "conexoes", `${id}-${Date.now()}.json`);
  mkdirSync(dirname(lix), { recursive: true });
  writeFileSync(lix, JSON.stringify(c, null, 2) + "\n", { mode: 0o600 });
}

const sdkEnv = (c: Conexao): Record<string, string> => {
  const base: Record<string, string> = {};
  for (const k of ["PATH", "HOME", "LANG", "TMPDIR", "SystemRoot", "USERPROFILE"]) if (process.env[k]) base[k] = process.env[k]!;
  return { ...base, ...c.env };
};

/**
 * Conecta ao servidor e lista as ferramentas (guarda a lista na conexão). Executa o comando, no caso de stdio.
 * Não chama nenhuma ferramenta.
 */
export async function testarConexao(id: string, raiz = process.cwd(), timeoutMs = 30_000): Promise<Conexao> {
  const c = ler(raiz).find((x) => x.id === id);
  if (!c) throw new Error("Conexão não encontrada.");
  const client = new Client({ name: "videos-studio", version: "0.1.0" });
  const transporte =
    c.tipo === "stdio"
      ? new StdioClientTransport({ command: c.comando!, args: c.args, env: sdkEnv(c), stderr: "ignore" })
      : new StreamableHTTPClientTransport(new URL(c.url!), { requestInit: { headers: c.headers } });
  let timer: NodeJS.Timeout | undefined;
  try {
    const lista = await Promise.race([
      (async () => {
        await client.connect(transporte);
        return client.listTools();
      })(),
      new Promise<never>((_, rej) => (timer = setTimeout(() => rej(new Error("O servidor não respondeu a tempo.")), timeoutMs))),
    ]);
    const descobertas = lista.tools.map((t) => ({ nome: t.name, descricao: (t.description ?? "").slice(0, 300) }));
    const todas = ler(raiz);
    const i = todas.findIndex((x) => x.id === id);
    if (i < 0) throw new Error("Conexão não encontrada.");
    // ferramentas liberadas que sumiram do servidor deixam de valer
    todas[i] = { ...todas[i], descobertas, permitidas: todas[i].permitidas.filter((p) => descobertas.some((d) => d.nome === p)) };
    gravar(todas, raiz);
    return todas[i];
  } catch (e) {
    throw new Error(`Não consegui conectar a "${c.nome}": ${e instanceof Error ? e.message.slice(0, 300) : String(e)}`);
  } finally {
    if (timer) clearTimeout(timer);
    await client.close().catch(() => undefined);
  }
}

export interface McpParaClaude {
  /** JSON para `--mcp-config`. */
  config: string;
  /** Nomes completos (`mcp__<id>__<ferramenta>`) para `--allowedTools`. */
  permitidas: string[];
}

/** Conexões ligadas, para esta etapa e com ferramentas liberadas. Nada ligado, nada devolvido. */
export function mcpParaEtapa(etapa: EtapaConexao, raiz = process.cwd()): McpParaClaude | null {
  const usadas = ler(raiz).filter((c) => c.ativa && c.etapas.includes(etapa) && c.permitidas.length);
  if (!usadas.length) return null;
  const servidores = Object.fromEntries(
    usadas.map((c) => [c.id, c.tipo === "stdio" ? { command: c.comando, args: c.args, env: c.env } : { type: "http", url: c.url, headers: c.headers }]),
  );
  return { config: JSON.stringify({ mcpServers: servidores }), permitidas: usadas.flatMap((c) => c.permitidas.map((p) => `mcp__${c.id}__${p}`)) };
}

/** Texto colocado antes do pedido ao Claude, com as regras de uso das ferramentas. */
export function instrucoesDeConexoes(etapa: EtapaConexao, raiz = process.cwd()): string {
  const usadas = ler(raiz).filter((c) => c.ativa && c.etapas.includes(etapa) && c.permitidas.length);
  if (!usadas.length) return "";
  return `## Ferramentas de conexões externas
Você tem ferramentas de serviços externos que a pessoa ligou: ${usadas.map((c) => `${c.nome} (${c.permitidas.join(", ")})`).join("; ")}.
Use-as só se ajudarem de verdade nesta tarefa. Não envie a elas falas, nomes, e-mails, dados de clientes ou qualquer coisa além do estritamente necessário. Não invente o que elas não devolverem, e a resposta final continua sendo só o JSON pedido.

---

`;
}
