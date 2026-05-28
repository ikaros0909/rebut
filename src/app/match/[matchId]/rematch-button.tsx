"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

interface Props {
  matchId: string;
  /** 이미 도전한 적 있으면 버튼 비활성 */
  alreadyRequested: boolean;
}

export function RematchButton({ matchId, alreadyRequested }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [opponentType, setOpponentType] = useState<string | null>(null);

  function onClick() {
    if (!confirm("이 상대에게 복수전을 신청하시겠습니까?\n다음 매치에서 같은 상대와 우선 페어링됩니다.")) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await fetch(`/api/matches/${matchId}/rematch`, { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "도전 실패");
        return;
      }
      const data = (await res.json()) as { opponentType?: string };
      setOpponentType(data.opponentType ?? null);
      router.refresh();
    });
  }

  if (alreadyRequested) {
    return (
      <div className="rounded-lg border border-white/20 bg-white/5 px-4 py-3 text-center text-sm text-white/70">
        🥊 도전장 보냄 — 다음 매치에서 같은 상대와 우선 페어링됩니다.
      </div>
    );
  }

  if (opponentType) {
    return (
      <div className="rounded-lg border border-green-500/40 bg-green-500/10 px-4 py-3 text-center text-sm text-green-300">
        🥊 도전장 전송 완료 ({opponentType === "BOT" ? "같은 봇" : "같은 사용자"} 우선 페어링).
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        onClick={onClick}
        disabled={pending}
        className="w-full rounded-lg border-2 border-rose-500/60 bg-rose-500/10 px-4 py-3 text-base font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
      >
        {pending ? "도전 중..." : "🥊 복수전 신청"}
      </button>
      {error && <p className="text-sm text-red-400 text-center">{error}</p>}
    </div>
  );
}
