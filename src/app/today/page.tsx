import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTopicForOpening, getTopicInVoting } from "@/lib/topics";
import { SubmissionForm } from "./submission-form";
import { Countdown } from "@/components/countdown";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await auth();
  const [openingTopic, votingTopic] = await Promise.all([
    getTopicForOpening(),
    getTopicInVoting(),
  ]);

  // 내가 참여한 매치들 (현재 진행 중인 것 — PAIRED/REBUTTING/JUDGING/VOTING)
  // 주제 단계와 무관하게 본인 액션 필요할 수 있음 → 최상단에 강조 노출.
  const myUserId = session?.user?.id;
  const myActiveMatches = myUserId
    ? await prisma.match.findMany({
        where: {
          status: { in: ["PAIRED", "REBUTTING", "JUDGING", "VOTING"] },
          OR: [
            { blueSubmission: { userId: myUserId } },
            { redSubmission: { userId: myUserId } },
          ],
        },
        select: {
          id: true,
          status: true,
          blueRebuttal: true,
          redRebuttal: true,
          blueSubmission: { select: { userId: true } },
          redSubmission: { select: { userId: true } },
          topic: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  if (!openingTopic && !votingTopic && myActiveMatches.length === 0) {
    return (
      <Wrapper>
        <h1 className="text-2xl font-bold">오늘 활성화된 주제가 없습니다</h1>
        <p className="text-sm text-white/60">곧 다음 주제가 올라옵니다.</p>
      </Wrapper>
    );
  }

  let mySubmission: { id: string; content: string; createdAt: Date } | null = null;
  let myMatch: { id: string; status: string; hasMyRebuttal: boolean } | null = null;
  if (session?.user && openingTopic) {
    mySubmission = await prisma.submission.findFirst({
      where: {
        topicId: openingTopic.id,
        authorType: "USER",
        userId: session.user.id,
      },
      select: { id: true, content: true, createdAt: true },
    });
    if (mySubmission) {
      const m = await prisma.match.findFirst({
        where: {
          topicId: openingTopic.id,
          OR: [
            { blueSubmissionId: mySubmission.id },
            { redSubmissionId: mySubmission.id },
          ],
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
        const iAmBlue = m.blueSubmissionId === mySubmission.id;
        myMatch = {
          id: m.id,
          status: m.status,
          hasMyRebuttal: iAmBlue ? !!m.blueRebuttal : !!m.redRebuttal,
        };
      }
    }
  }

  let incomingRematches = 0;
  if (session?.user) {
    incomingRematches = await prisma.rematchRequest.count({
      where: { targetUserId: session.user.id, fulfilledAt: null },
    });
  }

  return (
    <Wrapper>
      {/* 본인이 참여한 진행 중 매치 — 최우선 안내 */}
      {myActiveMatches.length > 0 && myUserId && (
        <section className="mb-8 space-y-3">
          <p className="text-xs uppercase tracking-wider text-white/40">
            내가 참여한 진행 중 매치
          </p>
          {myActiveMatches.map((m) => {
            const iAmBlue = m.blueSubmission.userId === myUserId;
            const myRebuttal = iAmBlue ? m.blueRebuttal : m.redRebuttal;
            return (
              <MyActiveMatchCard
                key={m.id}
                matchId={m.id}
                topicTitle={m.topic.title}
                topicId={m.topic.id}
                status={m.status}
                hasMyRebuttal={!!myRebuttal}
                mySide={iAmBlue ? "BLUE" : "RED"}
              />
            );
          })}
        </section>
      )}

      {/* 진행 중인 매치 안내 (시민 평가 단계) */}
      {votingTopic && (
        <section className="mb-8 rounded-2xl border border-rose-500/40 bg-rose-500/[0.06] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-400">
              <span className="absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75 animate-ping" />
            </span>
            지금 진행 중 · 시민 평가 단계
          </div>
          <h2 className="text-xl font-bold leading-snug">{votingTopic.title}</h2>
          <p className="text-sm text-white/60">
            정체는 매치 종료 시 공개됩니다. 매치를 보고 누가 더 잘했는지 + 누가 AI 인지 추측해보세요.
          </p>
          <div className="flex gap-2">
            <Link
              href={`/topic/${votingTopic.id}`}
              className="rounded-lg bg-white text-black font-bold px-4 py-2 text-sm hover:bg-white/90"
            >
              관전하기 →
            </Link>
          </div>
        </section>
      )}

      {/* 입론 받는 주제 */}
      {openingTopic ? (
        <>
          <header className="space-y-2">
            <p className="text-xs text-white/40 uppercase tracking-wider">
              📅 다음 라운드 · {openingTopic.scheduledDate.toISOString().slice(0, 10)} · 입론 수집 중
            </p>
            <h1 className="text-3xl sm:text-4xl font-black leading-tight">{openingTopic.title}</h1>
            {openingTopic.description && (
              <p className="text-sm text-white/60 max-w-xl">{openingTopic.description}</p>
            )}
          </header>

          {session && incomingRematches > 0 && !mySubmission && (
            <div className="mt-6 rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm">
              🥊 <span className="font-bold">받은 도전 {incomingRematches}건.</span>{" "}
              이번 라운드에 입론을 제출하면 도전자와 우선 매칭됩니다.
            </div>
          )}

          <hr className="border-white/10 my-8" />

          {!session ? (
            <div className="space-y-4">
              <p className="text-white/70">참여하려면 로그인이 필요합니다.</p>
              <Link
                href={`/sign-in?callbackUrl=/today`}
                className="inline-block rounded-lg bg-white text-black font-bold px-5 py-2.5"
              >
                로그인하고 입론하기
              </Link>
            </div>
          ) : myMatch ? (
            <MatchedView matchId={myMatch.id} hasMyRebuttal={myMatch.hasMyRebuttal} />
          ) : mySubmission ? (
            <WaitingForMatch
              topic={openingTopic}
              mySubmission={mySubmission}
              votingTopicId={votingTopic?.id}
            />
          ) : (
            <SubmissionForm topicId={openingTopic.id} />
          )}
        </>
      ) : (
        <div className="text-center py-8 text-white/60">
          <p>지금 입론할 수 있는 주제가 없습니다. 위의 진행 중 매치를 관전해보세요.</p>
        </div>
      )}
    </Wrapper>
  );
}

// ─── 본인 참여 진행 중 매치 카드 — 페이지 상단 강조 ─────────

function MyActiveMatchCard({
  matchId,
  topicTitle,
  topicId,
  status,
  hasMyRebuttal,
  mySide,
}: {
  matchId: string;
  topicTitle: string;
  topicId: string;
  status: string;
  hasMyRebuttal: boolean;
  mySide: "BLUE" | "RED";
}) {
  // 상태별 액션 컨텍스트
  let urgent = false;
  let badge = "";
  let badgeColor = "";
  let hint = "";
  let cta = "내 매치 보기";

  if (status === "PAIRED" || (status === "REBUTTING" && !hasMyRebuttal)) {
    urgent = true;
    badge = "⚡ 반박 필요";
    badgeColor = "bg-amber-500/15 border-amber-500/40 text-amber-300";
    hint = "상대 입론을 보고 60초 안에 반박을 작성하세요.";
    cta = "반박하러 가기 →";
  } else if (status === "REBUTTING" && hasMyRebuttal) {
    badge = "✓ 반박 완료";
    badgeColor = "bg-emerald-500/15 border-emerald-500/40 text-emerald-300";
    hint = "상대 반박 / 심판 채점을 기다리는 중.";
    cta = "내 매치 보기";
  } else if (status === "JUDGING") {
    badge = "심판 채점 중";
    badgeColor = "bg-white/10 border-white/20 text-white/70";
    hint = "AI 심판이 채점 중입니다. 곧 시민 평가 단계로 넘어갑니다.";
    cta = "내 매치 보기";
  } else if (status === "VOTING") {
    badge = "🎭 시민 평가 중";
    badgeColor = "bg-rose-500/15 border-rose-500/40 text-rose-300";
    hint = "시민들이 매치를 평가하고 정체를 추측하는 중. 정체 공개 시점까지 대기.";
    cta = "내 매치 보기";
  }

  const sideColor = mySide === "BLUE" ? "text-sky-300" : "text-rose-300";
  const sideLabel = mySide === "BLUE" ? "청코너" : "홍코너";
  const borderClass = urgent
    ? "border-amber-500/40 bg-amber-500/[0.04]"
    : "border-white/15 bg-white/[0.03]";

  return (
    <div className={`rounded-2xl border ${borderClass} p-5 space-y-3`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-bold uppercase tracking-wider border ${badgeColor}`}>
          {badge}
        </span>
        <span className={`font-bold ${sideColor}`}>{sideLabel} (나)</span>
        <Link
          href={`/topic/${topicId}`}
          className="text-white/40 hover:text-white ml-auto"
        >
          주제 →
        </Link>
      </div>
      <h2 className="text-lg font-bold leading-snug">{topicTitle}</h2>
      <p className="text-sm text-white/70">{hint}</p>
      <Link
        href={`/match/${matchId}`}
        className={`inline-block rounded-lg font-bold px-5 py-2.5 text-sm ${
          urgent
            ? "bg-amber-500 text-black hover:bg-amber-400"
            : "bg-white text-black hover:bg-white/90"
        }`}
      >
        {cta}
      </Link>
    </div>
  );
}

// ─── 매칭 완료 후 — 본인 매치 안내 (입론 주제 안에서) ─────────

function MatchedView({ matchId, hasMyRebuttal }: { matchId: string; hasMyRebuttal: boolean }) {
  return (
    <div className="space-y-4">
      <p className="text-lg font-bold">매칭 완료 — 링 위로</p>
      <p className="text-sm text-white/60">
        {hasMyRebuttal
          ? "반박 제출 완료. 상대 반박 / 심판 채점을 기다리세요."
          : "상대의 입론을 보고 60초 안에 반박을 작성하세요."}
      </p>
      <Link
        href={`/match/${matchId}`}
        className="inline-block rounded-lg bg-white text-black font-bold px-5 py-2.5"
      >
        {hasMyRebuttal ? "내 매치 보기" : "반박하러 가기"}
      </Link>
    </div>
  );
}

// ─── 입론 제출 후 — 매칭 대기 안내 (풍부 버전) ───────────────

function WaitingForMatch({
  topic,
  mySubmission,
  votingTopicId,
}: {
  topic: { scheduledDate: Date; title: string };
  mySubmission: { content: string };
  votingTopicId?: string;
}) {
  const matchingAt = topic.scheduledDate; // D-Day 20:00 KST
  const rebuttalEndsAt = new Date(matchingAt.getTime() + 2 * 60 * 60 * 1000); // +2h
  const revealAt = new Date(matchingAt.getTime() + 24 * 60 * 60 * 1000); // +24h

  return (
    <div className="space-y-6">
      {/* 1. 완료 확인 */}
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/[0.06] p-5 space-y-2">
        <div className="flex items-center gap-2 text-emerald-300 font-bold">
          <span className="text-xl">✓</span>
          <span>입론 제출 완료</span>
        </div>
        <p className="text-sm text-white/70">
          제출 후엔 수정·취소가 안 됩니다. 매칭 시점에 상대 1명과 자동 페어링됩니다.
        </p>
      </div>

      {/* 2. 매칭까지 카운트다운 */}
      <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <p className="text-xs uppercase tracking-wider text-white/40">매칭 시작까지</p>
          <p className="text-xs text-white/40">
            {fmtKst(matchingAt)} KST
          </p>
        </div>
        <Countdown targetIso={matchingAt.toISOString()} className="text-4xl font-black" />
      </div>

      {/* 3. 앞으로의 진행 — 타임라인 */}
      <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-5 space-y-4">
        <p className="text-xs uppercase tracking-wider text-white/40">앞으로의 진행 (자동)</p>
        <ol className="space-y-3 text-sm">
          <TimelineStep
            time={fmtKst(matchingAt)}
            label="매칭"
            description="상대 1명과 자동 페어링. 매치 페이지가 열리고, 상대 입론이 노출됩니다. (정체는 숨김)"
          />
          <TimelineStep
            time={`${fmtKst(matchingAt)} ~ ${fmtKst(rebuttalEndsAt)}`}
            label="반박 작성 (2시간 윈도우)"
            description="상대 입론을 보고 60초 안에 반박을 작성. 시간 내 미작성 시 자동 기권 처리. (참고: 60초 타이머는 매치 페이지 입장 후 작성 시작 시점부터)"
          />
          <TimelineStep
            time={`${fmtKst(rebuttalEndsAt)} ~ ${fmtKst(revealAt)}`}
            label="시민 평가 (~22시간)"
            description="다른 시민들이 매치를 보고 청·홍 중 누가 더 잘했는지 + 누가 AI인지 추측 투표. 그 동안 정체는 계속 숨김."
          />
          <TimelineStep
            time={fmtKst(revealAt)}
            label="정체 공개 + 결과"
            description="청·홍의 정체가 공개되고 최종 결과 카드가 생성됩니다. 결과는 트위터·SNS에 공유 가능."
            last
          />
        </ol>
      </div>

      {/* 4. 그동안 할 수 있는 일 */}
      <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-5 space-y-3">
        <p className="text-xs uppercase tracking-wider text-white/40">기다리는 동안</p>
        <ul className="space-y-2 text-sm">
          {votingTopicId && (
            <li>
              <Link
                href={`/topic/${votingTopicId}`}
                className="text-white/80 hover:text-white underline underline-offset-2"
              >
                🔴 진행 중인 매치 관전·투표
              </Link>{" "}
              <span className="text-white/40">— 시민 평가 단계에 참여 (정체 추측 정확도가 올라감)</span>
            </li>
          )}
          <li>
            <Link href="/feed" className="text-white/80 hover:text-white underline underline-offset-2">
              📰 최근 매치 둘러보기
            </Link>{" "}
            <span className="text-white/40">— 이전 매치들의 명대사와 결과 카드</span>
          </li>
          <li>
            <Link
              href="/leaderboard"
              className="text-white/80 hover:text-white underline underline-offset-2"
            >
              🏆 랭킹 보기
            </Link>{" "}
            <span className="text-white/40">— 파이터 / 심판 TOP</span>
          </li>
        </ul>
      </div>

      {/* 5. 내 입론 미리보기 */}
      <details className="rounded-2xl border border-white/15 bg-white/[0.03] p-5">
        <summary className="cursor-pointer text-xs uppercase tracking-wider text-white/40 hover:text-white/70">
          내가 제출한 입론 보기
        </summary>
        <p className="mt-3 text-sm text-white/80 whitespace-pre-wrap leading-relaxed">
          {mySubmission.content}
        </p>
      </details>
    </div>
  );
}

function TimelineStep({
  time,
  label,
  description,
  last,
}: {
  time: string;
  label: string;
  description: string;
  last?: boolean;
}) {
  return (
    <li className="relative pl-6">
      <span className="absolute left-0 top-1.5 inline-flex h-3 w-3 rounded-full bg-white/70" />
      {!last && (
        <span className="absolute left-[5px] top-5 bottom-[-10px] w-px bg-white/15" />
      )}
      <div className="space-y-0.5">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="font-bold text-white/90">{label}</span>
          <span className="font-mono text-xs text-white/40">{time}</span>
        </div>
        <p className="text-xs text-white/55 leading-relaxed">{description}</p>
      </div>
    </li>
  );
}

function fmtKst(d: Date): string {
  // UTC → KST (UTC+9)
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const day = String(kst.getUTCDate()).padStart(2, "0");
  const hh = String(kst.getUTCHours()).padStart(2, "0");
  const mm = String(kst.getUTCMinutes()).padStart(2, "0");
  return `${m}/${day} ${hh}:${mm}`;
}

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 px-6 py-12">
      <div className="max-w-2xl mx-auto">{children}</div>
    </main>
  );
}
