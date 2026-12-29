"use client";
import { FORMATOS, htmlSlide, type Carrossel, type OpcoesHtml } from "@videos-studio/core/carrossel";

export const opcoesWeb = (cores: OpcoesHtml["estilo"]): OpcoesHtml => ({
  fonte800: "/api/fonte/montserrat-latin-800-normal.woff2",
  fonte800Ext: "/api/fonte/montserrat-latin-ext-800-normal.woff2",
  urlDaImagem: (rel) => `/api/biblioteca/imagens/${rel.split("/").map(encodeURIComponent).join("/")}`,
  estilo: cores,
});

/** O mesmo HTML que o exportador usa, em um iframe reduzido: o que você vê é o que sai. */
export function PreviaSlide({ c, indice, largura, opcoes, destaque }: { c: Carrossel; indice: number; largura: number; opcoes: OpcoesHtml; destaque?: boolean }) {
  const { largura: w, altura: h } = FORMATOS[c.formato];
  const escala = largura / w;
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-lg bg-black ${destaque ? "ring-2 ring-destaque" : "ring-1 ring-borda"}`} style={{ width: largura, height: h * escala }}>
      <iframe
        title={`Slide ${indice + 1}`}
        srcDoc={htmlSlide(c, indice, opcoes)}
        sandbox=""
        tabIndex={-1}
        className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
        style={{ width: w, height: h, transform: `scale(${escala})` }}
      />
    </div>
  );
}
