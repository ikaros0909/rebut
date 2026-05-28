import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getActiveTopic } from "@/lib/topics";
import { SubmissionForm } from "./submission-form";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await auth();
  const topic = await getActiveTopic();

  if (!topic) {
    return (
      <Wrapper>
        <h1 className="text-2xl font-bold">오늘의 매치 없음</h1>
        <p className="text-sm text-white/60">곧 새로운 주제가 올라옵니다.</p>
      </Wrapper>
    );
  }

  let mySubmission: { id: string } | null = null;
  let myMatch: { id: string; status: string; hasMyRebuttal: boolean } | null = null;
  let incomingRematches = 0;

  if (session?.user) {
    mySubmission = await prisma.submission.findFirst({
      where: {
        topicId: topic.id,
        authorType: "USER",
        userId: session.user.id,
      },
      select: { id: true },
    });

    // 받은 도전 수 (fulfillment 안 된 것). 이번 라운드에서 입론하면 우선 매칭됨.
    incomingRematches = await prisma.rematchRequest.count({
      where: {
        targetUserId: session.user.id,
        fulfilledAt: null,
      },
    });

    if (mySubmission) {
      // 내 입론이 있는 매치 (블루 또는 레드)
      const m = await prisma.match.findFirst({
        where: {
          topicId: topic.id,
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

  return (
    <Wrapper>
      <header className="space-y-2">
        <p className="text-xs text-white/40 uppercase tracking-wider">
          오늘의 주제 · {topic.scheduledDate.toISOString().slice(0, 10)}
        </p>
        <h1 className="text-3xl sm:text-4xl font-black leading-tight">{topic.title}</h1>
        {topic.description && (
          <p className="text-sm text-white/60 max-w-xl">{topic.description}</p>
        )}
        <span className="inline-block text-xs rounded bg-white/10 px-2 py-0.5 font-mono mt-2">
          {topic.status}
        </span>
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
        <SubmissionForm topicId={topic.id} />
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
