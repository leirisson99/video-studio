import { descobrirSkills, instalarSkillsDoGithub, type Busca } from "./skills-github.js";
import { atualizarSkill, listarSkills } from "./skills.js";
import type { EtapaSkill, Skill } from "./skills-meta.js";

/**
 * Lista inicial de skills e ferramentas recomendadas. Não copiamos o conteúdo de ninguém para dentro do projeto:
 * a instalação baixa o SKILL.md do repositório de origem, na hora, a pedido da pessoa (e entra desligada).
 */
export interface Recomendada {
  id: string;
  nome: string;
  resumo: string;
  repo: string; // dono/repositorio
  /** pasta do SKILL.md dentro do repositório ("" = raiz). Ausente quando o item não tem skill. */
  pasta?: string;
  tipo: "skill" | "ferramenta" | "mcp";
  /** etapas em que a skill ajuda quando ligada */
  etapas?: EtapaSkill[];
  /** o que a pessoa precisa ter além do sistema */
  exige?: string[];
  /** o que vale saber antes */
  avisos: string[];
}

export const RECOMENDADAS: Recomendada[] = [
  {
    id: "video-use",
    nome: "Video Use",
    resumo: "Corta erros, pausas e repetições conversando com o Claude.",
    repo: "browser-use/video-use",
    pasta: "",
    tipo: "skill",
    etapas: ["plano"],
    exige: ["Chave da ElevenLabs (a própria skill cita)"],
    avisos: ["Parte do que ela faz o Videos Studio já faz sozinho (transcrever e cortar). Aqui só o texto dela vai ao Claude."],
  },
  {
    id: "reverse-engineer",
    nome: "Reverse Engineer",
    resumo: "Descreve o estilo de edição de um vídeo de referência para virar um guia reutilizável.",
    repo: "kevinbadi/open-edits",
    pasta: "skills/reverse-engineer",
    tipo: "skill",
    etapas: ["plano"],
    avisos: ["A tela Estilos já mede o ritmo de um vídeo de referência. Esta skill é um guia de texto complementar.", "Fala em baixar o vídeo por link; aqui você coloca o arquivo na biblioteca."],
  },
  {
    id: "add-zooms",
    nome: "Add Zooms",
    resumo: "Zoom na palavra importante (punch-in) em vídeos com a pessoa falando.",
    repo: "louisedesadeleer/add-zooms",
    pasta: "",
    tipo: "skill",
    etapas: ["plano"],
    avisos: ["O Videos Studio ainda não aplica zoom no vídeo. A skill só orienta o Claude a indicar onde ele ajudaria."],
  },
  {
    id: "b-roll-finder",
    nome: "B-Roll Finder",
    resumo: "Sugere a imagem de apoio certa para cada momento da fala.",
    repo: "louisedesadeleer/b-roll-finder",
    pasta: "",
    tipo: "skill",
    etapas: ["plano"],
    avisos: ["Ela busca imagens com ferramentas que o sistema não tem; aqui só vale o texto, como guia."],
  },
  {
    id: "gl-transitions",
    nome: "GL Transitions",
    resumo: "Mais de 125 transições (fades, wipes, zooms, glitches) para vídeo.",
    repo: "gl-transitions/gl-transitions",
    pasta: "skills/gl-transitions",
    tipo: "skill",
    etapas: ["plano"],
    avisos: ["O repositório tem outras skills internas (promo-video, transition-naming). Só a gl-transitions é instalada.", "As transições em si não rodam aqui; é um guia de texto."],
  },
  {
    id: "color-grade",
    nome: "Color Grade AI",
    resumo: "Gera LUTs .cube para igualar a cor entre clipes.",
    repo: "isaacrowntree/color-grade-ai",
    pasta: "",
    tipo: "skill",
    etapas: ["plano"],
    avisos: ["Feita para DaVinci Resolve e Premiere. O sistema ainda não aplica correção de cor, então é só um guia de texto."],
  },
  {
    id: "suggest-sfx",
    nome: "Suggest SFX",
    resumo: "Sugere efeitos sonoros no momento certo.",
    repo: "hassancs91/claude-youtube-editor",
    pasta: ".claude/skills/suggest-sfx",
    tipo: "skill",
    etapas: ["plano"],
    exige: ["Chave da ElevenLabs (a própria skill cita)"],
    avisos: ["O Videos Studio já tem a aba Áudio, com sugestão de efeitos gerados no computador. Esta skill é um guia de texto complementar."],
  },
  {
    id: "yt-dlp",
    nome: "yt-dlp",
    resumo: "Baixa vídeos de referência pela linha de comando.",
    repo: "yt-dlp/yt-dlp",
    tipo: "ferramenta",
    avisos: ["É um programa, não uma skill. Baixar vídeos de redes sociais pode ir contra os termos delas: use só para referência pessoal.", "Depois de baixar, coloque o arquivo na aba Referências para medir o estilo."],
  },
  {
    id: "remotion",
    nome: "Remotion",
    resumo: "Motion graphics escritos em código (React).",
    repo: "remotion-dev/remotion",
    tipo: "ferramenta",
    avisos: ["É uma biblioteca. As 84 skills desse repositório são de quem desenvolve o próprio Remotion, não de uso: não instale.", "Este projeto monta os vídeos com HyperFrames, não com Remotion."],
  },
  {
    id: "audacity-mcp",
    nome: "Audacity MCP",
    resumo: "Limpa o ruído da voz pelo Audacity.",
    repo: "xDarkzx/Audacity-MCP",
    tipo: "mcp",
    exige: ["Audacity 3 (segundo a lista, não funciona com o 4)"],
    avisos: ["É um servidor MCP, não uma skill: instala no Claude Code ou no Claude Desktop, não aqui.", "O Videos Studio já normaliza a voz em −14 LUFS."],
  },
];

export interface RecomendadaComEstado extends Recomendada {
  instalada: boolean;
  /** id da skill instalada, quando há */
  skillId?: string;
  link: string;
  instalavel: boolean;
}

const caminhoRaw = (r: Recomendada) => `/${r.repo}/`;

export function recomendadasComEstado(raiz = process.cwd()): RecomendadaComEstado[] {
  const instaladas = listarSkills(raiz);
  return RECOMENDADAS.map((r) => {
    const sufixo = `${r.pasta ? r.pasta + "/" : ""}SKILL.md`;
    const s = r.tipo === "skill" ? instaladas.find((x) => x.origem.includes(caminhoRaw(r)) && x.origem.endsWith("/" + sufixo)) : undefined;
    return { ...r, instalada: Boolean(s), skillId: s?.id, link: `https://github.com/${r.repo}${r.pasta ? `/tree/HEAD/${r.pasta}` : ""}`, instalavel: r.tipo === "skill" };
  });
}

/** Baixa o SKILL.md da recomendada (só ele), guarda desligada e já com as etapas sugeridas. */
export async function instalarRecomendada(id: string, raiz = process.cwd(), busca: Busca = fetch): Promise<Skill> {
  const r = RECOMENDADAS.find((x) => x.id === id);
  if (!r) throw new Error("Recomendação desconhecida.");
  if (r.tipo !== "skill" || r.pasta === undefined) throw new Error(`${r.nome} não é uma skill: veja as instruções no GitHub.`);
  const achadas = await descobrirSkills(`https://github.com/${r.repo}`, busca);
  const alvo = achadas.skills.find((s) => s.pasta === r.pasta);
  if (!alvo) throw new Error(`Não encontrei o SKILL.md de ${r.nome} em ${r.repo}. O repositório pode ter mudado.`);
  const out = await instalarSkillsDoGithub([alvo], raiz, busca);
  if (!out.instaladas.length) throw new Error(out.falhas[0]?.erro ?? "Não consegui instalar.");
  const s = out.instaladas[0];
  const explicacao = [r.resumo, ...r.avisos].join(" ");
  return atualizarSkill(s.id, { explicacao, ...(r.etapas ? { etapas: r.etapas } : {}) }, raiz);
}
