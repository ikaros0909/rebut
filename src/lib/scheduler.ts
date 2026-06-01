// 데일리 스케줄러.
//
// 두 잡:
//   startDay() — 매일 20:00 KST. 가장 가까운 SCHEDULED 주제를 찾아 매칭 실행.
//   closeDay() — 매일 20:00 KST. 24h 라이프사이클 만료된 매치/주제 종료.
//
// 호출 경로:
//   - instrumentation.ts (Next.js 시작 시 cron 등록)
//   - /api/cron/{start-day,close-day} (외부 cron / 수동 트리거)
//
// 추가: syncTopicStatuses() — 매치 상태 기반으로 Topic.status 동기화.
//   - 모든 매치 CLOSED → Topic CLOSED
//   - 매치 중 일부 VOTING + 나머지 CLOSED → Topic VOTING
//   - 매치 중 일부 REBUTTING/JUDGING → Topic REBUTTING

import { prisma } from "@/lib/prisma";
import { runMatchingForTopic } from "@/lib/matching-runner";
import { runCloseForMatch } from "@/lib/close-runner";
import { suggestTopic } from "@/lib/ai/topic-suggest";
import { dailyDropAt } from "@/lib/time";

const FULL_CYCLE_MS = 24 * 60 * 60 * 1000;

export interface StartDayResult {
  topicId: string | null;
  topicTitle?: string;
  reason?: string;
  matching?: Awaited<ReturnType<typeof runMatchingForTopic>>;
}

/**
 * 가장 가까운 미래/오늘 SCHEDULED 주제 중 인간 입론이 있는 첫 주제를 매칭.
 * 인간 입론 0인 주제는 건너뜀.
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
    take: 20,
  });
  if (topics.length === 0) {
    return { topicId: null, reason: "오늘/미래 SCHEDULED 주제 없음" };
  }

  for (const t of topics) {
    const humanCount = await prisma.submission.count({
      where: { topicId: t.id, authorType: "USER" },
    });
    if (humanCount === 0) continue;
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
  topicsSynced: number;
  topicsExpired: number;
  failures: { matchId: string; error: string }[];
  skipped: number;
}

/**
 * 만료된 (scheduledDate + 24h 이전 시작) VOTING 매치를 CLOSED 로 전환.
 * 아직 라이프사이클 만료 안 된 매치는 건드리지 않음.
 *
 * 이후 syncTopicStatuses() 호출로 Topic.status 도 동기화.
 */
export async function closeDay(): Promise<CloseDayResult> {
  const now = new Date();

  // VOTING 매치 중 그 주제의 scheduledDate + 24h 가 지난 것만
  const votingMatches = await prisma.match.findMany({
    where: { status: "VOTING" },
    select: { id: true, topicId: true, topic: { select: { scheduledDate: true } } },
  });

  const failures: { matchId: string; error: string }[] = [];
  let closed = 0;
  let skipped = 0;
  for (const m of votingMatches) {
    const closeAt = new Date(m.topic.scheduledDate.getTime() + FULL_CYCLE_MS);
    if (now < closeAt) {
      skipped++;
      continue;
    }
    try {
      await runCloseForMatch(m.id);
      closed++;
    } catch (e) {
      failures.push({ matchId: m.id, error: (e as Error).message });
    }
  }

  // Topic 단위 status 동기화
  const sync = await syncTopicStatuses();

  // 인간 입론 0 인 채로 라이프사이클 (+24h) 지난 SCHEDULED → EXPIRED 자동 아카이브.
  // 메인/피드 노출에서 제외되고 어드민 토픽 목록에서만 정리 대상으로 보임.
  const expiryThreshold = new Date(now.getTime() - FULL_CYCLE_MS);
  const stale = await prisma.topic.findMany({
    where: {
      status: "SCHEDULED",
      scheduledDate: { lt: expiryThreshold },
    },
    select: { id: true },
  });
  let topicsExpired = 0;
  for (const t of stale) {
    const humans = await prisma.submission.count({
      where: { topicId: t.id, authorType: "USER" },
    });
    if (humans === 0) {
      await prisma.topic.update({ where: { id: t.id }, data: { status: "EXPIRED" } });
      topicsExpired++;
    }
  }

  return {
    matchesClosed: closed,
    topicsClosed: sync.topicsClosed,
    topicsSynced: sync.topicsSynced,
    topicsExpired,
    failures,
    skipped,
  };
}

export interface SyncResult {
  topicsSynced: number;
  topicsClosed: number;
}

export interface AutoTopicResult {
  created: boolean;
  topicId?: string;
  title?: string;
  reason?: string;
}

/**
 * 다음 라운드 (오늘 20:00 KST) 에 토픽이 없으면 AI 로 자동 생성.
 *
 * 멱등:
 *  - 같은 날(KST) 에 어떤 status 든 토픽이 이미 있으면 skip
 *    (CLOSED·EXPIRED 도 포함 — backfill 시 과거 종료 날에 중복 생성 방지)
 *
 * 정책:
 *  - 매일 12:00 KST 쯤 호출하면 8시간 전에 자동 생성
 *  - 수동: /api/cron/auto-topic 으로 어드민 또는 외부 cron 호출 가능
 *  - daysOffset: 음수면 과거 날짜 backfill 용. 기본 0 = 오늘.
 */
export async function autoCreateNextTopic(
  options: { daysOffset?: number } = {},
): Promise<AutoTopicResult> {
  const daysOffset = options.daysOffset ?? 0;
  // 오늘 자정~내일 자정 (KST 기준 — UTC 로 변환)
  // 단순화: 그 날 20:00 KST (= dailyDropAt(daysOffset)) 를 타겟으로
  const target = dailyDropAt(daysOffset);
  const dayStart = new Date(target);
  dayStart.setUTCHours(target.getUTCHours() - target.getUTCHours()); // UTC 자정으로
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

  // 같은 날 토픽이 있으면 skip (status 무관 — 중복 생성 방지)
  const existing = await prisma.topic.findFirst({
    where: {
      scheduledDate: { gte: dayStart, lt: dayEnd },
    },
    select: { id: true, title: true, status: true },
  });
  if (existing) {
    return {
      created: false,
      reason: `같은 날 이미 토픽 있음 (status=${existing.status}): "${existing.title}"`,
    };
  }

  // AI 로 주제 생성 — target(오늘 20:00 KST) 시점의 캘린더 컨텍스트를 함께 주입
  const suggestion = await suggestTopic({ targetDate: target });

  const topic = await prisma.topic.create({
    data: {
      title: suggestion.title,
      description: suggestion.description,
      scheduledDate: target,
      status: "SCHEDULED",
    },
    select: { id: true, title: true },
  });

  return { created: true, topicId: topic.id, title: topic.title };
}

/**
 * 매치 상태 기반으로 Topic.status 자동 전이.
 *
 * 규칙 (활성 주제만 대상; CLOSED 는 skip):
 *  - 매치 0개: 변경 없음
 *  - 모든 매치 CLOSED: Topic → CLOSED
 *  - 매치 중 VOTING 있고 REBUTTING 없음: Topic → VOTING
 *  - 매치 중 REBUTTING/JUDGING/PAIRED 있음: Topic → REBUTTING
 */
export async function syncTopicStatuses(): Promise<SyncResult> {
  const topics = await prisma.topic.findMany({
    where: {
      status: { in: ["SCHEDULED", "COLLECTING", "MATCHING", "REBUTTING", "VOTING"] },
    },
    select: {
      id: true,
      status: true,
      matches: { select: { status: true } },
    },
  });

  let synced = 0;
  let topicsClosed = 0;

  for (const t of topics) {
    if (t.matches.length === 0) continue;
    const allClosed = t.matches.every((m) => m.status === "CLOSED");
    const hasPending = t.matches.some(
      (m) => m.status === "PAIRED" || m.status === "REBUTTING" || m.status === "JUDGING",
    );
    const hasVoting = t.matches.some((m) => m.status === "VOTING");

    let next: typeof t.status | null = null;
    if (allClosed) next = "CLOSED";
    else if (hasPending) next = "REBUTTING";
    else if (hasVoting) next = "VOTING";

    if (next && next !== t.status) {
      await prisma.topic.update({ where: { id: t.id }, data: { status: next } });
      synced++;
      if (next === "CLOSED") topicsClosed++;
    }
  }

  return { topicsSynced: synced, topicsClosed };
}
