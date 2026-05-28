"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

const MIN_WATCH_SEC = 50;

export function VoteForm({ matchId }: { matchId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [watchSec, setWatchSec] = useState(0);
  const [choice, setChoice] = useState<"BLUE" | "RED" | null>(null);
  const [blueGuess, setBlueGuess] = useState<"AI" | "HUMAN" | null>(null);
  const [redGuess, setRedGuess] = useState<"AI" | "HUMAN" | null>(null);
  const [comment, setComment] = useState("");
  const startedAt = useRef<number>(0);

  useEffect(() => {
    startedAt.current = Date.now();
    const id = setInterval(() => {
      setWatchSec(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const canVote = watchSec >= MIN_WATCH_SEC && choice !== null;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!choice) {
      setError("청 또는 홍을 선택하세요.");
      return;
    }

    const payload = {
      choice,
      watchTimeMs: Date.now() - startedAt.current,
      guessedBlueIsAi: blueGuess === null ? null : blueGuess === "AI",
      guessedRedIsAi: redGuess === null ? null : redGuess === "AI",
      comment: comment.trim() || undefined,
    };

    startTransition(async () => {
      const res = await fetch(`/api/matches/${matchId}/votes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "투표 실패");
        return;
      }
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="border border-white/15 rounded-2xl p-5 bg-white/5 space-y-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold text-white/70 uppercase tracking-wide">시민 평가</h2>
        <span className={`text-xs font-mono ${watchSec >= MIN_WATCH_SEC ? "text-green-400" : "text-white/40"}`}>
          시청 {watchSec}s / {MIN_WATCH_SEC}s
        </span>
      </div>

      <div>
        <p className="text-sm text-white/70 mb-2">누가 더 잘했나?</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setChoice("BLUE")}
            className={`rounded-lg py-3 font-bold border transition-colors ${
              choice === "BLUE"
                ? "bg-sky-500 text-white border-sky-400"
                : "border-white/20 text-white/70 hover:bg-white/10"
            }`}
          >
            청코너
          </button>
          <button
            type="button"
            onClick={() => setChoice("RED")}
            className={`rounded-lg py-3 font-bold border transition-colors ${
              choice === "RED"
                ? "bg-rose-500 text-white border-rose-400"
                : "border-white/20 text-white/70 hover:bg-white/10"
            }`}
          >
            홍코너
          </button>
        </div>
      </div>

      <div>
        <p className="text-sm text-white/70 mb-2">정체 추측 (튜링 직감) — 선택</p>
        <div className="space-y-2">
          <GuessRow label="청코너" value={blueGuess} onChange={setBlueGuess} />
          <GuessRow label="홍코너" value={redGuess} onChange={setRedGuess} />
        </div>
        <p className="text-xs text-white/40 mt-1">맞히면 정체 식별 정확도가 올라갑니다.</p>
      </div>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">한 마디 (선택)</span>
        <input
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={200}
          disabled={pending}
          placeholder="짧은 코멘트 (200자)"
          className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60"
        />
      </label>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <button
        type="submit"
        disabled={pending || !canVote}
        className="w-full rounded-lg bg-white text-black font-bold py-3 hover:bg-white/90 disabled:opacity-40"
      >
        {pending
          ? "제출 중..."
          : !choice
            ? "측 선택 필요"
            : watchSec < MIN_WATCH_SEC
              ? `${MIN_WATCH_SEC - watchSec}초 더 시청`
              : "투표 제출"}
      </button>
    </form>
  );
}

function GuessRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: "AI" | "HUMAN" | null;
  onChange: (v: "AI" | "HUMAN" | null) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-white/80 w-16">{label}</span>
      <button
        type="button"
        onClick={() => onChange(value === "AI" ? null : "AI")}
        className={`flex-1 rounded py-1.5 text-sm border ${
          value === "AI" ? "bg-white/15 border-white/40" : "border-white/15 text-white/50 hover:bg-white/5"
        }`}
      >
        🤖 AI
      </button>
      <button
        type="button"
        onClick={() => onChange(value === "HUMAN" ? null : "HUMAN")}
        className={`flex-1 rounded py-1.5 text-sm border ${
          value === "HUMAN" ? "bg-white/15 border-white/40" : "border-white/15 text-white/50 hover:bg-white/5"
        }`}
      >
        👤 사람
      </button>
    </div>
  );
}
