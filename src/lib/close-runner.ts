// 매치 종료 러너.
// VOTING 단계의 매치를 CLOSED 로 전이하며:
//   1. blueVoteCount / redVoteCount 집계
//   2. revealedAt 설정
//   3. status = CLOSED
//   4. 전적 갱신 (User.wins/losses, Bot.wins/losses)
//   5. 심판 정체성 갱신 (User.judgeCorrect/judgeTotal — AI 식별 정확도)

import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";

export async function runCloseForMatch(matchId: string): Promise<{
  blueVoteCount: number;
  redVoteCount: number;
  judgesGraded: number;
}> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      blueSubmission: { select: { authorType: true, userId: true, botId: true } },
      redSubmission: { select: { authorType: true, userId: true, botId: true } },
      votes: {
        select: {
          voterId: true,
          choice: true,
          guessedBlueIsAi: true,
          guessedRedIsAi: true,
        },
      },
    },
  });
  if (!match) throw new Error(`Match not found: ${matchId}`);
  if (match.status === "CLOSED") {
    return {
      blueVoteCount: match.blueVoteCount,
      redVoteCount: match.redVoteCount,
      judgesGraded: 0,
    };
  }
  if (match.status !== "VOTING") {
    throw new Error(`매치를 종료할 수 없는 상태입니다: ${match.status}`);
  }

  const verdict = match.aiVerdict as unknown as AiVerdict | null;

  // 시민 표 집계
  const blueVoteCount = match.votes.filter((v) => v.choice === "BLUE").length;
  const redVoteCount = match.votes.filter((v) => v.choice === "RED").length;

  // 정체
  const blueIsAi = match.blueSubmission.authorType === "BOT";
  const redIsAi = match.redSubmission.authorType === "BOT";

  // 심판 정체성 — 추측 점수 계산
  // 각 매치당 BLUE 추측 + RED 추측 = 2점 평가 가능. (양측 다 맞춰야 2점)
  // judgeTotal 은 매치 수 (양측 정답 갯수의 분모는 2*N).
  // MVP 단순화: 매치당 + judgeTotal += 2, judgeCorrect += 정답 수.
  const judgeOps: Promise<unknown>[] = [];
  let graded = 0;
  for (const v of match.votes) {
    const blueGuess = v.guessedBlueIsAi;
    const redGuess = v.guessedRedIsAi;
    if (blueGuess === null && redGuess === null) continue; // 추측 안 함 → 통계 제외
    let correct = 0;
    let total = 0;
    if (blueGuess !== null) {
      total++;
      if (blueGuess === blueIsAi) correct++;
    }
    if (redGuess !== null) {
      total++;
      if (redGuess === redIsAi) correct++;
    }
    if (total === 0) continue;
    judgeOps.push(
      prisma.user.update({
        where: { id: v.voterId },
        data: {
          judgeCorrect: { increment: correct },
          judgeTotal: { increment: total },
        },
      }),
    );
    graded++;
  }

  // 전적 (AI 심판 결과 기반)
  const winOps: Promise<unknown>[] = [];
  function recordResult(side: "BLUE" | "RED", isWin: boolean) {
    const sub = side === "BLUE" ? match!.blueSubmission : match!.redSubmission;
    const data = isWin ? { wins: { increment: 1 } } : { losses: { increment: 1 } };
    if (sub.authorType === "USER" && sub.userId) {
      winOps.push(prisma.user.update({ where: { id: sub.userId }, data }));
    } else if (sub.authorType === "BOT" && sub.botId) {
      winOps.push(prisma.bot.update({ where: { id: sub.botId }, data }));
    }
  }
  if (verdict?.winner === "BLUE") {
    recordResult("BLUE", true);
    recordResult("RED", false);
  } else if (verdict?.winner === "RED") {
    recordResult("BLUE", false);
    recordResult("RED", true);
  }

  // 매치 종료
  await prisma.match.update({
    where: { id: matchId },
    data: {
      blueVoteCount,
      redVoteCount,
      revealedAt: new Date(),
      status: "CLOSED",
    },
  });

  await Promise.all([...judgeOps, ...winOps]);

  return { blueVoteCount, redVoteCount, judgesGraded: graded };
}
