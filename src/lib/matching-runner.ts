// 매칭 실행 러너.
// planMatches 결과를 받아 봇 입론을 생성하고, Match 레코드를 만든다.
//
// 흐름:
//   1. topic 상태를 MATCHING 으로 전환
//   2. 인간 입론 목록 조회 → planMatches() 호출
//   3. 모든 봇 슬롯에 대해 봇 입론 병렬 생성 (createBotOpeningSubmission)
//   4. PlannedMatch[] 를 Match 레코드로 변환 + DB 저장 (트랜잭션)
//   5. topic 상태를 REBUTTING 으로 전환
//   6. 결과 통계 반환

import { prisma } from "@/lib/prisma";
import { PERSONAS } from "@/lib/ai/personas";
import { planMatches, type PlannedMatch } from "@/lib/matching";
import { createBotOpeningSubmission, createBotRebuttal } from "@/lib/bot-runner";
import { runJudgeForMatch } from "@/lib/judge-runner";

export interface RunMatchingResult {
  topicId: string;
  matchesCreated: number;
  botSubmissionsCreated: number;
  botRebuttalsCreated: number;
  rematchesFulfilled: number;
  breakdown: { HUMAN_HUMAN: number; HUMAN_BOT: number; BOT_BOT: number };
  durationMs: number;
}

/**
 * 활성 RematchRequest 를 처리해 우선 매치를 생성한다.
 * 반환: 만들어진 매치 + 사용된 인간 입론 ID 집합 + 채워준 도전 ID 목록 + 생성된 봇 입론 수.
 */
async function resolveRematches(topicId: string): Promise<{
  priorityMatches: { blueSubmissionId: string; redSubmissionId: string }[];
  usedHumanSubIds: Set<string>;
  fulfilledRematchIds: string[];
  botSubmissionsCreated: number;
}> {
  // 이번 topic 의 인간 입론 (userId → submission)
  const humanSubs = await prisma.submission.findMany({
    where: { topicId, authorType: "USER" },
    select: { id: true, userId: true, stance: true },
  });
  const userIdToSub = new Map<string, { id: string; stance: "FOR" | "AGAINST" | "NEUTRAL" | null }>();
  for (const s of humanSubs) {
    if (s.userId) userIdToSub.set(s.userId, { id: s.id, stance: s.stance });
  }
  const userIdToSubId = new Map(
    Array.from(userIdToSub.entries()).map(([uid, v]) => [uid, v.id]),
  );
  if (userIdToSubId.size === 0) {
    return {
      priorityMatches: [],
      usedHumanSubIds: new Set(),
      fulfilledRematchIds: [],
      botSubmissionsCreated: 0,
    };
  }

  // 활성 도전 (requester 가 이번 topic 에 입론한 경우만)
  const rematches = await prisma.rematchRequest.findMany({
    where: {
      fulfilledAt: null,
      requesterId: { in: Array.from(userIdToSubId.keys()) },
    },
    include: {
      originMatch: {
        include: {
          blueSubmission: {
            select: { authorType: true, userId: true, botId: true, bot: { select: { personaName: true } } },
          },
          redSubmission: {
            select: { authorType: true, userId: true, botId: true, bot: { select: { personaName: true } } },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" }, // 먼저 보낸 도전이 우선
  });

  const priorityMatches: { blueSubmissionId: string; redSubmissionId: string }[] = [];
  const usedHumanSubIds = new Set<string>();
  const fulfilledIds: string[] = [];
  let botSubsCreated = 0;

  for (const req of rematches) {
    const requesterSubId = userIdToSubId.get(req.requesterId);
    if (!requesterSubId || usedHumanSubIds.has(requesterSubId)) continue;

    const origin = req.originMatch;
    const requesterWasBlue = origin.blueSubmission.userId === req.requesterId;
    const opponentSub = requesterWasBlue ? origin.redSubmission : origin.blueSubmission;

    if (opponentSub.authorType === "BOT") {
      // 같은 봇으로 새 입론 생성 → 페어링. 봇은 도전자(인간) stance 반대로.
      const personaName = opponentSub.bot?.personaName;
      const personaIndex = PERSONAS.findIndex((p) => p.personaName === personaName);
      if (personaIndex < 0) continue;

      const requesterStance = userIdToSub.get(req.requesterId)?.stance ?? null;
      const force: "FOR" | "AGAINST" =
        requesterStance === "FOR" ? "AGAINST" : "FOR";

      const newBotSub = await createBotOpeningSubmission({
        topicId,
        personaIndex,
        forceStance: force,
      });
      botSubsCreated++;

      priorityMatches.push({
        blueSubmissionId: requesterSubId,
        redSubmissionId: newBotSub.submissionId,
      });
      usedHumanSubIds.add(requesterSubId);
      fulfilledIds.push(req.id);
    } else if (opponentSub.authorType === "USER" && opponentSub.userId) {
      const opponentSubId = userIdToSubId.get(opponentSub.userId);
      if (!opponentSubId || usedHumanSubIds.has(opponentSubId)) continue;

      priorityMatches.push({
        blueSubmissionId: requesterSubId,
        redSubmissionId: opponentSubId,
      });
      usedHumanSubIds.add(requesterSubId);
      usedHumanSubIds.add(opponentSubId);
      fulfilledIds.push(req.id);
    }
    // else: opponent type 이 USER 이지만 userId 가 null 인 비정상 케이스 → skip
  }

  // fulfilledAt 업데이트
  if (fulfilledIds.length > 0) {
    await prisma.rematchRequest.updateMany({
      where: { id: { in: fulfilledIds } },
      data: { fulfilledAt: new Date() },
    });
  }

  return {
    priorityMatches,
    usedHumanSubIds,
    fulfilledRematchIds: fulfilledIds,
    botSubmissionsCreated: botSubsCreated,
  };
}

export async function runMatchingForTopic(topicId: string): Promise<RunMatchingResult> {
  const startedAt = Date.now();

  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true, status: true },
  });
  if (!topic) throw new Error(`Topic not found: ${topicId}`);

  // 멱등성: 이미 PAIRED 매치가 있으면 거부
  const existingMatches = await prisma.match.count({ where: { topicId } });
  if (existingMatches > 0) {
    throw new Error(
      `이 주제는 이미 매치가 생성되어 있습니다. (${existingMatches}개) 다시 실행하려면 먼저 매치를 초기화하세요.`,
    );
  }

  // Phase 1: 상태 전환 (입론 제출 차단)
  await prisma.topic.update({
    where: { id: topicId },
    data: { status: "MATCHING" },
  });

  try {
    // Phase 1.5: 활성 도전 우선 페어링 (NEW)
    const rematchResult = await resolveRematches(topicId);

    // Phase 2: 일반 인간 입론 수집 + plan (도전에 사용되지 않은 것만, stance 포함)
    const humanSubmissions = await prisma.submission.findMany({
      where: { topicId, authorType: "USER" },
      select: { id: true, stance: true },
      orderBy: { createdAt: "asc" },
    });
    const remainingHumans = humanSubmissions.filter(
      (s) => !rematchResult.usedHumanSubIds.has(s.id),
    );
    const plan = planMatches({
      humanSubmissions: remainingHumans.map((s) => ({ id: s.id, stance: s.stance })),
      personaCount: PERSONAS.length,
    });

    // Phase 3: 봇 입론 병렬 생성 (일반 매칭용 슬롯).
    //   plan.matches 를 순회해 슬롯별 forceStance 추출 (stance 반대 매칭 강제).
    const forceStanceBySlot = new Map<number, "FOR" | "AGAINST">();
    for (const m of plan.matches) {
      if (m.blue.type === "BOT_SLOT" && m.blueForceStance) {
        forceStanceBySlot.set(m.blue.slotIndex, m.blueForceStance);
      }
      if (m.red.type === "BOT_SLOT" && m.redForceStance) {
        forceStanceBySlot.set(m.red.slotIndex, m.redForceStance);
      }
    }

    const botCreationResults = await Promise.all(
      plan.botSlotPersonaIndices.map((personaIndex, slotIndex) =>
        createBotOpeningSubmission({
          topicId,
          personaIndex,
          forceStance: forceStanceBySlot.get(slotIndex),
        }),
      ),
    );
    const slotToSubmissionId = new Map<number, string>();
    botCreationResults.forEach((r, idx) => slotToSubmissionId.set(idx, r.submissionId));

    // Phase 4: PlannedMatch → Match 레코드 변환 + 도전 매치 prepend
    const normalMatchInputs = plan.matches.map((m) => toMatchData(topicId, m, slotToSubmissionId));
    const rematchInputs = rematchResult.priorityMatches.map((m) => ({
      topicId,
      blueSubmissionId: m.blueSubmissionId,
      redSubmissionId: m.redSubmissionId,
      status: "PAIRED" as const,
    }));
    const matchInputs = [...rematchInputs, ...normalMatchInputs];

    await prisma.match.createMany({ data: matchInputs });

    // Phase 5: 봇 측 반박 배치 생성
    //   봇이 BLUE 또는 RED 인 매치마다, 상대 입론을 보고 반박 생성.
    //   인간 vs 인간 매치는 반박 0개 (인간이 직접 작성).
    const createdMatches = await prisma.match.findMany({
      where: { topicId },
      include: {
        blueSubmission: {
          select: {
            authorType: true,
            content: true,
            bot: { select: { personaName: true } },
          },
        },
        redSubmission: {
          select: {
            authorType: true,
            content: true,
            bot: { select: { personaName: true } },
          },
        },
      },
    });

    const personaIndexByName = new Map(PERSONAS.map((p, i) => [p.personaName, i]));

    const rebuttalTasks: Promise<unknown>[] = [];
    for (const m of createdMatches) {
      if (m.blueSubmission.authorType === "BOT") {
        const name = m.blueSubmission.bot?.personaName;
        const personaIndex = name ? personaIndexByName.get(name) : undefined;
        if (personaIndex !== undefined) {
          rebuttalTasks.push(
            createBotRebuttal({
              topicId,
              matchId: m.id,
              side: "BLUE",
              personaIndex,
              opponentSubmissionText: m.redSubmission.content,
            }),
          );
        }
      }
      if (m.redSubmission.authorType === "BOT") {
        const name = m.redSubmission.bot?.personaName;
        const personaIndex = name ? personaIndexByName.get(name) : undefined;
        if (personaIndex !== undefined) {
          rebuttalTasks.push(
            createBotRebuttal({
              topicId,
              matchId: m.id,
              side: "RED",
              personaIndex,
              opponentSubmissionText: m.blueSubmission.content,
            }),
          );
        }
      }
    }
    await Promise.all(rebuttalTasks);

    // Phase 6: 매치 상태 자동 전이 (PAIRED → REBUTTING/JUDGING)
    const matchesPostRebuttal = await prisma.match.findMany({
      where: { topicId },
      select: { id: true, blueRebuttal: true, redRebuttal: true },
    });
    const judgingMatchIds: string[] = [];
    await Promise.all(
      matchesPostRebuttal.map((m) => {
        const blueOk = !!m.blueRebuttal;
        const redOk = !!m.redRebuttal;
        const status = blueOk && redOk ? "JUDGING" : blueOk || redOk ? "REBUTTING" : "PAIRED";
        if (status === "JUDGING") judgingMatchIds.push(m.id);
        return prisma.match.update({ where: { id: m.id }, data: { status } });
      }),
    );

    // BB 매치는 양쪽 반박 모두 완료된 상태로 출발 → 즉시 채점.
    // fire-and-forget — 매칭 응답 시간에 영향 안 줌.
    for (const id of judgingMatchIds) {
      runJudgeForMatch(id).catch((e) => {
        console.error(`[auto-judge after matching] match ${id} 실패:`, e);
      });
    }

    // Phase 7: 주제 상태를 REBUTTING 으로
    await prisma.topic.update({
      where: { id: topicId },
      data: { status: "REBUTTING" },
    });

    // breakdown 에 도전 매치 분류 추가 (HUMAN_BOT 또는 HUMAN_HUMAN 으로)
    const adjustedBreakdown = { ...plan.breakdown };
    for (const r of rematchResult.priorityMatches) {
      const blueIsBot = botCreationResults.some((b) => b.submissionId === r.blueSubmissionId);
      const redIsBot = botCreationResults.some((b) => b.submissionId === r.redSubmissionId);
      // priorityMatch 의 봇은 별도 생성됐으니 위 검사 안 잡힘 → 다른 방법:
      // rematchInputs 중 redSubmissionId 가 USER 인지 BOT 인지 확실하지 않으므로 단순 카운트로 처리
      void blueIsBot;
      void redIsBot;
    }
    // 간단 처리: 도전 매치는 별도 카운트 (rematchesFulfilled 로 노출). breakdown 은 일반 매칭만 반영.

    return {
      topicId,
      matchesCreated: matchInputs.length,
      botSubmissionsCreated: botCreationResults.length + rematchResult.botSubmissionsCreated,
      botRebuttalsCreated: rebuttalTasks.length,
      rematchesFulfilled: rematchResult.fulfilledRematchIds.length,
      breakdown: adjustedBreakdown,
      durationMs: Date.now() - startedAt,
    };
  } catch (e) {
    // 실패 시 상태 롤백 시도 (best-effort)
    await prisma.topic
      .update({
        where: { id: topicId },
        data: { status: topic.status === "MATCHING" ? "SCHEDULED" : topic.status },
      })
      .catch(() => {});
    throw e;
  }
}

function toMatchData(
  topicId: string,
  m: PlannedMatch,
  slotMap: Map<number, string>,
) {
  return {
    topicId,
    blueSubmissionId: resolveSide(m.blue, slotMap),
    redSubmissionId: resolveSide(m.red, slotMap),
    status: "PAIRED" as const,
  };
}

function resolveSide(
  side: PlannedMatch["blue"] | PlannedMatch["red"],
  slotMap: Map<number, string>,
): string {
  if (side.type === "USER_SUBMISSION") return side.submissionId;
  const id = slotMap.get(side.slotIndex);
  if (!id) throw new Error(`Bot slot ${side.slotIndex} 의 submission 이 없습니다.`);
  return id;
}
