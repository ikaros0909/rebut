"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SettingListItem } from "@/lib/settings/service";

export function SettingsTable({ items }: { items: SettingListItem[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <SettingRow key={item.key} item={item} />
      ))}
    </ul>
  );
}

function SettingRow({ item }: { item: SettingListItem }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.isSecret ? "" : (item.value ?? ""));
  const [error, setError] = useState<string | null>(null);

  function submit(value: string) {
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: item.key, value }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "저장 실패");
        return;
      }
      setEditing(false);
      setDraft(item.isSecret ? "" : value);
      router.refresh();
    });
  }

  return (
    <li className="rounded-2xl border border-white/15 bg-white/5 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold">{item.label}</span>
            <code className="text-[10px] bg-white/10 rounded px-1.5 py-0.5 text-white/70">
              {item.key}
            </code>
            {item.isSecret && (
              <span className="text-[10px] bg-amber-500/15 border border-amber-400/30 text-amber-300 rounded px-1.5 py-0.5">
                🔒 비밀
              </span>
            )}
            {item.restartRequired && (
              <span className="text-[10px] bg-blue-500/15 border border-blue-400/30 text-blue-300 rounded px-1.5 py-0.5">
                재시작 필요
              </span>
            )}
            {item.fromEnvFallback && (
              <span className="text-[10px] bg-white/10 border border-white/20 text-white/60 rounded px-1.5 py-0.5">
                .env fallback
              </span>
            )}
          </div>
          <p className="text-xs text-white/60 mt-1">{item.description}</p>
        </div>
      </div>

      <div className="text-sm">
        {!editing ? (
          <div className="flex items-center justify-between gap-3">
            <div className="font-mono text-white/80 truncate">
              {item.isSecret ? (
                item.preview ? (
                  <span>
                    <span className="text-white/50">value: </span>
                    {item.preview}
                  </span>
                ) : (
                  <span className="text-white/40">— 미설정 —</span>
                )
              ) : item.value ? (
                <span>
                  <span className="text-white/50">value: </span>
                  {item.value}
                </span>
              ) : (
                <span className="text-white/40">— 미설정 —</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setError(null);
                setDraft(item.isSecret ? "" : (item.value ?? ""));
              }}
              className="rounded-lg border border-white/20 px-3 py-1.5 text-xs hover:bg-white/10"
            >
              {item.hasDbValue || item.value ? "수정" : "설정"}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(draft);
            }}
            className="space-y-2"
          >
            <input
              type={item.isSecret ? "password" : "text"}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                item.isSecret
                  ? item.preview
                    ? `${item.preview} (수정하려면 새 값 입력)`
                    : (item.placeholder ?? "")
                  : (item.placeholder ?? "")
              }
              autoComplete="off"
              disabled={pending}
              className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm font-mono focus:outline-none focus:border-white/60"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={pending}
                className="rounded-lg bg-white text-black font-bold px-3 py-1.5 text-xs hover:bg-white/90 disabled:opacity-50"
              >
                {pending ? "저장 중..." : "저장"}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setEditing(false);
                  setError(null);
                  setDraft(item.isSecret ? "" : (item.value ?? ""));
                }}
                className="rounded-lg border border-white/20 px-3 py-1.5 text-xs hover:bg-white/10 disabled:opacity-50"
              >
                취소
              </button>
              {(item.hasDbValue || item.value) && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`"${item.label}" 값을 비웁니다. (.env fallback 이 있으면 그쪽이 사용됨)`)) {
                      submit("");
                    }
                  }}
                  className="ml-auto rounded-lg border border-red-500/40 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                >
                  비우기
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {item.updatedAt && (
        <p className="text-[10px] text-white/40">
          마지막 변경: {new Date(item.updatedAt).toLocaleString("ko-KR")}
          {item.updatedBy ? ` · ${item.updatedBy}` : ""}
        </p>
      )}
    </li>
  );
}
