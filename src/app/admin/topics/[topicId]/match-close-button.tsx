"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function MatchCloseButton({ matchId, status }: { matchId: string; status: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (status !== "VOTING") return null;

  function onClick() {
    if (!confirm("이 매치를 종료하고 정체를 공개하시겠습니까?")) return;
    setError(null);
    startTransition(async () => {
      const res = await fetch(`/api/admin/matches/${matchId}/close`, { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "종료 실패");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        onClick={onClick}
        disabled={pending}
        className="text-xs rounded bg-white/10 px-2 py-1 hover:bg-white/20 disabled:opacity-50"
      >
        {pending ? "종료 중..." : "🎭 정체 공개 (CLOSE)"}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  );
}
