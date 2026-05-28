"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

function todayISO(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); // local date in yyyy-mm-dd
  return d.toISOString().slice(0, 10);
}

export function CreateTopicForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const form = e.currentTarget;
    const data = new FormData(form);
    const body = {
      title: String(data.get("title") ?? "").trim(),
      description: String(data.get("description") ?? "").trim(),
      scheduledDate: String(data.get("scheduledDate") ?? ""),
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
      form.reset();
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="border border-white/15 rounded-2xl p-5 bg-white/5 space-y-4">
      <h2 className="text-sm font-bold text-white/70 uppercase tracking-wide">새 주제 등록</h2>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">주제 (질문 형식 권장)</span>
        <input
          name="title"
          required
          minLength={5}
          maxLength={80}
          disabled={pending}
          placeholder="예: 스마트폰은 학생에게 해로운가"
          className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">설명 (선택)</span>
        <textarea
          name="description"
          maxLength={500}
          rows={2}
          disabled={pending}
          placeholder="배경, 주의 포인트, 진행 메모 등"
          className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60 resize-none"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">진행 날짜</span>
        <input
          name="scheduledDate"
          type="date"
          required
          defaultValue={todayISO()}
          disabled={pending}
          className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60"
        />
      </label>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {success && <p className="text-sm text-green-400">{success}</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-white text-black font-bold px-4 py-2 text-sm hover:bg-white/90 disabled:opacity-50"
      >
        {pending ? "등록 중..." : "주제 등록"}
      </button>
    </form>
  );
}
