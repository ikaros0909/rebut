"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

interface MatchingResult {
  matchesCreated: number;
  botSubmissionsCreated: number;
  breakdown: { HUMAN_HUMAN: number; HUMAN_BOT: number; BOT_BOT: number };
  durationMs: number;
}

export function MatchingTrigger({ topicId, disabled }: { topicId: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MatchingResult | null>(null);

  function onClick() {
    if (
      !confirm(
        "매칭을 실행하시겠습니까?\n\n- 인간 입론을 페어링하고\n- 봇 입론을 생성합니다 (LLM 호출, 비용 발생)\n- topic 상태가 REBUTTING 으로 전환됩니다",
      )
    ) {
      return;
    }
    setError(null);
    setResult(null);
    startTransition(async () => {
      const res = await fetch(`/api/admin/topics/${topicId}/matchings`, { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "매칭 실행 실패");
        return;
      }
      const data = (await res.json()) as { result: MatchingResult };
      setResult(data.result);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <button
        onClick={onClick}
        disabled={pending || disabled}
        className="rounded-lg bg-white text-black font-bold px-4 py-2 text-sm hover:bg-white/90 disabled:opacity-50"
      >
        {pending ? "매칭 중... (10~30초 걸릴 수 있음)" : "매칭 시작"}
      </button>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {result && (
        <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm space-y-1">
          <p className="font-bold text-green-300">매칭 완료</p>
          <p className="text-white/80">
            {result.matchesCreated}매치 생성 (HH {result.breakdown.HUMAN_HUMAN} · HB{" "}
            {result.breakdown.HUMAN_BOT} · BB {result.breakdown.BOT_BOT})
          </p>
          <p className="text-white/60">
            봇 입론 {result.botSubmissionsCreated}개 생성 · {result.durationMs}ms
          </p>
        </div>
      )}
    </div>
  );
}
