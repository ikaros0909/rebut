import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTopicForOpening, getTopicInVoting } from "@/lib/topics";
import { SubmissionForm } from "./submission-form";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await auth();
  const [openingTopic, votingTopic] = await Promise.all([
    getTopicForOpening(),
    getTopicInVoting(),
  ]);

  // 어느 주제도 활성화 안 됨
  if (!openingTopic && !votingTopic) {
    return (
      <Wrapper>
        <h1 className="text-2xl font-bold">오늘 활성화된 주제가 없습니다</h1>
        <p className="text-sm text-white/60">곧 다음 주제가 올라옵니다.</p>
      </Wrapper>
    );
  }

  // 본인이 입론한 적 있는지, 본인 매치는 어떤 상태인지
  let mySubmission: { id: string } | null = null;
  let myMatch: { id: string; status: string; hasMyRebuttal: boolean } | null = null;
  if (session?.user && openingTopic) {
    mySubmission = await prisma.submission.findFirst({
      where: {
        topicId: openingTopic.id,
        authorType: "USER",
        userId: session.user.id,
      },
      select: { id: true },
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

  // 받은 도전장
  let incomingRematches = 0;
  if (session?.user) {
    incomingRematches = await prisma.rematchRequest.count({
      where: { targetUserId: session.user.id, fulfilledAt: null },
    });
  }

  return (
    <Wrapper>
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

      {/* 입론 받는 주제 (오늘 진행 예정) */}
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
            <div className="space-y-4">
              <p className="text-lg font-bold">매칭 완료 — 링 위로</p>
              <p className="text-sm text-white/60">
                {myMatch.hasMyRebuttal
                  ? "반박 제출 완료. 상대 반박 / 심판 채점을 기다리세요."
                  : "상대의 입론을 보고 60초 안에 반박을 작성하세요."}
              </p>
              <Link
                href={`/match/${myMatch.id}`}
                className="inline-block rounded-lg bg-white text-black font-bold px-5 py-2.5"
              >
                {myMatch.hasMyRebuttal ? "내 매치 보기" : "반박하러 가기"}
              </Link>
            </div>
          ) : mySubmission ? (
            <div className="space-y-3">
              <p className="text-lg font-bold">입론 제출 완료</p>
              <p className="text-sm text-white/60">
                매칭이 진행되면 매치 페이지가 열립니다.
              </p>
            </div>
          ) : (
            <SubmissionForm topicId={openingTopic.id} />
          )}
        </>
      ) : (
        // 입론 주제 없고 진행 중 매치만 있는 경우
        <div className="text-center py-8 text-white/60">
          <p>지금 입론할 수 있는 주제가 없습니다. 위의 진행 중 매치를 관전해보세요.</p>
        </div>
      )}
    </Wrapper>
  );
}

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 px-6 py-12">
      <div className="max-w-2xl mx-auto">{children}</div>
    </main>
  );
}
