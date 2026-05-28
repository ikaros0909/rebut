"use client";

import { useState, useTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const MIN_CHARS = 50;
const MAX_CHARS = 500;
const TIMER_SECONDS = 60;

export function RebuttalForm({
  matchId,
  opponentText,
}: {
  matchId: string;
  opponentText: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [timeLeft, setTimeLeft] = useState(TIMER_SECONDS);
  const [started, setStarted] = useState(false);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!started || timeLeft <= 0) return;
    const id = setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => clearInterval(id);
  }, [started, timeLeft]);

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    if (!started) setStarted(true);
    setContent(e.target.value);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setReason(null);

    if (content.length < MIN_CHARS) {
      setError(`${MIN_CHARS}자 이상 작성해주세요.`);
      taRef.current?.focus();
      return;
    }

    startTransition(async () => {
      const res = await fetch(`/api/matches/${matchId}/rebuttals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          reason?: string;
        };
        setError(data.error ?? "반박 제출 실패");
        if (data.reason) setReason(data.reason);
        return;
      }
      router.refresh();
    });
  }

  const remaining = MAX_CHARS - content.length;
  const timerPct = (timeLeft / TIMER_SECONDS) * 100;
  const timeIsLow = timeLeft <= 10;

  return (
    <form onSubmit={onSubmit} method="post" action={`/match/${matchId}`} className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-white/70">
          60초 안에 반박
        </h2>
        <span
          className={`font-mono text-sm ${timeIsLow ? "text-red-400" : "text-white/60"}`}
        >
          {timeLeft}s
        </span>
      </div>

      <div className="h-0.5 bg-white/10 overflow-hidden rounded">
        <div
          className={`h-full transition-all ${timeIsLow ? "bg-red-400" : "bg-white"}`}
          style={{ width: `${timerPct}%` }}
        />
      </div>

      <details className="text-xs text-white/50">
        <summary className="cursor-pointer hover:text-white/80">상대 입론 다시 보기</summary>
        <p className="mt-2 p-3 border border-white/10 rounded bg-black/30 whitespace-pre-wrap">
          {opponentText}
        </p>
      </details>

      <textarea
        ref={taRef}
        value={content}
        onChange={onChange}
        disabled={pending}
        maxLength={MAX_CHARS}
        rows={8}
        placeholder="상대 논리의 약한 부분을 짚어. 200자가 캡처되기 좋다."
        className="w-full rounded-lg bg-black border border-white/20 px-3 py-3 text-base focus:outline-none focus:border-white/60 resize-none"
      />

      <div className="flex items-center justify-between text-xs">
        <span className={remaining < 0 ? "text-red-400" : "text-white/40"}>
          {remaining}자 남음 (최소 {MIN_CHARS}자)
        </span>
        {timeLeft === 0 && (
          <span className="text-red-400">시간 종료 — 그래도 제출은 가능합니다</span>
        )}
      </div>

      {error && (
        <p className="text-sm text-red-400">
          {error}
          {reason && <span className="block mt-1 text-white/60">사유: {reason}</span>}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || content.length < MIN_CHARS}
        className="w-full rounded-lg bg-white text-black font-bold py-3 hover:bg-white/90 disabled:opacity-50"
      >
        {pending ? "제출 중..." : "반박 제출"}
      </button>

      <p className="text-xs text-white/40 text-center">
        제출 직후 AI 톤 검수를 거칩니다.
      </p>
    </form>
  );
}
