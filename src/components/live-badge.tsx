interface Props {
  label?: string;
  color?: "rose" | "amber" | "emerald";
}

export function LiveBadge({ label = "LIVE", color = "rose" }: Props) {
  const colors = {
    rose: { dot: "bg-rose-400", text: "text-rose-300", bg: "bg-rose-500/10 border-rose-500/30" },
    amber: { dot: "bg-amber-400", text: "text-amber-300", bg: "bg-amber-500/10 border-amber-500/30" },
    emerald: { dot: "bg-emerald-400", text: "text-emerald-300", bg: "bg-emerald-500/10 border-emerald-500/30" },
  }[color];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider border ${colors.bg} ${colors.text}`}
    >
      <span className={`relative inline-flex h-2 w-2 rounded-full ${colors.dot}`}>
        <span className={`absolute inline-flex h-full w-full rounded-full ${colors.dot} opacity-75 animate-ping`} />
      </span>
      {label}
    </span>
  );
}
