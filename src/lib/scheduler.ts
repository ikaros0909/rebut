// 데일리 스케줄러.
//
// 두 잡:
//   startDay() — 매일 20:00 KST. 가장 가까운 SCHEDULED 주제를 찾아 매칭 실행.
//   closeDay() — 매일 22:00 KST. 모든 VOTING 매치 → CLOSED. Topic 도 자동 close.
//
// 호출 경로:
//   - instrumentation.ts (Next.js 시작 시 cron 등록)
//   - /api/cron/{start-day,close-day} (외부 cron / 수동 트리거)

import { prisma } from "@/lib/prisma";
import { runMatchingForTopic } from "@/lib/matching-runner";
import { runCloseForMatch } from "@/lib/close-runner";

export interface StartDayResult {
  topicId: string | null;
  topicTitle?: string;
  reason?: string;
  matching?: Awaited<ReturnType<typeof runMatchingForTopic>>;
}

/**
 * 가장 가까운 미래/오늘 SCHEDULED 주제 중 인간 입론이 있는 첫 주제를 매칭.
 * 인간 입론 0인 주제는 건너뜀 (운영자가 별도로 정리할 때까지 cron 막지 않음).
 */
export async function startDay(): Promise<StartDayResult> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const topics = await prisma.topic.findMany({
    where: {
      scheduledDate: { gte: start },
      status: "SCHEDULED",
    },
    orderBy: { scheduledDate: "asc" },
    take: 20, // 안전 상한
  });
  if (topics.length === 0) {
    return { topicId: null, reason: "오늘/미래 SCHEDULED 주제 없음" };
  }

  for (const t of topics) {
    const humanCount = await prisma.submission.count({
      where: { topicId: t.id, authorType: "USER" },
    });
    if (humanCount === 0) continue; // 다음 주제 시도
    const matching = await runMatchingForTopic(t.id);
    return { topicId: t.id, topicTitle: t.title, matching };
  }

  return {
    topicId: null,
    reason: `SCHEDULED 주제 ${topics.length}건 모두 인간 입론 0 — 매칭 보류`,
  };
}

export interface CloseDayResult {
  matchesClosed: number;
  topicsClosed: number;
  failures: { matchId: string; error: string }[];
}

/**
 * 모든 VOTING 매치를 CLOSED 로 전환. 그 매치의 Topic 도 자동 close (모든 매치가 CLOSED 면).
 */
export async function closeDay(): Promise<CloseDayResult> {
  const votingMatches = await prisma.match.findMany({
    where: { status: "VOTING" },
    select: { id: true, topicId: true },
  });

  const failures: { matchId: string; error: string }[] = [];
  let closed = 0;
  for (const m of votingMatches) {
    try {
      await runCloseForMatch(m.id);
      closed++;
    } catch (e) {
      failures.push({ matchId: m.id, error: (e as Error).message });
    }
  }

  // 영향 받은 Topic 들 중, 모든 매치가 CLOSED 인 것은 Topic 도 CLOSED 로 전이
  const affectedTopicIds = Array.from(new Set(votingMatches.map((m) => m.topicId)));
  let topicsClosed = 0;
  for (const topicId of affectedTopicIds) {
    const remainingOpen = await prisma.match.count({
      where: { topicId, status: { not: "CLOSED" } },
    });
    if (remainingOpen === 0) {
      await prisma.topic.update({ where: { id: topicId }, data: { status: "CLOSED" } });
      topicsClosed++;
    }
  }

  return { matchesClosed: closed, topicsClosed, failures };
}
