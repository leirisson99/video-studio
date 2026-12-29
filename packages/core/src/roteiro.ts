export interface RoteiroBloco {
  nome: string;
  /** Tempo-alvo em segundos, do título "Gancho (0–3s)". */
  inicio: number;
  fim: number;
  falas: string[];
  tela: string[];
  visual?: string;
  /** Tem trecho [entre colchetes] ainda não preenchido. */
  incompleto: boolean;
}

export interface Roteiro {
  titulo?: string;
  capa?: string;
  blocos: RoteiroBloco[];
}

const TEMPO = /\((\d+)\s*[–-]\s*(\d+)\s*s\)\s*$/;
const CAMPO = /^\*\*(Fala|Tela|Visual)\b[^*]*?:?\*\*:?\s*(.*)$/;
const CAPA = /^\*\*Capa[^*]*?:?\*\*:?\s*(.*)$/;
const ITEM_NUMERADO = /^\d+\.\s+(.*)$/;
/** [placeholder], mas não [[wikilink]] nem checkbox [ ] / [x]. */
const COLCHETES = /(?<!\[)\[(?!\[)(?!\s*[xX]?\s*\])[^\[\]]+\](?!\])/;

/** Remove aspas apenas quando envolvem o texto inteiro. */
const limpar = (s: string) => s.trim().replace(/^["“](.*)["”]$/, "$1").trim();

export function temColchetes(texto: string): boolean {
  return COLCHETES.test(texto);
}

export function parseRoteiro(md: string): Roteiro {
  const roteiro: Roteiro = { blocos: [] };
  let bloco: RoteiroBloco | undefined;
  let campo: "Fala" | "Tela" | "Visual" | undefined;

  for (const bruta of md.split(/\r?\n/)) {
    // aceita campos em lista ("- **Fala:** …") além do formato sem marcador
    const linha = bruta.trim().replace(/^[-*]\s+(?=\*\*)/, "");

    const h1 = /^#\s+(.*)$/.exec(linha);
    if (h1 && !roteiro.titulo) {
      roteiro.titulo = h1[1].trim();
      continue;
    }

    const h2 = /^##\s+(.*)$/.exec(linha);
    if (h2) {
      campo = undefined;
      const t = TEMPO.exec(h2[1]);
      bloco = t
        ? {
            nome: h2[1].replace(TEMPO, "").trim(),
            inicio: Number(t[1]),
            fim: Number(t[2]),
            falas: [],
            tela: [],
            incompleto: false,
          }
        : undefined; // seção sem tempo (Legenda, Notas…) não é bloco
      if (bloco) roteiro.blocos.push(bloco);
      continue;
    }

    const capa = CAPA.exec(linha);
    if (capa && !bloco) {
      roteiro.capa = limpar(capa[1]);
      continue;
    }

    if (!bloco) continue;

    const c = CAMPO.exec(linha);
    if (c) {
      campo = c[1] as typeof campo;
      if (c[2]) adicionar(bloco, campo!, limpar(c[2]));
      continue;
    }

    if (!linha || linha === "---" || !campo) continue;
    const item = ITEM_NUMERADO.exec(linha);
    adicionar(bloco, campo, limpar(item ? item[1] : linha));
  }

  return roteiro;
}

function adicionar(b: RoteiroBloco, campo: "Fala" | "Tela" | "Visual", texto: string) {
  if (!texto) return;
  if (temColchetes(texto)) b.incompleto = true;
  if (campo === "Fala") b.falas.push(texto);
  else if (campo === "Tela") b.tela.push(textoDaTela(texto));
  else b.visual = b.visual ? `${b.visual} ${texto}` : texto;
}

/**
 * Termos que o reconhecimento de voz costuma errar: siglas (IA, RAG) e nomes próprios
 * no meio da frase. Usado como glossário do Whisper — nunca o texto das falas, porque
 * isso faz o Whisper inventar palavras sobre silêncio e desloca os tempos.
 */
export function vocabularioDoRoteiro(roteiro: Roteiro, max = 30): string[] {
  const termos = new Set<string>();
  const textos = roteiro.blocos.filter((b) => !b.incompleto).flatMap((b) => [...b.falas, ...b.tela]);
  for (const texto of textos) {
    const tokens = texto.split(/\s+/);
    tokens.forEach((bruto, i) => {
      const t = bruto.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (t.length < 2) return;
      // só siglas curtas (IA, RAG, SQL): palavra inteira em maiúsculas, como "SUPORTE" na tela, é só estilo
      const sigla = t.length <= 5 && /^[\p{Lu}\d]{2,}$/u.test(t) && /\p{Lu}/u.test(t);
      const inicioDeFrase = i === 0 || /[.!?…:]["”']?$/.test(tokens[i - 1]);
      const proprio = /^\p{Lu}\p{Ll}+/u.test(t) && !inicioDeFrase;
      if (sigla || proprio) termos.add(t);
    });
  }
  return [...termos].slice(0, max);
}

export function promptDoWhisper(termos: string[]): string | undefined {
  const unicos = [...new Set(termos.map((t) => t.trim()).filter(Boolean))];
  return unicos.length ? `Vídeo em português do Brasil. Termos: ${unicos.join(", ")}.` : undefined;
}

/**
 * No campo Tela o roteiro às vezes traz uma instrução antes do texto: `texto grande "SUPORTE → IA"`.
 * O que aparece na tela é só o que está entre aspas.
 */
export function textoDaTela(texto: string): string {
  const m = /^(?:texto|título|titulo)\b[^"“]*["“](.+)["”]\s*$/i.exec(texto.trim());
  return m ? m[1].trim() : texto;
}
