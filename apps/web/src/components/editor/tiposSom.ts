export interface SomCue { id: string; tempo: number; volumeDb: number; nome: string; url: string; motivo?: string }
export interface SomCatalogo { valor: string; nome: string; descricao?: string; url: string; grupo: "gerado" | "biblioteca" }
export interface DadosSons {
  cues: SomCue[];
  catalogo: SomCatalogo[];
  /** os efeitos mudaram e ainda não estão no vídeo mostrado */
  pendente: boolean;
  /** o vídeo mostrado ainda não tem efeitos: dá para ouvi-los ao reproduzir */
  aoVivo: boolean;
}
export const volumeLinear = (db: number) => Math.min(1, Math.max(0, 10 ** (db / 20)));
