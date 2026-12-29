import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { instrucoesDeConexoes, mcpParaEtapa, type EtapaConexao } from "./conexoes.js";

const EXE = process.platform === "win32" ? "claude.exe" : "claude";

/**
 * Procura o executável do Claude Code: VIDEOS_CLAUDE_BIN, depois o PATH,
 * depois a cópia embutida na extensão do VSCode/Cursor.
 */
export function localizarClaude(): string | undefined {
  const env = process.env.VIDEOS_CLAUDE_BIN;
  if (env && existsSync(env)) return env;

  const which = spawnSync(process.platform === "win32" ? "where" : "which", ["claude"], { encoding: "utf8" });
  if (which.status === 0) {
    const p = which.stdout.split("\n")[0].trim();
    if (p) return p;
  }

  for (const base of [".vscode/extensions", ".vscode-server/extensions", ".cursor/extensions"]) {
    const dir = join(homedir(), base);
    if (!existsSync(dir)) continue;
    const candidatos = readdirSync(dir)
      .filter((d) => d.startsWith("anthropic.claude-code-"))
      .sort()
      .reverse()
      .map((d) => join(dir, d, "resources", "native-binary", EXE))
      .filter(existsSync);
    if (candidatos[0]) return candidatos[0];
  }
  return undefined;
}

export interface RespostaJson<T> {
  dados: T;
  custoUsd?: number;
}

/**
 * Pede uma resposta JSON ao Claude Code (login do próprio usuário, sem ferramentas).
 * A saída é validada pelo schema Zod; se o formato estiver errado, lança erro.
 */
export async function pedirJson<S extends z.ZodTypeAny>(
  prompt: string,
  schema: S,
  opts: { modelo?: string; timeoutMs?: number; /** Pasta de onde o Claude pode LER imagens (só leitura). */ lerDe?: string; /** Texto (de skills) colocado antes do prompt. */ instrucoes?: string; /** Etapa cujas conexões MCP ligadas o Claude pode usar. Sem isso, nenhuma. */ etapa?: EtapaConexao } = {},
): Promise<RespostaJson<z.infer<S>>> {
  const bin = localizarClaude();
  if (!bin) throw new Error("Claude Code não encontrado. Instale (npm i -g @anthropic-ai/claude-code) ou defina VIDEOS_CLAUDE_BIN.");

  const jsonSchema = zodToJsonSchema(schema, { target: "jsonSchema7", $refStrategy: "none" });
  const args = ["-p", "--output-format", "json", "--no-session-persistence", "--json-schema", JSON.stringify(jsonSchema)];
  // sem ferramentas por padrão; para olhar imagens, só a leitura de arquivos e só naquela pasta
  const mcp = opts.etapa ? mcpParaEtapa(opts.etapa) : null;
  const liberadas = [...(opts.lerDe ? ["Read"] : []), ...(mcp?.permitidas ?? [])];
  args.push("--tools", opts.lerDe ? "Read" : "");
  if (liberadas.length) args.push("--allowedTools", liberadas.join(","));
  if (opts.lerDe) args.push("--add-dir", opts.lerDe);
  // só as conexões que a pessoa ligou para esta etapa: nenhum outro servidor MCP da máquina entra
  if (mcp) args.push("--mcp-config", mcp.config, "--strict-mcp-config");
  if (opts.modelo) args.push("--model", opts.modelo);

  return new Promise((ok, falha) => {
    const p = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      p.kill();
      falha(new Error("Claude demorou demais (timeout)."));
    }, opts.timeoutMs ?? 300_000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => {
      clearTimeout(timer);
      falha(e);
    });
    p.on("close", (code) => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out);
        if (r.is_error || code !== 0) throw new Error(`Claude retornou erro: ${r.result ?? err.slice(-500)}`);
        if (r.structured_output === undefined) throw new Error("Claude não devolveu saída estruturada.");
        ok({ dados: schema.parse(r.structured_output), custoUsd: r.total_cost_usd });
      } catch (e) {
        falha(e instanceof SyntaxError ? new Error(`Resposta inválida do Claude (${code}): ${(out || err).slice(0, 400)}`) : e);
      }
    });
    p.stdin.end((opts.etapa ? instrucoesDeConexoes(opts.etapa) : "") + (opts.instrucoes ?? "") + prompt);
  });
}
