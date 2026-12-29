import { existsSync } from "node:fs";
import { paths } from "@/lib/workspace";
import { statusRender } from "@/lib/render";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug) || !existsSync(paths().manifesto(slug))) return new Response("não encontrado", { status: 404 });
  return Response.json(statusRender(slug));
}
