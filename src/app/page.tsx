import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";
import { Countdown } from "@/components/countdown";
import { PhaseGauge } from "@/components/phase-gauge";
import { nextDailyDropIso, getNextPhaseAt } from "@/lib/time";
import { identityLabel, SIDE_INCLUDE, type IdentitySide } from "@/lib/identity";

export const dynamic = "force-dynamic";

// 한 주제 카드에 표시할 매치 데이터의 타입
type MatchForCard = {
  id: string;
  status: string;
  aiVerdict: unknown;
  blueVoteCount: number;
  redVoteCount: number;
  blueSubmission: IdentitySide;
  redSubmission: IdentitySide;
};

// 활성 주제 카드에 표시할 사용자 상태
type UserTopicStatus =
  | "anonymous" // 비로그인
  | "not-submitted" // 입론 미제출 (SCHEDULED 만)
  | "submitted-waiting" // 입론 제출 후 매칭 대기 (SCHEDULED)
  | "matched-pending-rebuttal" // 매치 페어링됨, 반박 미작성
  | "matched-rebutted" // 반박 제출, 채점/시민 평가 대기
  | "match-closed" // 매치 종료 (정체 공개됨)
  | "voted" // VOTING 주제에 투표 완료
  | "spectator"; // VOTING 주제, 비참여, 미투표

interface UserStatusResult {
  status: UserTopicStatus;
  matchId?: string;
}

async function getUserStatusForTopic(
  topicId: string,
  topicStatus: string,
  userId: string | undefined,
): Promise<UserStatusResult> {
  if (!userId) return { status: "anonymous" };

  // 본인 입론 있는지
  const sub = await prisma.submission.findFirst({
    where: { topicId, authorType: "USER", userId },
    select: { id: true },
  });

  // 본인 매치
  let matchId: string | undefined;
  let hasMyRebuttal = false;
  let matchStatus: string | undefined;
  if (sub) {
    const m = await prisma.match.findFirst({
      where: {
        topicId,
        OR: [{ blueSubmissionId: sub.id }, { redSubmissionId: sub.id }],
      },
      select: {
        id: true,
        status: true,
        blueSubmissionId: true,
        blueRebuttal: true,
        redRebuttal: true,
      },
    });
    if (m) {
      matchId = m.id;
      matchStatus = m.status;
      const iAmBlue = m.blueSubmissionId === sub.id;
      hasMyRebuttal = iAmBlue ? !!m.blueRebuttal : !!m.redRebuttal;
    }
  }

  // SCHEDULED/COLLECTING — 입론 받는 단계
  if (topicStatus === "SCHEDULED" || topicStatus === "COLLECTING") {
    if (!sub) return { status: "not-submitted" };
    if (!matchId) return { status: "submitted-waiting" };
    return {
      status: hasMyRebuttal ? "matched-rebutted" : "matched-pending-rebuttal",
      matchId,
    };
  }

  // VOTING 주제
  if (topicStatus === "VOTING") {
    if (matchId) {
      // 본인이 참여한 매치
      if (matchStatus === "CLOSED") return { status: "match-closed", matchId };
      return {
        status: hasMyRebuttal ? "matched-rebutted" : "matched-pending-rebuttal",
        matchId,
      };
    }
    // 비참여 시민 — 투표했는지는 매치별. 여기선 단순히 "spectator" 로.
    return { status: "spectator" };
  }

  return { status: "spectator" };
}

export default async function Home() {
  const session = await auth();
  const userId = session?.user?.id;

  // CONCEPT §4.④: 매일 1주제. 홈은 "주제 단위" 카드.
  // 최근 종료된 주제 3개 + 진행 중 주제 (VOTING) + 예약된 주제 (다음 매치)
  const [recentClosedTopics, votingTopics, upcomingTopic, totalUsers, totalMatches, totalVotesAgg, avgJudgeAccUsers] =
    await Promise.all([
      prisma.topic.findMany({
        where: { status: "CLOSED" },
        orderBy: { scheduledDate: "desc" },
        take: 4,
        include: {
          matches: {
            select: matchSelect,
          },
        },
      }),
      prisma.topic.findMany({
        where: { status: "VOTING" },
        orderBy: { scheduledDate: "desc" },
        take: 3,
        include: { matches: { select: matchSelect } },
      }),
      // 메인 "다음 라운드" — 오늘/미래 SCHEDULED 만. 과거 SCHEDULED 잔재
      // (인간 입론 0 으로 매칭 skip 된 토픽) 는 노출하지 않음.
      (() => {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        return prisma.topic.findFirst({
          where: {
            status: "SCHEDULED",
            scheduledDate: { gte: start },
          },
          orderBy: { scheduledDate: "asc" },
        });
      })(),
      prisma.user.count(),
      prisma.match.count(),
      prisma.vote.count(),
      prisma.user.findMany({
        where: { judgeTotal: { gt: 0 } },
        select: { judgeCorrect: true, judgeTotal: true },
      }),
    ]);

  const totalJudgeCorrect = avgJudgeAccUsers.reduce((s, u) => s + u.judgeCorrect, 0);
  const totalJudgeAttempts = avgJudgeAccUsers.reduce((s, u) => s + u.judgeTotal, 0);
  const avgJudgeAccuracy =
    totalJudgeAttempts > 0 ? Math.round((totalJudgeCorrect / totalJudgeAttempts) * 100) : null;

  // 헤로용 oneLiner — 가장 최근 종료 주제의 첫 매치
  const heroOneLiner = pickHeroOneLiner(recentClosedTopics);

  const nextDropIso = nextDailyDropIso();

  // 활성 주제 각각에 대한 사용자 상태 (버튼 라벨 동적 분기용)
  const votingUserStatus = votingTopics[0]
    ? await getUserStatusForTopic(votingTopics[0].id, votingTopics[0].status, userId)
    : { status: "anonymous" as UserTopicStatus };
  const openingUserStatus = upcomingTopic
    ? await getUserStatusForTopic(upcomingTopic.id, upcomingTopic.status, userId)
    : { status: "anonymous" as UserTopicStatus };

  return (
    <main className="flex-1">
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(ellipse at top left, rgba(96,165,250,0.4), transparent 50%), radial-gradient(ellipse at top right, rgba(251,113,133,0.4), transparent 50%)",
          }}
          aria-hidden
        />
        <div className="relative max-w-5xl mx-auto px-6 py-16 sm:py-20">
          <h1 className="text-5xl sm:text-7xl font-black tracking-tight leading-none">
            인간인가,
            <br />
            <span className="bg-gradient-to-r from-sky-400 to-rose-400 bg-clip-text text-transparent">
              AI인가.
            </span>
          </h1>

          <p className="mt-6 text-lg text-white/70 max-w-xl">
            매일 밤 8시, 하나의 주제로 모든 시민이 모여 60초 안에 증명합니다. 매치가 끝나면 모든 가면이 벗겨집니다.
          </p>

          <div className="mt-8 flex items-baseline gap-4">
            <p className="text-xs uppercase tracking-wider text-white/40">
              다음 라운드 시작까지
            </p>
            <Countdown
              targetIso={nextDropIso}
              className="text-3xl sm:text-4xl font-black"
            />
          </div>
        </div>
      </section>

      {/* 활성 주제 2종 명시적 분리 — 사용자 혼란 방지 */}
      {(votingTopics.length > 0 || upcomingTopic) && (
        <section className="max-w-5xl mx-auto px-6 py-12 border-b border-white/10">
          <p className="text-xs uppercase tracking-wider text-white/40 mb-4">지금 활성화된 주제</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {votingTopics[0] && (
              <ActiveTopicCard
                kind="voting"
                topic={votingTopics[0]}
                userStatus={votingUserStatus}
              />
            )}
            {upcomingTopic && (
              <ActiveTopicCard
                kind="opening"
                topic={upcomingTopic}
                userStatus={openingUserStatus}
              />
            )}
          </div>
        </section>
      )}

      {/* 오늘의 한 줄 */}
      {heroOneLiner && (
        <section className="max-w-5xl mx-auto px-6 py-12 border-b border-white/10">
          <p className="text-xs uppercase tracking-wider text-white/40 mb-3">오늘의 한 줄</p>
          <blockquote className="text-3xl sm:text-4xl font-bold leading-snug">
            &ldquo;{heroOneLiner.text}&rdquo;
          </blockquote>
          <p className="mt-3 text-sm text-white/50">
            — {heroOneLiner.author} ·{" "}
            <Link href={`/match/${heroOneLiner.matchId}`} className="underline hover:text-white">
              매치 보기
            </Link>{" "}
            (주제:{" "}
            <Link href={`/topic/${heroOneLiner.topicId}`} className="underline hover:text-white">
              {heroOneLiner.topicTitle}
            </Link>
            )
          </p>
        </section>
      )}

      {/* 최근 종료 주제 */}
      <section className="max-w-5xl mx-auto px-6 py-12 border-b border-white/10">
        <div className="flex items-baseline justify-between mb-6">
          <h2 className="text-2xl font-black">최근 종료</h2>
          <Link href="/feed" className="text-sm text-white/60 hover:text-white">
            전체 매치 보기 →
          </Link>
        </div>
        {recentClosedTopics.length === 0 ? (
          <p className="text-white/50 text-sm">아직 종료된 주제가 없습니다.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recentClosedTopics.map((t) => (
              <TopicCard key={t.id} topic={t} statusLabel="종료" />
            ))}
          </div>
        )}
      </section>

      {/* 누적 통계 */}
      <section className="max-w-5xl mx-auto px-6 py-12 border-b border-white/10">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatBig label="누적 매치" value={totalMatches} />
          <StatBig label="등록 시민" value={totalUsers} />
          <StatBig label="시민 평가" value={totalVotesAgg} />
          <StatBig
            label="평균 정체 식별률"
            value={avgJudgeAccuracy === null ? "—" : `${avgJudgeAccuracy}%`}
          />
        </div>
      </section>

      {/* 로그인/로그아웃 푸터 */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        {session ? (
          <div className="flex items-center justify-between text-sm">
            <p className="text-white/60">
              로그인됨:{" "}
              <Link
                href={`/u/${encodeURIComponent(session.user.nickname)}`}
                className="font-bold text-white hover:underline"
              >
                {session.user.nickname}
              </Link>
            </p>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button type="submit" className="text-white/40 hover:text-white text-xs">
                로그아웃
              </button>
            </form>
          </div>
        ) : (
          <p className="text-center text-sm text-white/40">
            이미 계정이 있나요?{" "}
            <Link href="/sign-in" className="underline hover:text-white">
              로그인
            </Link>
          </p>
        )}
      </section>

      <footer className="max-w-5xl mx-auto px-6 py-10 text-center text-xs text-white/30">
        REBUT MVP V1 · Tell AI From Human
      </footer>
    </main>
  );
}

// ─── 주제 카드 ───────────────────────────────────────────

const matchSelect = {
  id: true,
  status: true,
  aiVerdict: true,
  blueVoteCount: true,
  redVoteCount: true,
  blueSubmission: { select: { authorType: true, ...SIDE_INCLUDE } },
  redSubmission: { select: { authorType: true, ...SIDE_INCLUDE } },
} as const;

function TopicCard({
  topic,
  statusLabel,
}: {
  topic: {
    id: string;
    title: string;
    scheduledDate: Date;
    matches: MatchForCard[];
  };
  statusLabel: string;
}) {
  const total = topic.matches.length;
  let blueWins = 0;
  let redWins = 0;
  let totalVotes = 0;
  let disagreements = 0;
  let bestOneLiner: { text: string; author: string } | null = null;
  let bestImpact = -1;

  for (const m of topic.matches) {
    const v = m.aiVerdict as AiVerdict | null;
    if (!v) continue;
    if (v.winner === "BLUE") blueWins++;
    else if (v.winner === "RED") redWins++;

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

    // 가장 임팩트 강한 oneLiner 선택
    const sideScore = v.oneLinerSide === "BLUE" ? v.blue.impact : v.red.impact;
    if (sideScore > bestImpact && v.oneLiner) {
      bestImpact = sideScore;
      const side =
        v.oneLinerSide === "BLUE" ? m.blueSubmission : m.redSubmission;
      bestOneLiner = { text: v.oneLiner, author: identityLabel(side) };
    }
  }

  return (
    <Link
      href={`/topic/${topic.id}`}
      className="group block border border-white/15 rounded-2xl p-5 bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/30 transition-all hover:-translate-y-0.5"
    >
      <div className="flex items-baseline justify-between mb-2">
        <p className="text-xs text-white/40 uppercase tracking-wider">
          {topic.scheduledDate.toISOString().slice(0, 10)}
        </p>
        <span className="text-xs text-white/50">{statusLabel}</span>
      </div>
      <h3 className="text-xl font-bold leading-snug mb-4">{topic.title}</h3>

      <div className="grid grid-cols-3 gap-2 text-center mb-4">
        <Mini label="매치" value={total} />
        <Mini label="시민 표" value={totalVotes} />
        <Mini
          label="청 / 홍"
          value={`${blueWins}/${redWins}`}
          accent={blueWins > redWins ? "blue" : blueWins < redWins ? "red" : undefined}
        />
      </div>

      {bestOneLiner && (
        <blockquote className="text-sm text-white/80 italic line-clamp-2 mb-2">
          &ldquo;{bestOneLiner.text}&rdquo;
        </blockquote>
      )}
      <div className="flex items-center justify-between text-xs text-white/40">
        {bestOneLiner ? <span>— {bestOneLiner.author}</span> : <span />}
        {disagreements > 0 && (
          <span className="rounded bg-yellow-500/15 border border-yellow-500/30 px-1.5 py-0.5 text-yellow-300 font-bold">
            🔥 논란 {disagreements}
          </span>
        )}
      </div>
    </Link>
  );
}

function Mini({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: "blue" | "red";
}) {
  const accentClass = accent === "blue" ? "text-sky-400" : accent === "red" ? "text-rose-400" : "text-white";
  return (
    <div>
      <p className="text-[10px] text-white/40 uppercase tracking-wider">{label}</p>
      <p className={`text-lg font-bold tabular-nums ${accentClass}`}>{value}</p>
    </div>
  );
}

function StatBig({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="border border-white/10 rounded-xl p-4 bg-white/[0.02]">
      <p className="text-xs text-white/40 uppercase tracking-wider">{label}</p>
      <p className="text-3xl font-black mt-1 tabular-nums">{value}</p>
    </div>
  );
}

// ─── 활성 주제 카드 (지금 시민 평가 중 / 다음 라운드 입론 중) ──────────

function ActiveTopicCard({
  kind,
  topic,
  userStatus,
}: {
  kind: "voting" | "opening";
  topic: { id: string; title: string; description: string | null; scheduledDate: Date; status: string };
  userStatus: UserStatusResult;
}) {
  const isVoting = kind === "voting";
  const borderClass = isVoting ? "border-rose-500/40" : "border-sky-500/40";
  const bgClass = isVoting ? "bg-rose-500/[0.06]" : "bg-sky-500/[0.04]";
  const nextPhase = getNextPhaseAt(topic);
  const cta = getCta(kind, topic.id, userStatus);

  return (
    <div className={`rounded-2xl border ${borderClass} ${bgClass} p-5 space-y-3 flex flex-col`}>
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
        {isVoting ? (
          <>
            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-400">
              <span className="absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75 animate-ping" />
            </span>
            <span className="text-rose-300">LIVE · 시민 평가 중</span>
          </>
        ) : (
          <span className="text-sky-300">📅 다음 라운드 · 입론 수집 중</span>
        )}
      </div>

      <h3 className="text-xl font-bold leading-snug">{topic.title}</h3>

      <PhaseGauge status={topic.status} />

      {topic.description && (
        <p className="text-sm text-white/60 line-clamp-2">{topic.description}</p>
      )}

      {/* 다음 단계까지 카운트다운 */}
      {nextPhase && (
        <div className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 flex items-baseline justify-between">
          <span className="text-xs text-white/50">{nextPhase.label}까지</span>
          <Countdown
            targetIso={nextPhase.at.toISOString()}
            className="text-base font-bold"
          />
        </div>
      )}

      {/* 사용자 상태별 안내 한 줄 */}
      <p className="text-xs text-white/40">{cta.hint}</p>

      <div className="mt-auto pt-2 flex flex-wrap gap-2">
        <Link
          href={cta.href}
          className={`rounded-lg font-bold px-4 py-2 text-sm ${
            cta.primary
              ? isVoting
                ? "bg-rose-500 text-white hover:bg-rose-400"
                : "bg-white text-black hover:bg-white/90"
              : "border border-white/20 text-white/80 hover:bg-white/10"
          }`}
        >
          {cta.label}
        </Link>
        <Link
          href={`/topic/${topic.id}`}
          className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
        >
          주제 상세
        </Link>
      </div>
    </div>
  );
}

interface CtaSpec {
  label: string;
  href: string;
  hint: string;
  primary: boolean;
}

function getCta(
  kind: "voting" | "opening",
  topicId: string,
  s: UserStatusResult,
): CtaSpec {
  if (kind === "opening") {
    switch (s.status) {
      case "anonymous":
        return {
          label: "가입하고 입론 →",
          href: "/sign-up",
          hint: "오늘 20:00 KST 일괄 매칭 시작. 그 전까지는 언제든 입론 가능.",
          primary: true,
        };
      case "not-submitted":
        return {
          label: "입론 작성 →",
          href: "/today",
          hint: "오늘 20:00 KST 일괄 매칭 시작. 그 전까지는 언제든 입론 가능.",
          primary: true,
        };
      case "submitted-waiting":
        return {
          label: "내 입론 보기",
          href: "/today",
          hint: "✓ 입론 제출 완료. 매칭 시각까지 대기 중 (수정 불가).",
          primary: false,
        };
      case "matched-pending-rebuttal":
        return {
          label: "반박하러 가기 →",
          href: s.matchId ? `/match/${s.matchId}` : "/today",
          hint: "✓ 매칭 완료. 상대 입론을 보고 60초 안에 반박을 작성하세요.",
          primary: true,
        };
      case "matched-rebutted":
        return {
          label: "내 매치 보기",
          href: s.matchId ? `/match/${s.matchId}` : "/today",
          hint: "✓ 반박 제출 완료. 시민 평가 단계로 진행됩니다.",
          primary: false,
        };
      default:
        return {
          label: "주제 보기",
          href: `/topic/${topicId}`,
          hint: "",
          primary: false,
        };
    }
  }

  // VOTING (kind === "voting")
  switch (s.status) {
    case "anonymous":
      return {
        label: "관전·투표 →",
        href: `/topic/${topicId}`,
        hint: "정체는 매치 종료 시 공개됩니다. 누가 AI 인지 추측해보세요.",
        primary: true,
      };
    case "matched-pending-rebuttal":
      return {
        label: "반박하러 가기 →",
        href: s.matchId ? `/match/${s.matchId}` : `/topic/${topicId}`,
        hint: "✓ 본인이 참여한 매치. 아직 반박 미작성.",
        primary: true,
      };
    case "matched-rebutted":
      return {
        label: "내 매치 보기",
        href: s.matchId ? `/match/${s.matchId}` : `/topic/${topicId}`,
        hint: "✓ 본인 매치 진행 중. 시민 평가가 마감되면 정체가 공개됩니다.",
        primary: false,
      };
    case "match-closed":
      return {
        label: "내 매치 결과 보기",
        href: s.matchId ? `/match/${s.matchId}` : `/topic/${topicId}`,
        hint: "✓ 본인 매치 종료. 결과 카드를 확인하세요.",
        primary: false,
      };
    case "spectator":
    default:
      return {
        label: "관전·투표 →",
        href: `/topic/${topicId}`,
        hint: "정체는 매치 종료 시 공개됩니다. 누가 AI 인지 추측해보세요.",
        primary: true,
      };
  }
}

function pickHeroOneLiner(
  topics: Array<{
    id: string;
    title: string;
    matches: MatchForCard[];
  }>,
): { text: string; author: string; matchId: string; topicId: string; topicTitle: string } | null {
  for (const t of topics) {
    for (const m of t.matches) {
      const v = m.aiVerdict as AiVerdict | null;
      if (!v?.oneLiner) continue;
      const side = v.oneLinerSide === "RED" ? m.redSubmission : m.blueSubmission;
      return {
        text: v.oneLiner,
        author: identityLabel(side),
        matchId: m.id,
        topicId: t.id,
        topicTitle: t.title,
      };
    }
  }
  return null;
}
