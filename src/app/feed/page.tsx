import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";
import { SIDE_INCLUDE, type IdentitySide } from "@/lib/identity";
import { MatchMiniCard, type MatchCardData } from "@/components/match-mini-card";

export const dynamic = "force-dynamic";

const TOPICS_PER_PAGE = 8;
const MATCHES_PREVIEW = 6;

export default async function FeedPage() {
  const session = await auth();
  const myUserId = session?.user?.id;

  // CONCEPT §4.④: 주제 단위로 묶어 보여줌. 매치는 주제 안에서 정렬.
  const topics = await prisma.topic.findMany({
    where: { status: { in: ["VOTING", "CLOSED"] } },
    orderBy: { scheduledDate: "desc" },
    take: TOPICS_PER_PAGE,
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
            // 통계 + 현재 사용자의 vote 둘 다 필요
            select: { voterId: true, choice: true, guessedBlueIsAi: true, guessedRedIsAi: true },
          },
        },
      },
    },
  });

  return (
    <main className="flex-1 px-6 py-10">
      <div className="max-w-5xl mx-auto space-y-12">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-white/40">REBUT FEED</p>
          <h1 className="text-3xl sm:text-4xl font-black">매일의 토론</h1>
          <p className="text-sm text-white/60">
            매일 밤 8시, 하나의 주제로 모인 시민들의 매치 기록. 주제별로 묶여 있습니다.
          </p>
        </header>

        {topics.length === 0 ? (
          <p className="text-white/50 text-sm">아직 종료된 토론이 없습니다.</p>
        ) : (
          topics.map((t) => <TopicSection key={t.id} topic={t} myUserId={myUserId} />)
        )}
      </div>
    </main>
  );
}

// ─── 주제 섹션 ──────────────────────────────────────────────

type FeedMatch = {
  id: string;
  status: string;
  aiVerdict: unknown;
  blueVoteCount: number;
  redVoteCount: number;
  revealedAt: Date | null;
  blueSubmission: IdentitySide & { userId: string | null };
  redSubmission: IdentitySide & { userId: string | null };
  votes: Array<{
    voterId: string;
    choice: "BLUE" | "RED";
    guessedBlueIsAi: boolean | null;
    guessedRedIsAi: boolean | null;
  }>;
};

interface TopicData {
  id: string;
  title: string;
  description: string | null;
  status: string;
  scheduledDate: Date;
  matches: FeedMatch[];
}

function TopicSection({ topic, myUserId }: { topic: TopicData; myUserId?: string }) {
  const stats = computeStats(topic.matches);
  const isLive = topic.status === "VOTING";
  const visibleMatches = topic.matches.slice(0, MATCHES_PREVIEW);
  const hiddenCount = Math.max(0, topic.matches.length - MATCHES_PREVIEW);

  return (
    <section className="space-y-4">
      {/* 주제 헤더 */}
      <div className="border-l-2 border-white/30 pl-4 space-y-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono text-white/40 uppercase tracking-wider">
            {topic.scheduledDate.toISOString().slice(0, 10)}
          </span>
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-bold uppercase tracking-wider border bg-rose-500/10 border-rose-500/30 text-rose-300">
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-400">
                <span className="absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75 animate-ping" />
              </span>
              LIVE
            </span>
          ) : (
            <span className="text-white/50">종료</span>
          )}
        </div>
        <Link href={`/topic/${topic.id}`} className="block group">
          <h2 className="text-2xl sm:text-3xl font-black leading-tight group-hover:text-white/90">
            {topic.title}
          </h2>
        </Link>
        {topic.description && <p className="text-sm text-white/50">{topic.description}</p>}
      </div>

      {/* 통계 행 */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
        <Stat label="매치" value={stats.totalMatches} />
        <Stat label="시민 표" value={stats.totalVotes} />
        <Stat
          label="청 / 홍 / 무"
          value={`${stats.blueWins}/${stats.redWins}${stats.draws > 0 ? `/${stats.draws}` : ""}`}
          accent={stats.blueWins > stats.redWins ? "blue" : stats.blueWins < stats.redWins ? "red" : undefined}
        />
        <Stat
          label="🔥 논란"
          value={stats.disagreements}
          accent={stats.disagreements > 0 ? "amber" : undefined}
        />
        <Stat
          label="정체 식별률"
          value={stats.identifyAccuracy === null ? "—" : `${stats.identifyAccuracy}%`}
        />
      </div>

      {/* 매치 미리보기 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleMatches.map((m) => (
          <MatchMiniCard
            key={m.id}
            match={enrichForCard(m, myUserId)}
          />
        ))}
      </div>

      {/* 더 보기 */}
      <div className="flex justify-end">
        <Link
          href={`/topic/${topic.id}`}
          className="text-sm text-white/60 hover:text-white"
        >
          {hiddenCount > 0
            ? `+ ${hiddenCount}매치 더 보기 (주제 전체) →`
            : "주제 상세 →"}
        </Link>
      </div>
    </section>
  );
}

// ─── 매치 → 카드 데이터 변환 (내 vote / 본인 매치 여부 주입) ──

function enrichForCard(m: FeedMatch, myUserId?: string): MatchCardData {
  const isMine = !!myUserId && (
    m.blueSubmission.userId === myUserId || m.redSubmission.userId === myUserId
  );
  const myVote = myUserId
    ? m.votes.find((v) => v.voterId === myUserId)
    : undefined;
  return {
    ...m,
    isMine,
    votes: myVote ? [{ choice: myVote.choice }] : [],
  };
}

// ─── 통계 카드 ─────────────────────────────────────────────

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: "blue" | "red" | "amber";
}) {
  const accentClass =
    accent === "blue"
      ? "text-sky-400"
      : accent === "red"
        ? "text-rose-400"
        : accent === "amber"
          ? "text-amber-400"
          : "text-white";
  return (
    <div className="border border-white/10 rounded-lg p-2 bg-white/[0.03]">
      <p className="text-[10px] text-white/40 uppercase tracking-wider">{label}</p>
      <p className={`text-base font-bold tabular-nums mt-0.5 ${accentClass}`}>{value}</p>
    </div>
  );
}

// ─── 통계 계산 ─────────────────────────────────────────────

function computeStats(matches: FeedMatch[]) {
  let blueWins = 0;
  let redWins = 0;
  let draws = 0;
  let totalVotes = 0;
  let disagreements = 0;
  let correctGuesses = 0;
  let totalGuesses = 0;

  for (const m of matches) {
    const v = m.aiVerdict as AiVerdict | null;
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

    const blueIsAi = m.blueSubmission.authorType === "BOT";
    const redIsAi = m.redSubmission.authorType === "BOT";
    for (const vt of m.votes) {
      if (vt.guessedBlueIsAi !== null) {
        totalGuesses++;
        if (vt.guessedBlueIsAi === blueIsAi) correctGuesses++;
      }
      if (vt.guessedRedIsAi !== null) {
        totalGuesses++;
        if (vt.guessedRedIsAi === redIsAi) correctGuesses++;
      }
    }
  }

  return {
    totalMatches: matches.length,
    totalVotes,
    blueWins,
    redWins,
    draws,
    disagreements,
    identifyAccuracy: totalGuesses > 0 ? Math.round((correctGuesses / totalGuesses) * 100) : null,
  };
}
