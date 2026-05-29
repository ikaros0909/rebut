"use client";

import { useState, useTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

type Stance = "FOR" | "AGAINST" | "NEUTRAL";

const MIN_CHARS = 50;
const MAX_CHARS = 500;
const TIMER_SECONDS = 60;

export function SubmissionForm({ topicId }: { topicId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [stance, setStance] = useState<Stance | null>(null);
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

    if (!stance) {
      setError("입장(찬성/반대/중립)을 선택해주세요.");
      return;
    }
    if (content.length < MIN_CHARS) {
      setError(`${MIN_CHARS}자 이상 작성해주세요.`);
      taRef.current?.focus();
      return;
    }

    startTransition(async () => {
      const res = await fetch(`/api/topics/${topicId}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, stance }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          reason?: string;
        };
        setError(data.error ?? "제출 실패");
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
    <form onSubmit={onSubmit} className="space-y-5">
      {/* 입장 선택 */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <label className="text-sm font-bold uppercase tracking-wide text-white/70">
            내 입장
          </label>
          <span className="text-xs text-white/40">반대 입장과 매칭됩니다</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <StanceButton
            value="FOR"
            current={stance}
            onClick={setStance}
            label="✓ 찬성"
            disabled={pending}
          />
          <StanceButton
            value="AGAINST"
            current={stance}
            onClick={setStance}
            label="✗ 반대"
            disabled={pending}
          />
          <StanceButton
            value="NEUTRAL"
            current={stance}
            onClick={setStance}
            label="∼ 중립"
            disabled={pending}
          />
        </div>
        {stance === "NEUTRAL" && (
          <p className="text-xs text-white/40">중립은 어느 입장과도 매칭될 수 있습니다.</p>
        )}
      </div>

      {/* 타이머 */}
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-white/70">
          60초 안에 입론
        </h2>
        <span className={`font-mono text-sm ${timeIsLow ? "text-red-400" : "text-white/60"}`}>
          {timeLeft}s
        </span>
      </div>

      <div className="h-0.5 bg-white/10 overflow-hidden rounded">
        <div
          className={`h-full transition-all ${timeIsLow ? "bg-red-400" : "bg-white"}`}
          style={{ width: `${timerPct}%` }}
        />
      </div>

      <textarea
        ref={taRef}
        value={content}
        onChange={onChange}
        disabled={pending}
        maxLength={MAX_CHARS}
        rows={8}
        placeholder="네 입장을 짧고 강하게. 200자가 캡처되기 좋다."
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
        disabled={pending || content.length < MIN_CHARS || !stance}
        className="w-full rounded-lg bg-white text-black font-bold py-3 hover:bg-white/90 disabled:opacity-50"
      >
        {pending ? "제출 중..." : "입론 제출"}
      </button>

      <p className="text-xs text-white/40 text-center">
        제출 직후 AI 톤 검수를 거칩니다 (욕설/혐오/특정인 비방 차단).
      </p>
    </form>
  );
}

function StanceButton({
  value,
  current,
  onClick,
  label,
  disabled,
}: {
  value: Stance;
  current: Stance | null;
  onClick: (s: Stance) => void;
  label: string;
  disabled?: boolean;
}) {
  const selected = current === value;
  const colorCls = selected
    ? value === "FOR"
      ? "bg-sky-500/20 border-sky-400 text-sky-100"
      : value === "AGAINST"
        ? "bg-rose-500/20 border-rose-400 text-rose-100"
        : "bg-white/15 border-white/40 text-white"
    : "border-white/20 text-white/60 hover:bg-white/5";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onClick(value)}
      className={`rounded-lg border px-3 py-2.5 text-sm font-bold transition-colors disabled:opacity-50 ${colorCls}`}
    >
      {label}
    </button>
  );
}
