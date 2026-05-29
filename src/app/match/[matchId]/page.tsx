import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AiVerdict, SideScore } from "@/lib/ai/judge";
import { identityLabel as labelIdentity, SIDE_INCLUDE } from "@/lib/identity";
import { RebuttalForm } from "./rebuttal-form";
import { VoteForm } from "./vote-form";
import { RematchButton } from "./rematch-button";
import { ShareButtons } from "./share-buttons";
import { JudgingWatcher } from "./judging-watcher";
import { RevealCountdown } from "./reveal-countdown";
import { HiddenIdentity } from "@/components/hidden-identity";
import { getNextPhaseAt } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ matchId: string }>;
}): Promise<Metadata> {
  const { matchId } = await params;
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { topic: { select: { title: true } } },
  });
  if (!match) return { title: "REBUT" };

  const verdict = match.aiVerdict as unknown as AiVerdict | null;
  const isClosed = match.status === "CLOSED" && !!match.revealedAt;

  // 진행 중인 매치는 정체 보호를 위해 OG 이미지 노출 안 함.
  const title = isClosed
    ? `${match.topic.title} — REBUT`
    : `${match.topic.title} (진행 중) — REBUT`;
  const description = isClosed
    ? verdict?.oneLiner
      ? `“${verdict.oneLiner}”`
      : "정체를 숨긴 채 끝난 매치. 결과를 확인하세요."
    : "매일 밤 8시, 정체를 숨긴 말빨 토너먼트.";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      ...(isClosed && {
        images: [
          {
            url: `/api/og/match/${matchId}`,
            width: 1080,
            height: 1080,
            alt: title,
          },
        ],
      }),
    },
    twitter: {
      card: isClosed ? "summary_large_image" : "summary",
      title,
      description,
      ...(isClosed && { images: [`/api/og/match/${matchId}`] }),
    },
  };
}

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;
  const session = await auth();

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      topic: { select: { id: true, title: true, status: true, scheduledDate: true } },
      blueSubmission: {
        select: { id: true, content: true, authorType: true, userId: true, botId: true, ...SIDE_INCLUDE },
      },
      redSubmission: {
        select: { id: true, content: true, authorType: true, userId: true, botId: true, ...SIDE_INCLUDE },
      },
      _count: { select: { votes: true } },
    },
  });
  if (!match) notFound();

  const isRevealed = !!match.revealedAt;
  const verdict = (match.aiVerdict as unknown as AiVerdict | null) ?? null;

  const myUserId = session?.user?.id;
  let mySide: "BLUE" | "RED" | null = null;
  if (myUserId) {
    if (match.blueSubmission.authorType === "USER" && match.blueSubmission.userId === myUserId) {
      mySide = "BLUE";
    } else if (match.redSubmission.authorType === "USER" && match.redSubmission.userId === myUserId) {
      mySide = "RED";
    }
  }

  const blueIdentity = isRevealed ? labelIdentity(match.blueSubmission) : null;
  const redIdentity = isRevealed ? labelIdentity(match.redSubmission) : null;

  // 시민 표 (CLOSED 시 표시)
  const totalVotes = match.blueVoteCount + match.redVoteCount;
  const blueCivicPct = totalVotes > 0 ? Math.round((match.blueVoteCount / totalVotes) * 100) : 0;
  const redCivicPct = totalVotes > 0 ? 100 - blueCivicPct : 0;

  // AI vs 시민 불일치
  const civicWinner =
    totalVotes === 0
      ? null
      : match.blueVoteCount === match.redVoteCount
        ? "DRAW"
        : match.blueVoteCount > match.redVoteCount
          ? "BLUE"
          : "RED";
  const disagreement = verdict && civicWinner && verdict.winner !== civicWinner;

  // 이미 투표했는지
  let alreadyVoted = false;
  if (myUserId && match.status === "VOTING") {
    const v = await prisma.vote.findUnique({
      where: { matchId_voterId: { matchId, voterId: myUserId } },
      select: { id: true },
    });
    alreadyVoted = !!v;
  }

  // 도전장 이미 보냈는지 (CLOSED + 본인 매치)
  let alreadyRequestedRematch = false;
  if (myUserId && mySide && match.status === "CLOSED") {
    const r = await prisma.rematchRequest.findFirst({
      where: { requesterId: myUserId, originMatchId: matchId },
      select: { id: true },
    });
    alreadyRequestedRematch = !!r;
  }

  // 복수전 버튼 표시 조건: CLOSED + 본인 매치 + (패자 또는 무승부)
  const canRematch =
    !!mySide &&
    match.status === "CLOSED" &&
    !!verdict &&
    verdict.winner !== mySide; // 이긴 사람은 안 됨

  return (
    <main className="flex-1 px-6 py-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="space-y-2">
          <Link
            href={`/topic/${match.topic.id}`}
            className="text-xs text-white/40 hover:underline"
          >
            ← 주제 매치 목록
          </Link>
          <h1 className="text-2xl font-bold">{match.topic.title}</h1>
          <p className="text-xs text-white/40">
            <span className="inline-block rounded bg-white/10 px-1.5 py-0.5 font-mono">
              {match.status}
            </span>
            {isRevealed && <span className="ml-2 text-white/50">🎭 정체 공개됨</span>}
            <span className="ml-2 text-white/40">시민 표 {match._count.votes}</span>
          </p>
        </header>

        {/* CLOSED 결과 배너 */}
        {match.status === "CLOSED" && verdict && (
          <VerdictBanner
            verdict={verdict}
            blueIdentity={blueIdentity}
            redIdentity={redIdentity}
            blueCivicPct={blueCivicPct}
            redCivicPct={redCivicPct}
            totalVotes={totalVotes}
            disagreement={disagreement}
            civicWinner={civicWinner}
          />
        )}

        {/* 입론 라운드 — 좌우 비교 */}
        <RoundSection title="입론" subtitle="60초 안에 작성한 첫 주장">
          <RoundCard
            side="BLUE"
            isMine={mySide === "BLUE"}
            identity={blueIdentity}
            content={match.blueSubmission.content}
          />
          <RoundCard
            side="RED"
            isMine={mySide === "RED"}
            identity={redIdentity}
            content={match.redSubmission.content}
          />
        </RoundSection>

        {/* 반박 라운드 — 좌우 비교 (반박이 하나라도 있을 때만) */}
        {(match.blueRebuttal || match.redRebuttal) && (
          <RoundSection title="반박" subtitle="상대 입론에 대한 재반론">
            <RoundCard
              side="BLUE"
              isMine={mySide === "BLUE"}
              identity={blueIdentity}
              content={match.blueRebuttal}
              hideHeader
            />
            <RoundCard
              side="RED"
              isMine={mySide === "RED"}
              identity={redIdentity}
              content={match.redRebuttal}
              hideHeader
            />
          </RoundSection>
        )}

        {/* 종료 후 점수 — 좌우 비교 */}
        {verdict && (
          <RoundSection title="AI 심판 채점" subtitle="논리·임팩트·톤 종합">
            <ScoreCard
              side="BLUE"
              isMine={mySide === "BLUE"}
              identity={blueIdentity}
              score={verdict.blue}
              isWinner={verdict.winner === "BLUE"}
            />
            <ScoreCard
              side="RED"
              isMine={mySide === "RED"}
              identity={redIdentity}
              score={verdict.red}
              isWinner={verdict.winner === "RED"}
            />
          </RoundSection>
        )}

        {/* 반박 폼 (본인 매치 + 미제출 + 종료 전) */}
        {mySide &&
          match.status !== "VOTING" &&
          match.status !== "CLOSED" &&
          !(mySide === "BLUE" ? match.blueRebuttal : match.redRebuttal) && (
            <RebuttalForm
              matchId={match.id}
              opponentText={
                mySide === "BLUE" ? match.redSubmission.content : match.blueSubmission.content
              }
            />
          )}

        {/* 본인 매치 + 반박 완료 + 종료 전 */}
        {mySide && (match.status === "JUDGING" || match.status === "REBUTTING") &&
          (mySide === "BLUE" ? match.blueRebuttal : match.redRebuttal) && (
            <JudgingWatcher
              matchId={match.id}
              currentStatus={match.status}
              label={match.status === "JUDGING" ? "심판 채점 중" : "상대 반박 대기 중"}
            />
          )}

        {/* VOTING 단계 — 본인 매치 아닐 때만 투표 */}
        {match.status === "VOTING" && !mySide && session?.user && !alreadyVoted && (
          <VoteForm matchId={match.id} />
        )}
        {match.status === "VOTING" && !mySide && session?.user && alreadyVoted && (
          <p className="text-sm text-white/60 text-center">
            투표 완료. 매치 종료 시 정체가 공개됩니다.
          </p>
        )}
        {match.status === "VOTING" && mySide && (() => {
          const np = getNextPhaseAt(match.topic);
          return np ? (
            <RevealCountdown
              matchId={match.id}
              revealAtIso={np.at.toISOString()}
              currentStatus={match.status}
            />
          ) : null;
        })()}
        {match.status === "VOTING" && !session?.user && (
          <p className="text-sm text-white/60 text-center">
            <Link href={`/sign-in?callbackUrl=/match/${match.id}`} className="underline">
              로그인
            </Link>{" "}
            하면 시민 평가에 참여할 수 있습니다.
          </p>
        )}

        {/* 복수전 버튼 (CLOSED + 본인 패자/무승부) */}
        {canRematch && (
          <RematchButton matchId={match.id} alreadyRequested={alreadyRequestedRematch} />
        )}

        {/* CLOSED 시 SNS 공유 */}
        {match.status === "CLOSED" && verdict && (
          <ShareButtons
            matchId={match.id}
            text={buildShareText(verdict, blueIdentity, redIdentity, match.blueVoteCount, match.redVoteCount)}
          />
        )}
      </div>
    </main>
  );
}

function buildShareText(
  verdict: AiVerdict,
  blueId: string | null,
  redId: string | null,
  blueVotes: number,
  redVotes: number,
): string {
  const totalVotes = blueVotes + redVotes;
  const civicWinner =
    totalVotes === 0
      ? null
      : blueVotes === redVotes
        ? "DRAW"
        : blueVotes > redVotes
          ? "BLUE"
          : "RED";
  const disagreement = civicWinner && verdict.winner !== civicWinner;

  const winnerSideLabel =
    verdict.winner === "BLUE" ? `청 ${blueId ?? ""}` : verdict.winner === "RED" ? `홍 ${redId ?? ""}` : "DRAW";

  if (disagreement) {
    return `🔥 AI vs 시민 의견 불일치! AI는 ${winnerSideLabel} 승, 시민은 다르게 봤다.`;
  }
  if (verdict.winner === "DRAW") {
    return `박빙 매치 — AI 심판도 못 정한 무승부. "${verdict.oneLiner}"`;
  }
  return `${winnerSideLabel} KO. "${verdict.oneLiner}"`;
}

function VerdictBanner({
  verdict,
  blueIdentity,
  redIdentity,
  blueCivicPct,
  redCivicPct,
  totalVotes,
  disagreement,
  civicWinner,
}: {
  verdict: AiVerdict;
  blueIdentity: string | null;
  redIdentity: string | null;
  blueCivicPct: number;
  redCivicPct: number;
  totalVotes: number;
  disagreement: boolean | null;
  civicWinner: "BLUE" | "RED" | "DRAW" | null;
}) {
  const aiWinnerLabel =
    verdict.winner === "DRAW"
      ? "DRAW"
      : verdict.winner === "BLUE"
        ? `청 — ${blueIdentity ?? ""}`
        : `홍 — ${redIdentity ?? ""}`;
  const aiWinnerColor =
    verdict.winner === "BLUE" ? "text-sky-400" : verdict.winner === "RED" ? "text-rose-400" : "text-white/80";

  const civicWinnerLabel =
    totalVotes === 0
      ? "표 없음"
      : civicWinner === "DRAW"
        ? "동률"
        : civicWinner === "BLUE"
          ? "청 우세"
          : "홍 우세";
  const civicWinnerColor =
    civicWinner === "BLUE" ? "text-sky-400" : civicWinner === "RED" ? "text-rose-400" : "text-white/60";

  return (
    <section className="border border-white/20 rounded-2xl p-5 bg-white/5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-white/50">🤖 AI 심판</p>
          <p className={`text-xl font-black mt-1 ${aiWinnerColor}`}>{aiWinnerLabel}</p>
          <p className="text-xs text-white/40 mt-1">
            청 {verdict.blue.total} · 홍 {verdict.red.total}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-white/50">👥 시민 평가</p>
          <p className={`text-xl font-black mt-1 ${civicWinnerColor}`}>{civicWinnerLabel}</p>
          <p className="text-xs text-white/40 mt-1">
            청 {blueCivicPct}% · 홍 {redCivicPct}% ({totalVotes}표)
          </p>
        </div>
      </div>

      {disagreement && (
        <p className="rounded bg-yellow-500/10 border border-yellow-500/30 px-3 py-2 text-sm text-yellow-300">
          ⚠ AI vs 시민 의견 불일치 — 오늘의 논란 매치
        </p>
      )}

      <div className="border-t border-white/10 pt-3">
        <p className="text-xs uppercase tracking-wider text-white/50 mb-1">오늘의 한 줄</p>
        <p className="text-sm text-white/80">&ldquo;{verdict.oneLiner}&rdquo;</p>
        <p className="text-xs text-white/40 mt-1">{verdict.summary}</p>
      </div>
    </section>
  );
}

function RoundSection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-3">
        <h2 className="text-base font-bold">{title}</h2>
        <p className="text-xs text-white/40">{subtitle}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>
    </section>
  );
}

function RoundCard({
  side,
  isMine,
  identity,
  content,
  hideHeader,
}: {
  side: "BLUE" | "RED";
  isMine: boolean;
  identity: string | null;
  content: string | null;
  hideHeader?: boolean;
}) {
  const isBlue = side === "BLUE";
  const borderClass = isBlue ? "border-sky-500/40" : "border-rose-500/40";
  const accentClass = isBlue ? "text-sky-400" : "text-rose-400";
  const label = isBlue ? "청코너" : "홍코너";

  return (
    <article
      className={`border rounded-2xl p-4 bg-white/5 ${borderClass} space-y-2 min-h-[8rem]`}
    >
      <header
        className={`flex items-baseline justify-between ${
          hideHeader ? "sm:hidden" : ""
        }`}
      >
        <p className={`text-xs uppercase tracking-wider ${accentClass}`}>
          {label}
          {isMine && " (나)"}
        </p>
        {identity ? (
          <p className="text-sm font-bold">{identity}</p>
        ) : (
          <HiddenIdentity />
        )}
      </header>
      {content ? (
        <p className="text-white/90 whitespace-pre-wrap text-sm leading-relaxed">
          {content}
        </p>
      ) : (
        <p className="text-white/30 text-sm italic">아직 작성되지 않음</p>
      )}
    </article>
  );
}

function ScoreCard({
  side,
  isMine,
  identity,
  score,
  isWinner,
}: {
  side: "BLUE" | "RED";
  isMine: boolean;
  identity: string | null;
  score: SideScore;
  isWinner: boolean;
}) {
  const isBlue = side === "BLUE";
  const borderClass = isBlue ? "border-sky-500/40" : "border-rose-500/40";
  const accentClass = isBlue ? "text-sky-400" : "text-rose-400";
  const label = isBlue ? "청코너" : "홍코너";

  return (
    <article
      className={`border rounded-2xl p-4 bg-white/5 ${borderClass} space-y-3 ${
        isWinner ? "ring-2 ring-white/40" : ""
      }`}
    >
      <header className="flex items-baseline justify-between">
        <p className={`text-xs uppercase tracking-wider ${accentClass}`}>
          {label}
          {isMine && " (나)"}
          {isWinner && " · 승"}
        </p>
        {identity && <p className="text-sm font-bold">{identity}</p>}
      </header>
      <div className="grid grid-cols-4 gap-2 text-center text-xs">
        <Score label="논리" value={score.logic} />
        <Score label="임팩트" value={score.impact} />
        <Score label="톤" value={score.tone} />
        <Score label="종합" value={score.total} bold />
      </div>
    </article>
  );
}

function Score({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div>
      <p className="text-white/40">{label}</p>
      <p className={bold ? "font-bold text-base text-white" : "text-white/80"}>{value}</p>
    </div>
  );
}
