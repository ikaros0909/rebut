import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";
import { SIDE_INCLUDE } from "@/lib/identity";
import { PhaseGauge } from "@/components/phase-gauge";
import { Countdown } from "@/components/countdown";
import { getNextPhaseAt } from "@/lib/time";
import { MatchMiniCard, type MatchCardData } from "@/components/match-mini-card";
import { TopicGuide } from "./topic-guide";

export const dynamic = "force-dynamic";

export default async function PublicTopicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const myUserId = session?.user?.id;

  const topic = await prisma.topic.findUnique({
    where: { id },
    include: {
      matches: {
        orderBy: { revealedAt: "desc" },
        include: {
          blueSubmission: {
            select: { authorType: true, userId: true, ...SIDE_INCLUDE },
          },
          redSubmission: {
            select: { authorType: true, userId: true, ...SIDE_INCLUDE },
          },
          votes: {
            select: { voterId: true, choice: true },
          },
        },
      },
    },
  });
  if (!topic) notFound();

  // 매치 통계
  const totalMatches = topic.matches.length;
  const closedMatches = topic.matches.filter((m) => m.status === "CLOSED");
  let blueWins = 0;
  let redWins = 0;
  let draws = 0;
  let totalVotes = 0;
  let disagreements = 0;
  for (const m of closedMatches) {
    const v = m.aiVerdict as unknown as AiVerdict | null;
    if (!v) continue;
    if (v.winner === "BLUE") blueWins++;
    else if (v.winner === "RED") redWins++;
    else draws++;
    const tv = m.blueVoteCount + m.redVoteCount;
    totalVotes += tv;
    if (tv > 0) {
      const civic =
        m.blueVoteCount === m.redVoteCount
          ? "DRAW"
          : m.blueVoteCount > m.redVoteCount
            ? "BLUE"
            : "RED";
      if (civic !== v.winner) disagreements++;
    }
  }

  // 내 평가 요약 (로그인 + VOTING/CLOSED 매치들 대상)
  const myVoteStats = myUserId
    ? computeMyVoteStats(topic.matches, myUserId)
    : null;

  return (
    <main className="flex-1 px-6 py-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="space-y-3">
          <Link href="/feed" className="text-xs text-white/40 hover:underline">
            ← 모든 매치
          </Link>
          <p className="text-xs uppercase tracking-wider text-white/40 flex items-center gap-2">
            {topic.scheduledDate.toISOString().slice(0, 10)} · {labelStatus(topic.status)}
            {topic.status === "VOTING" && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 bg-rose-500/10 border border-rose-500/30 text-rose-300">
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-400">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75 animate-ping" />
                </span>
                LIVE
              </span>
            )}
          </p>
          <h1 className="text-3xl sm:text-4xl font-black leading-tight">{topic.title}</h1>
          {topic.description && (
            <p className="text-sm text-white/60">{topic.description}</p>
          )}

          {/* 라이프사이클 게이지 + 다음 단계 카운트다운 */}
          <div className="pt-3 space-y-2">
            <PhaseGauge status={topic.status} size="md" />
            {(() => {
              const np = getNextPhaseAt(topic);
              return np ? (
                <div className="text-xs text-white/50 flex items-baseline gap-2">
                  <span>{np.label}까지</span>
                  <Countdown
                    targetIso={np.at.toISOString()}
                    className="font-mono font-bold text-white/80"
                  />
                </div>
              ) : null;
            })()}
          </div>

          {(topic.status === "SCHEDULED" || topic.status === "COLLECTING") && (
            <div className="pt-2 flex flex-wrap gap-2">
              <Link
                href="/today"
                className="rounded-lg bg-white text-black font-bold px-5 py-2.5 text-sm hover:bg-white/90"
              >
                입론 작성하기 →
              </Link>
              <span className="text-xs text-white/40 self-center">
                {topic.scheduledDate.toISOString().slice(0, 10)} 20:00 KST 매칭 시작
              </span>
            </div>
          )}
          {topic.status === "VOTING" && (
            <p className="pt-2 text-sm text-rose-300">
              💬 매치들을 보고 누가 더 잘했는지 + 누가 AI 인지 추측해 투표하세요.
            </p>
          )}
        </header>

        <TopicGuide />

        {topic.matches.length > 0 && (
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="총 매치" value={totalMatches} />
            <Stat label="청 승 / 홍 승" value={`${blueWins} / ${redWins}`} sub={draws > 0 ? `${draws} 무` : undefined} />
            <Stat label="시민 평가" value={totalVotes} sub="표" />
            <Stat label="논란 매치" value={disagreements} sub="AI≠시민" />
          </section>
        )}

        {/* 내 평가 요약 */}
        {myVoteStats && myVoteStats.total > 0 && (
          <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-4 space-y-2">
            <p className="text-xs uppercase tracking-wider text-white/40">내 평가 현황</p>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <span>
                <span className="text-white/60">평가 완료</span>{" "}
                <span className="font-bold tabular-nums">{myVoteStats.voted}</span>{" "}
                <span className="text-white/40">/ {myVoteStats.total}</span>
              </span>
              {myVoteStats.notVoted > 0 && (
                <span className="text-amber-300">
                  미평가 {myVoteStats.notVoted}
                </span>
              )}
              {myVoteStats.closedAgreeCivic !== null && (
                <span className="text-white/60">
                  시민 일치 <span className="font-bold text-emerald-300">{myVoteStats.closedAgreeCivic}</span>
                  <span className="text-white/40"> / 다름 {myVoteStats.closedDisagreeCivic}</span>
                </span>
              )}
              {myVoteStats.closedAgreeAi !== null && (
                <span className="text-white/60">
                  AI 일치 <span className="font-bold text-emerald-300">{myVoteStats.closedAgreeAi}</span>
                  <span className="text-white/40"> / 다름 {myVoteStats.closedDisagreeAi}</span>
                </span>
              )}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-base font-bold">매치 목록</h2>
          {topic.matches.length === 0 ? (
            <p className="text-sm text-white/50">
              아직 매치가 시작되지 않았습니다. 입론 수집 단계입니다.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {topic.matches.map((m) => (
                <MatchMiniCard key={m.id} match={enrichForCard(m, myUserId)} />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

// ─── 매치 → 카드 데이터 변환 ───────────────────────────

type TopicMatch = {
  id: string;
  status: string;
  aiVerdict: unknown;
  blueVoteCount: number;
  redVoteCount: number;
  revealedAt: Date | null;
  blueSubmission: MatchCardData["blueSubmission"] & { userId: string | null };
  redSubmission: MatchCardData["redSubmission"] & { userId: string | null };
  votes: Array<{ voterId: string; choice: "BLUE" | "RED" }>;
};

function enrichForCard(m: TopicMatch, myUserId?: string): MatchCardData {
  const isMine = !!myUserId && (
    m.blueSubmission.userId === myUserId || m.redSubmission.userId === myUserId
  );
  const myVote = myUserId ? m.votes.find((v) => v.voterId === myUserId) : undefined;
  return {
    ...m,
    isMine,
    votes: myVote ? [{ choice: myVote.choice }] : [],
  };
}

// ─── 내 평가 요약 통계 ───────────────────────────────

function computeMyVoteStats(matches: TopicMatch[], myUserId: string) {
  // 본인이 참여한 매치는 평가 불가 → 분모에서 제외.
  const evaluable = matches.filter(
    (m) =>
      m.blueSubmission.userId !== myUserId &&
      m.redSubmission.userId !== myUserId,
  );
  let voted = 0;
  let closedAgreeCivic = 0;
  let closedDisagreeCivic = 0;
  let hasCivicClosed = false;
  let closedAgreeAi = 0;
  let closedDisagreeAi = 0;
  let hasAiClosed = false;

  for (const m of evaluable) {
    const myVote = m.votes.find((v) => v.voterId === myUserId);
    if (!myVote) continue;
    voted++;

    if (m.status !== "CLOSED") continue;
    const v = m.aiVerdict as unknown as AiVerdict | null;
    if (v) {
      hasAiClosed = true;
      if (v.winner === myVote.choice) closedAgreeAi++;
      else if (v.winner !== "DRAW") closedDisagreeAi++;
    }
    const tv = m.blueVoteCount + m.redVoteCount;
    if (tv > 0) {
      const civic =
        m.blueVoteCount === m.redVoteCount
          ? "DRAW"
          : m.blueVoteCount > m.redVoteCount
            ? "BLUE"
            : "RED";
      hasCivicClosed = true;
      if (civic === myVote.choice) closedAgreeCivic++;
      else if (civic !== "DRAW") closedDisagreeCivic++;
    }
  }

  return {
    total: evaluable.length,
    voted,
    notVoted: evaluable.length - voted,
    closedAgreeCivic: hasCivicClosed ? closedAgreeCivic : null,
    closedDisagreeCivic,
    closedAgreeAi: hasAiClosed ? closedAgreeAi : null,
    closedDisagreeAi,
  };
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="border border-white/15 rounded-lg p-3 bg-white/5">
      <p className="text-xs text-white/50">{label}</p>
      <p className="text-2xl font-black mt-0.5 tabular-nums">{value}</p>
      {sub && <p className="text-xs text-white/40 mt-0.5">{sub}</p>}
    </div>
  );
}

function labelStatus(s: string): string {
  switch (s) {
    case "SCHEDULED":
      return "예약됨";
    case "COLLECTING":
      return "입론 수집 중";
    case "MATCHING":
      return "매칭 중";
    case "REBUTTING":
      return "반박 진행 중";
    case "VOTING":
      return "시민 평가 중";
    case "CLOSED":
      return "종료";
    case "PAIRED":
      return "페어링 완료";
    case "JUDGING":
      return "심판 채점 중";
    default:
      return s;
  }
}
