"use client";

import { useState } from "react";

interface Props {
  matchId: string;
  text: string; // 트윗 본문 베이스
}

export function ShareButtons({ matchId, text }: Props) {
  const [copied, setCopied] = useState(false);

  // 매치 페이지 풀 URL (절대주소). 서버사이드에선 origin 알 수 없으므로 클라이언트에서 계산.
  function pageUrl(): string {
    if (typeof window === "undefined") return `/match/${matchId}`;
    return `${window.location.origin}/match/${matchId}`;
  }

  function cardUrl(): string {
    if (typeof window === "undefined") return `/api/og/match/${matchId}`;
    return `${window.location.origin}/api/og/match/${matchId}`;
  }

  function onTweet() {
    const url = pageUrl();
    const params = new URLSearchParams({
      text: `${text} #REBUT #튜링아레나`,
      url,
    });
    window.open(`https://twitter.com/intent/tweet?${params.toString()}`, "_blank", "noopener,noreferrer");
  }

  async function onCopyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 클립보드 권한 없으면 URL 표시
      window.prompt("이 링크를 복사하세요:", pageUrl());
    }
  }

  return (
    <div className="flex flex-wrap gap-2 justify-center">
      <button
        onClick={onTweet}
        className="rounded-lg border border-white/30 px-4 py-2 text-sm font-bold hover:bg-white/10"
      >
        𝕏 트위터 공유
      </button>
      <button
        onClick={onCopyLink}
        className="rounded-lg border border-white/30 px-4 py-2 text-sm font-bold hover:bg-white/10"
      >
        {copied ? "✓ 복사됨" : "🔗 링크 복사"}
      </button>
      <a
        href={cardUrl()}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg border border-white/30 px-4 py-2 text-sm font-bold hover:bg-white/10"
      >
        🖼 결과 카드
      </a>
    </div>
  );
}
