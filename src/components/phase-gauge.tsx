import { getPhaseIndex } from "@/lib/time";

const PHASES = [
  { label: "입론", short: "입론 수집" },
  { label: "반박", short: "반박 작성" },
  { label: "평가", short: "시민 평가" },
  { label: "종료", short: "정체 공개" },
] as const;

/**
 * 주제 라이프사이클 4단계 게이지. 현재 단계 강조.
 */
export function PhaseGauge({
  status,
  size = "sm",
}: {
  status: string;
  size?: "sm" | "md";
}) {
  const current = getPhaseIndex(status);
  const isMd = size === "md";

  return (
    <div className={`flex items-center gap-1 ${isMd ? "text-sm" : "text-[11px]"}`}>
      {PHASES.map((p, i) => {
        const isCurrent = i === current;
        const isPast = i < current;
        const cls = isCurrent
          ? "text-white font-bold"
          : isPast
            ? "text-white/50"
            : "text-white/25";
        return (
          <span key={p.label} className="flex items-center gap-1">
            {i > 0 && (
              <span className={i <= current ? "text-white/40" : "text-white/15"}>›</span>
            )}
            <span className={cls}>
              {isCurrent && <span className="text-rose-400">▶ </span>}
              {p.label}
            </span>
          </span>
        );
      })}
    </div>
  );
}
