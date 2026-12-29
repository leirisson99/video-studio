import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { listarBrutos, lerMeta, chaveDoItem, type MetaItem } from "@videos-studio/core";
import { RAIZ } from "./workspace";
import { listarEpisodios, paths } from "./workspace";

export const PASTAS = [
  { id: "bruto", rotulo: "Brutos", ajuda: "Gravações originais. O sistema nunca altera estes arquivos." },
  { id: "broll", rotulo: "B-roll", ajuda: "Vídeos e prints que você fornece, por episódio." },
  { id: "referencias", rotulo: "Referências", ajuda: "Reels e vídeos que servem de inspiração." },
  { id: "imagens", rotulo: "Imagens", ajuda: "Fotos, logos e capas." },
  { id: "sons", rotulo: "Sons", ajuda: "Efeitos sonoros seus (mp3, wav, ogg, m4a). Os efeitos gerados no computador aparecem direto no editor." },
] as const;

export interface Item {
  nome: string;
  caminho: string; // relativo à pasta
  tipo: "video" | "imagem" | "audio" | "outro";
  tamanho: number;
  modificado: string;
}

const VIDEO = new Set([".mp4", ".mov", ".webm", ".mkv"]);
const AUDIO = new Set([".mp3", ".wav", ".ogg", ".m4a"]);
const IMAGEM = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

export function listarPasta(id: string): Item[] {
  const base = join(paths().raiz, id);
  if (!existsSync(base)) return [];
  const itens: Item[] = [];
  const andar = (dir: string) => {
    for (const nome of readdirSync(dir)) {
      if (nome.startsWith(".")) continue;
      const p = join(dir, nome);
      const st = statSync(p);
      if (st.isDirectory()) andar(p);
      else {
        const ext = extname(nome).toLowerCase();
        itens.push({
          nome,
          caminho: relative(base, p).split("\\").join("/"),
          tipo: VIDEO.has(ext) ? "video" : IMAGEM.has(ext) ? "imagem" : AUDIO.has(ext) ? "audio" : "outro",
          tamanho: st.size,
          modificado: st.mtime.toISOString(),
        });
      }
    }
  };
  andar(base);
  return itens.sort((a, b) => b.modificado.localeCompare(a.modificado));
}

export const tamanhoLegivel = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.ceil(b / 1e3)} KB`);

export interface BrutosDoEpisodio {
  slug: string;
  titulo?: string;
  pasta?: string;
  itens: (Item & { absoluto: string })[];
  ausente: boolean;
}

/** Brutos que cada episódio aponta (arquivo ou pasta de takes), mesmo fora de workspace/. Só leitura. */
export function brutosDosEpisodios(): BrutosDoEpisodio[] {
  return listarEpisodios()
    .filter((ep) => ep.bruto)
    .map((ep) => {
      const ausente = !existsSync(ep.bruto!);
      const itens = ausente
        ? []
        : listarBrutos(ep.bruto!).map((absoluto) => {
            const st = statSync(absoluto);
            const ext = extname(absoluto).toLowerCase();
            return { absoluto, nome: basename(absoluto), caminho: basename(absoluto), tipo: VIDEO.has(ext) ? ("video" as const) : IMAGEM.has(ext) ? ("imagem" as const) : ("outro" as const), tamanho: st.size, modificado: st.mtime.toISOString() };
          });
      return { slug: ep.slug, titulo: ep.titulo, pasta: ep.bruto, itens, ausente };
    });
}

export interface ItemComNotas extends Item {
  pasta: string;
  meta: MetaItem;
}

const SEM_NOTAS: MetaItem = { titulo: "", notas: "", tags: [], fonte: "" };

/** Arquivos de uma pasta com as anotações (título, notas, tags) de cada um. */
export function itensComNotas(pasta: string): ItemComNotas[] {
  const meta = lerMeta(RAIZ).itens;
  return listarPasta(pasta).map((i) => ({ ...i, pasta, meta: meta[chaveDoItem(pasta, i.caminho)] ?? SEM_NOTAS }));
}
