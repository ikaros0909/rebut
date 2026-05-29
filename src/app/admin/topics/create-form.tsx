"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

function todayISO(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export function CreateTopicForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [suggesting, startSuggest] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledDate, setScheduledDate] = useState(todayISO());

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const body = {
      title: title.trim(),
      description: description.trim(),
      scheduledDate,
    };

    startTransition(async () => {
      const res = await fetch("/api/admin/topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "주제 등록 실패");
        return;
      }
      setSuccess(`"${body.title}" 등록 완료`);
      setTitle("");
      setDescription("");
      router.refresh();
    });
  }

  function onSuggest() {
    setError(null);
    setSuccess(null);
    startSuggest(async () => {
      const res = await fetch("/api/admin/topics/suggest", { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "추천 실패");
        return;
      }
      const data = (await res.json()) as {
        suggestion: { title: string; description: string };
      };
      setTitle(data.suggestion.title);
      setDescription(data.suggestion.description);
    });
  }

  const disabled = pending || suggesting;

  return (
    <form
      onSubmit={onSubmit}
      className="border border-white/15 rounded-2xl p-5 bg-white/5 space-y-4"
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold text-white/70 uppercase tracking-wide">새 주제 등록</h2>
        <button
          type="button"
          onClick={onSuggest}
          disabled={disabled}
          className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-400/20 disabled:opacity-50"
        >
          {suggesting ? "AI 추천 받는 중..." : "✨ AI 추천 받기"}
        </button>
      </div>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">주제 (질문 형식 권장)</span>
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={5}
          maxLength={80}
          disabled={disabled}
          placeholder="예: 스마트폰은 학생에게 해로운가"
          className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">설명 (선택)</span>
        <textarea
          name="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={2}
          disabled={disabled}
          placeholder="배경, 주의 포인트, 진행 메모 등"
          className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60 resize-none"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">진행 날짜</span>
        <input
          name="scheduledDate"
          type="date"
          value={scheduledDate}
          onChange={(e) => setScheduledDate(e.target.value)}
          required
          disabled={disabled}
          className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60"
        />
      </label>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {success && <p className="text-sm text-green-400">{success}</p>}

      <button
        type="submit"
        disabled={disabled || !title.trim()}
        className="rounded-lg bg-white text-black font-bold px-4 py-2 text-sm hover:bg-white/90 disabled:opacity-50"
      >
        {pending ? "등록 중..." : "주제 등록"}
      </button>
    </form>
  );
}
