import { prisma } from "@/lib/prisma";

/**
 * "오늘의 주제" 1개를 결정한다.
 *
 * 우선순위:
 *  1. 현재 진행 중인 (COLLECTING/MATCHING/REBUTTING/VOTING) 주제 — createdAt desc
 *     (매칭이 시작되면 그 주제가 끝날 때까지 /today 에 고정)
 *  2. 없으면 오늘/미래의 SCHEDULED 중 가장 가까운 날짜
 *  3. 그것도 없으면 null
 *
 * MVP 단계 가정: 동시에 진행 중인 주제는 1개. 향후 시즌제·복수 매치 도입 시 정책 재검토.
 */
export async function getActiveTopic() {
  const inProgress = await prisma.topic.findFirst({
    where: {
      status: { in: ["COLLECTING", "MATCHING", "REBUTTING", "VOTING"] },
    },
    orderBy: { createdAt: "desc" },
  });
  if (inProgress) return inProgress;

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return prisma.topic.findFirst({
    where: {
      scheduledDate: { gte: start },
      status: "SCHEDULED",
    },
    orderBy: { scheduledDate: "asc" },
  });
}
