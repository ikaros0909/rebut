"use client";

import { useEffect, useState } from "react";

/**
 * 매치가 진행 중 (REBUTTING/JUDGING/VOTING) 일 때 표시되는 라이브 인디케이터.
 *
 * 동작:
 *  - 회전 스피너 + "..." 깜빡임 시각으로 진행 중 표시
 *  - intervalMs 마다 /api/matches/[matchId]/status 폴링
 *  - status 가 currentStatus 와 달라지면 window.location.reload() (hard reload)
 *    → RSC stale 캐시 우회. 약간의 깜빡임 있지만 결과가 확실히 갱신됨.
 */
export function JudgingWatcher({
  matchId,
  currentStatus,
  label = "심판 채점 중",
  intervalMs = 3000,
}: {
  matchId: string;
  currentStatus: string;
  label?: string;
  intervalMs?: number;
}) {
  const [dots, setDots] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      if (cancelled) return;
      try {
        const res = await fetch(`/api/matches/${matchId}/status`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { status: string; revealedAt: string | null };
        if (data.status !== currentStatus) {
          // 상태 변경 감지 → 페이지 hard reload (RSC stale 우회)
          window.location.reload();
        }
      } catch {
        // 네트워크 일시 오류는 무시
      }
    }

    const pollId = setInterval(poll, intervalMs);
    // 점점점 애니메이션 (500ms 마다 . / .. / ...)
    const dotsId = setInterval(() => {
      setDots((d) => (d.length >= 3 ? "" : d + "."));
    }, 500);
    return () => {
      cancelled = true;
      clearInterval(pollId);
      clearInterval(dotsId);
    };
  }, [matchId, currentStatus, intervalMs]);

  return (
    <div className="flex flex-col items-center gap-3 py-6">
      <Spinner />
      <p className="text-sm text-white/80 font-medium tabular-nums">
        {label}
        <span className="inline-block min-w-[1.5em] text-left">{dots}</span>
      </p>
      <p className="text-xs text-white/40">결과는 자동으로 업데이트됩니다.</p>
    </div>
  );
}

function Spinner() {
  return (
    <svg
      className="animate-spin h-8 w-8 text-white/70"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-label="진행 중"
    >
      <circle
        className="opacity-20"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        className="opacity-80"
        fill="currentColor"
        d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4z"
      />
    </svg>
  );
}
