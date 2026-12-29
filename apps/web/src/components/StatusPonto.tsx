const COR: Record<string, string> = {
  concluida: "bg-emerald-400",
  em_andamento: "bg-amber-400 animate-pulse",
  erro: "bg-red-500",
  pendente: "bg-zinc-600",
};

export function StatusPonto({ status }: { status: string }) {
  return <span title={status} className={`inline-block size-2.5 rounded-full ${COR[status] ?? COR.pendente}`} />;
}
