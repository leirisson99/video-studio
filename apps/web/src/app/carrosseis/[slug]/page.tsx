import { notFound } from "next/navigation";
import { lerCarrossel, lerEstilo } from "@videos-studio/core";
import { EditorCarrossel } from "@/components/carrossel/EditorCarrossel";
import { listarPasta } from "@/lib/biblioteca";
import { RAIZ } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function Pagina({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let c;
  try {
    c = lerCarrossel(slug, RAIZ);
  } catch {
    notFound();
  }
  const imagens = listarPasta("imagens").filter((i) => i.tipo === "imagem").map((i) => i.caminho);
  return <EditorCarrossel inicial={c} imagens={imagens} cores={{ cores: lerEstilo(RAIZ).cores }} />;
}
