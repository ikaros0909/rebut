// AI 심판 실행 러너.
//
// 매치가 JUDGING 상태가 되었을 때 호출.
// 단계:
//   1. 매치 로드 (양쪽 입론 + 양쪽 반박)
//   2. judgeMatch() 호출 → AiVerdict
//   3. Match 레코드에 aiVerdict / aiVerdictAt / revealedAt 저장 + status = CLOSED

import { prisma } from "@/lib/prisma";
import { judgeMatch, type AiVerdict } from "@/lib/ai/judge";

export async function runJudgeForMatch(matchId: string): Promise<AiVerdict> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      topic: { select: { title: true } },
      blueSubmission: { select: { content: true } },
      redSubmission: { select: { content: true } },
    },
  });
  if (!match) throw new Error(`Match not found: ${matchId}`);
  if (!match.blueRebuttal || !match.redRebuttal) {
    throw new Error(`Match ${matchId} 는 양쪽 반박이 모두 있어야 채점 가능합니다.`);
  }
  if (match.status === "CLOSED") {
    // 이미 채점됨 — 멱등
    return match.aiVerdict as unknown as AiVerdict;
  }

  const verdict = await judgeMatch({
    topicTitle: match.topic.title,
    blueOpening: match.blueSubmission.content,
    redOpening: match.redSubmission.content,
    blueRebuttal: match.blueRebuttal,
    redRebuttal: match.redRebuttal,
  });

  await prisma.match.update({
    where: { id: matchId },
    data: {
      aiVerdict: verdict as unknown as object,
      aiVerdictAt: new Date(),
      status: "VOTING", // ← 정체는 아직 공개하지 않음. 시민 평가 단계로.
    },
  });

  // 전적 / 정체 추측 정확도 갱신은 CLOSED 시점에 close-runner 가 처리.
  return verdict;
}
