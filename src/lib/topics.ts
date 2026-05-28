import { prisma } from "@/lib/prisma";

/**
 * "입론 받을 주제" 1개. /today 가 사용.
 *
 * 우선순위:
 *  1. 현재 입론 수집 단계 (SCHEDULED / COLLECTING) 주제 중 가장 가까운 미래의 것
 *     - 사용자가 지금 입론하면 다음 매칭에 들어감
 *  2. 없으면 null (오늘 입론 받을 주제 없음)
 *
 * 진행 중 (MATCHING/REBUTTING/VOTING) 주제는 입론 받지 않음 → 별도로 표시.
 */
export async function getTopicForOpening() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  return prisma.topic.findFirst({
    where: {
      scheduledDate: { gte: start },
      status: { in: ["SCHEDULED", "COLLECTING"] },
    },
    orderBy: { scheduledDate: "asc" },
  });
}

/**
 * "진행 중 (시민 평가) 주제" 1개. 별도 안내용.
 */
export async function getTopicInVoting() {
  return prisma.topic.findFirst({
    where: { status: "VOTING" },
    orderBy: { scheduledDate: "desc" },
  });
}

/**
 * 하위호환 (기존 호출). 입론 받을 주제 우선, 없으면 진행 중.
 * 새 코드는 위 두 함수를 명시적으로 호출하는 것을 권장.
 */
export async function getActiveTopic() {
  return (await getTopicForOpening()) ?? (await getTopicInVoting());
}
