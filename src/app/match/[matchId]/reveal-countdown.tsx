"use client";

import { useEffect, useState } from "react";
import { Countdown } from "@/components/countdown";

/**
 * VOTING 단계의 본인 매치 표시.
 *
 * - 카운트다운이 0 에 도달하기 전: 시민 평가가 끝나는 시각까지 시각화 (폴링 없음).
 * - 0 도달 후: 10초마다 status 폴링 → CLOSED 로 바뀌면 페이지 reload.
 *
 * JudgingWatcher 와 분리한 이유: 스피너+점점점은 "곧 끝남" 인상을 주는데
 * VOTING 은 22시간짜리 단계라 카운트다운이 정확한 시각적 신호.
 */
export function RevealCountdown({
  matchId,
  revealAtIso,
  currentStatus,
}: {
  matchId: string;
  revealAtIso: string;
  currentStatus: string;
}) {
  const [reached, setReached] = useState(false);

  useEffect(() => {
    const target = new Date(revealAtIso).getTime();
    const tick = () => {
      if (Date.now() >= target) setReached(true);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [revealAtIso]);

  useEffect(() => {
    if (!reached) return;
    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(`/api/matches/${matchId}/status`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { status: string };
        if (data.status !== currentStatus) {
          window.location.reload();
        }
      } catch {
        /* 네트워크 일시 오류는 무시 */
      }
    };
    poll();
    const id = setInterval(poll, 10000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [reached, matchId, currentStatus]);

  return (
    <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-5 space-y-3 text-center">
      <p className="text-xs uppercase tracking-wider text-white/40">
        본인 매치 · 시민 평가 중
      </p>
      {reached ? (
        <>
          <p className="text-base text-white/80">
            평가 기간 종료. 정체 공개 처리 중...
          </p>
          <p className="text-xs text-white/50">결과는 자동으로 표시됩니다.</p>
        </>
      ) : (
        <>
          <div>
            <p className="text-sm text-white/70 mb-2">정체 공개까지</p>
            <Countdown
              targetIso={revealAtIso}
              className="text-3xl font-black"
            />
          </div>
          <p className="text-xs text-white/50 leading-relaxed">
            시민 평가가 끝나면 청·홍 정체가 일괄 공개됩니다. 본인 매치는 평가에
            참여할 수 없어요.
          </p>
        </>
      )}
    </div>
  );
}
