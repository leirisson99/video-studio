/** O plano de edição: para cada momento, o texto, o que a câmera faz, a transição e o som. */
import type { Efeito } from "./efeitos-meta.js";
import type { BlocoDeTexto, Camera } from "./tipografia-meta.js";

const CAMERAS: { id: Camera; efeito?: string; quando: string }[] = [
  { id: "normal", quando: "enquadramento normal, para respirar" },
  { id: "perto", efeito: "corte-zoom", quando: "salto para mais perto num corte, como uma segunda câmera" },
  { id: "aproximar", efeito: "zoom-in", quando: "aproxima devagar numa frase que cresce em importância" },
  { id: "afastar", efeito: "zoom-out", quando: "recua devagar numa conclusão ou respiro" },
  { id: "impacto", efeito: "zoom-in", quando: "aproximação rápida numa palavra forte; raro" },
  { id: "abertura", efeito: "pullback", quando: "começa perto e recua; só no primeiro momento" },
];

export interface Catalogo { cameras: Camera[]; transicoes: ("nenhuma" | "wipe" | "glitch")[]; sons: boolean; texto: string }

/**
 * O que o plano pode usar: tudo o que o motor sabe fazer, menos o que a pessoa desligou na biblioteca.
 * Efeitos que nascem desligados (wipe, glitch) entram: quem decide o momento é o plano, com moderação.
 */
export function catalogoDoPlano(efeitos: Efeito[], recusados: string[]): Catalogo {
  const vale = (id?: string) => !id || (efeitos.some((e) => e.id === id) && !recusados.includes(id));
  const cameras = CAMERAS.filter((c) => vale(c.efeito));
  const transicoes = [
    { id: "nenhuma" as const, quando: "corte seco (o normal)" },
    ...(vale("wipe") ? [{ id: "wipe" as const, quando: "faixa de cor na virada de um assunto para outro" }] : []),
    ...(vale("glitch") ? [{ id: "glitch" as const, quando: "falha curta quando se fala de um erro ou problema" }] : []),
  ];
  const sons = vale("som-movimento");
  const texto = [
    `"camera": ${cameras.map((c) => `"${c.id}" (${c.quando})`).join("; ")}`,
    `"transicao": ${transicoes.map((t) => `"${t.id}" (${t.quando})`).join("; ")}`,
    sons ? '"som": "nenhum", "whoosh" (troca de assunto), "pop" (entra um destaque), "clique" (item de lista), "ding" (solução ou resultado), "subida" (antes de uma virada), "batida" (frase de impacto)' : '"som": "nenhum"',
  ].join("\n");
  return { cameras: cameras.map((c) => c.id), transicoes: transicoes.map((t) => t.id), sons, texto };
}

/** Tira o que não está no catálogo e o que passaria do ponto (função pura). */
export function moderarPlano(blocos: BlocoDeTexto[], c: Catalogo): BlocoDeTexto[] {
  let ultimoSom = -9;
  let ultimaTransicao = -9;
  let glitches = 0;
  return blocos.map((b, i) => {
    const t = b.linhas[0].t;
    let camera: Camera = c.cameras.includes(b.camera) ? b.camera : "normal";
    if (camera === "abertura" && i > 0) camera = "normal";
    let transicao = c.transicoes.includes(b.transicao) && i > 0 ? b.transicao : "nenhuma";
    if (transicao !== "nenhuma" && (t - ultimaTransicao < 6 || (transicao === "glitch" && glitches >= 2))) transicao = "nenhuma";
    if (transicao !== "nenhuma") ultimaTransicao = t;
    if (transicao === "glitch") glitches++;
    let som = c.sons ? b.som : "nenhum";
    if (som !== "nenhum" && t - ultimoSom < 2.5) som = "nenhum";
    if (som !== "nenhum") ultimoSom = t;
    return { ...b, camera, transicao, som };
  });
}
