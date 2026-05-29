import Link from "next/link";
import type { AiVerdict } from "@/lib/ai/judge";
import { identityLabel, type IdentitySide } from "@/lib/identity";
import { HiddenIdentity } from "@/components/hidden-identity";

export interface MatchCardData {
  id: string;
  status: string;
  aiVerdict: unknown;
  blueVoteCount: number;
  redVoteCount: number;
  revealedAt: Date | null;
  blueSubmission: IdentitySide;
  redSubmission: IdentitySide;
  /** 현재 사용자의 vote (없으면 미투표 / 비로그인 / 본인 매치) */
  votes?: Array<{ choice: "BLUE" | "RED" }>;
  /** 본인이 참여한 매치인지 (반박/관전 분기용) */
  isMine?: boolean;
}

/**
 * 매치 미니 카드 — /feed, /topic/[id], 홈 등 매치 목록에서 사용.
 *
 * 표시 정보:
 *  - 청·홍 정체 (CLOSED 면 노출, 그 외 "🎭 정체 숨김")
 *  - 결과 라벨 (청 승/홍 승/DRAW/상태)
 *  - 시민 표 수
 *  - 🔥 논란 배지 (AI vs 시민 불일치)
 *  - 내 투표 상태:
 *      - 미투표 (VOTING): amber "🗳 평가하기"
 *      - 미투표 (CLOSED): 회색 "미평가"
 *      - 투표 (청/홍): 색 점 + 라벨
 *  - 내 선택 vs 시민/AI 비교 (CLOSED + 투표 시):
 *      - 일치 = ✓ 동의
 *      - 불일치 = 다른 의견
 */
export function MatchMiniCard({ match }: { match: MatchCardData }) {
  const v = match.aiVerdict as AiVerdict | null;
  const isRevealed = !!match.revealedAt;
  const isClosed = match.status === "CLOSED";
  const blueId = isRevealed ? identityLabel(match.blueSubmission) : null;
  const redId = isRevealed ? identityLabel(match.redSubmission) : null;
  const totalVotes = match.blueVoteCount + match.redVoteCount;
  const civicWinner: "BLUE" | "RED" | "DRAW" | null =
    totalVotes === 0
      ? null
      : match.blueVoteCount === match.redVoteCount
        ? "DRAW"
        : match.blueVoteCount > match.redVoteCount
          ? "BLUE"
          : "RED";
  const disagreement = v && civicWinner && v.winner !== civicWinner;
  const myChoice = match.votes?.[0]?.choice ?? null;

  return (
    <Link
      href={`/match/${match.id}`}
      className="block border border-white/10 rounded-xl p-3 bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/20 transition-all text-sm"
    >
      {/* 청 vs 홍 정체 */}
      <div className="flex items-center gap-2 font-bold">
        <span
          className={`flex-1 truncate text-right ${
            v?.winner === "BLUE" ? "text-sky-300" : "text-sky-400/60"
          }`}
        >
          {blueId ?? <HiddenIdentity />}
        </span>
        <span className="text-white/30 text-xs">vs</span>
        <span
          className={`flex-1 truncate ${v?.winner === "RED" ? "text-rose-300" : "text-rose-400/60"}`}
        >
          {redId ?? <HiddenIdentity />}
        </span>
      </div>

      {/* 결과 + 표 + 논란 배지 */}
      <div className="mt-2 flex items-center justify-between text-xs text-white/40">
        <span>
          {v
            ? v.winner === "DRAW"
              ? "DRAW"
              : v.winner === "BLUE"
                ? "청 승"
                : "홍 승"
            : match.status}
        </span>
        <span>표 {totalVotes}</span>
        {disagreement && (
          <span className="rounded bg-yellow-500/15 border border-yellow-500/30 px-1 py-0.5 text-yellow-300 text-[10px] font-bold">
            🔥
          </span>
        )}
      </div>

      {/* oneLiner */}
      {v?.oneLiner && isRevealed && (
        <p className="mt-2 text-xs text-white/60 line-clamp-1 italic">
          &ldquo;{v.oneLiner}&rdquo;
        </p>
      )}

      {/* 내 투표 / 비교 strip */}
      <VoteStrip
        match={match}
        verdict={v}
        myChoice={myChoice}
        civicWinner={civicWinner}
        isClosed={isClosed}
        totalVotes={totalVotes}
      />
    </Link>
  );
}

function VoteStrip({
  match,
  verdict,
  myChoice,
  civicWinner,
  isClosed,
  totalVotes,
}: {
  match: MatchCardData;
  verdict: AiVerdict | null;
  myChoice: "BLUE" | "RED" | null;
  civicWinner: "BLUE" | "RED" | "DRAW" | null;
  isClosed: boolean;
  totalVotes: number;
}) {
  // 본인 매치는 투표 못 함 — 별도 라벨
  if (match.isMine) {
    return (
      <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-2 text-[11px]">
        <span className="text-white/40">본인 참여 매치 — 평가 불가</span>
      </div>
    );
  }

  // 미투표
  if (!myChoice) {
    const label = isClosed ? "미평가 (종료)" : "🗳 평가하기";
    const cls = isClosed
      ? "text-white/30"
      : "text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-1.5 py-0.5";
    return (
      <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-2 text-[11px]">
        <span className={cls}>{label}</span>
      </div>
    );
  }

  // 투표함 — 내 선택 표시
  const myDot = myChoice === "BLUE" ? "bg-sky-400" : "bg-rose-400";
  const myColor = myChoice === "BLUE" ? "text-sky-300" : "text-rose-300";

  // VOTING 중 (정체 미공개) — 시민/AI 결과 비교 자제 (스포일러)
  // 단, 시민 표 수가 있고 본인 표가 포함됐다는 표시는 OK
  if (!isClosed) {
    return (
      <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-2 text-[11px]">
        <span className={`inline-flex items-center gap-1 ${myColor}`}>
          <span className={`inline-block h-1.5 w-1.5 rounded-full ${myDot}`} />
          내 표: {myChoice === "BLUE" ? "청" : "홍"}
        </span>
        <span className="text-white/30">·</span>
        <span className="text-white/40">현재 표 {totalVotes}</span>
      </div>
    );
  }

  // CLOSED — 내 선택 vs 시민 vs AI 비교
  const agreeWithCivic = civicWinner === myChoice;
  const agreeWithAi = verdict?.winner === myChoice;

  return (
    <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-2 flex-wrap text-[11px]">
      <span className={`inline-flex items-center gap-1 font-medium ${myColor}`}>
        <span className={`inline-block h-1.5 w-1.5 rounded-full ${myDot}`} />
        내 표: {myChoice === "BLUE" ? "청" : "홍"}
      </span>
      {totalVotes > 0 && (
        <Cmp
          label="시민"
          agree={agreeWithCivic}
          // 시민이 무승부면 비교 모호 — 그냥 "동률"
          forceLabel={civicWinner === "DRAW" ? "동률" : undefined}
        />
      )}
      {verdict && (
        <Cmp
          label="AI"
          agree={agreeWithAi}
          forceLabel={verdict.winner === "DRAW" ? "DRAW" : undefined}
        />
      )}
    </div>
  );
}

function Cmp({
  label,
  agree,
  forceLabel,
}: {
  label: string;
  agree: boolean;
  forceLabel?: string;
}) {
  if (forceLabel) {
    return <span className="text-white/40">{label}: {forceLabel}</span>;
  }
  const cls = agree
    ? "text-emerald-300 bg-emerald-500/10 border border-emerald-500/30"
    : "text-rose-300 bg-rose-500/10 border border-rose-500/30";
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${cls}`}>
      {agree ? "✓" : "✗"} {label} {agree ? "동의" : "다름"}
    </span>
  );
}
