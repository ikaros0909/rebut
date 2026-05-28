// 매칭 엔진 — 순수 함수 (LLM/DB 호출 없음).
//
// 입력: 인간 입론 ID 리스트 + 사용 가능한 봇 페르소나 풀
// 출력: 매치 페어 + 각 페어의 종류 (HUMAN_HUMAN | HUMAN_BOT | BOT_BOT) + 필요한 추가 봇 입론 명세
//
// 컨셉 §4.② 비율 (MVP 기본값):
//   AI vs AI       1~2 매치
//   AI vs Human    4~5 매치
//   Human vs Human 2~3 매치
//   총합           ~9 매치
//
// 인간 입론이 적으면 매치 수가 자동으로 줄어든다 (인간 0명이면 컨셉상 의미 없음).

export type MatchKind = "HUMAN_HUMAN" | "HUMAN_BOT" | "BOT_BOT";

/** 매치 페어 출력. blue/red 는 입론 ID 또는 "신규 봇 입론 슬롯" 자리표시자. */
export interface PlannedMatch {
  kind: MatchKind;
  blue: PairSide;
  red: PairSide;
}

export type PairSide =
  | { type: "USER_SUBMISSION"; submissionId: string }
  | { type: "BOT_SLOT"; slotIndex: number; personaIndex: number };

export interface MatchingConfig {
  /** 총 매치 수 목표 */
  totalTarget: number;
  /** AI vs AI 매치 수 목표 */
  aiAiTarget: number;
  /** Human vs Human 매치 수 최대 (인간이 많아도 이 이상은 봇과 섞음) */
  humanHumanMax: number;
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  totalTarget: 9,
  aiAiTarget: 1, // 1 또는 2. 매번 1로 시작; 향후 무작위 1~2.
  humanHumanMax: 3,
};

/** 결정적 랜덤화를 위해 seed 받는 셔플. Fisher-Yates. */
function shuffleWithSeed<T>(arr: T[], seed: number): T[] {
  const out = arr.slice();
  let state = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface PlanMatchesInput {
  humanSubmissionIds: string[];
  /** 사용 가능한 봇 페르소나 수 (PERSONAS.length). 봇 슬롯은 이 풀에서 무작위 선택. */
  personaCount: number;
  config?: MatchingConfig;
  /** 테스트용 시드. 없으면 Date.now() */
  seed?: number;
}

export interface PlanMatchesOutput {
  matches: PlannedMatch[];
  /** 새로 생성해야 할 봇 입론의 총 개수 */
  botSlotsNeeded: number;
  /** 각 슬롯에 어떤 페르소나를 쓸지 (personaIndex) */
  botSlotPersonaIndices: number[];
  /** 통계 — 검증/로깅용 */
  breakdown: { HUMAN_HUMAN: number; HUMAN_BOT: number; BOT_BOT: number };
}

/**
 * 매치 계획만 생성. 봇 입론 텍스트 생성·DB 저장은 호출자(bot-runner)가 별도로 처리.
 */
export function planMatches({
  humanSubmissionIds,
  personaCount,
  config = DEFAULT_MATCHING_CONFIG,
  seed = Date.now() & 0xffffffff,
}: PlanMatchesInput): PlanMatchesOutput {
  if (personaCount <= 0) {
    throw new Error("personaCount 가 1 이상이어야 합니다.");
  }

  const humans = shuffleWithSeed(humanSubmissionIds, seed);
  const K = humans.length;

  const matches: PlannedMatch[] = [];
  const botSlotPersonaIndices: number[] = [];
  let nextSlot = 0;

  // 봇 페르소나 분배 — 다양성을 위해 슬롯마다 페르소나 인덱스 round-robin + jitter
  function nextPersona(): number {
    const idx = (botSlotPersonaIndices.length + (seed >> 4)) % personaCount;
    return idx;
  }
  function newBotSlot(): PairSide {
    const personaIndex = nextPersona();
    botSlotPersonaIndices.push(personaIndex);
    return { type: "BOT_SLOT", slotIndex: nextSlot++, personaIndex };
  }

  // Phase 1: Human vs Human (가능한 만큼, 단 max 까지)
  const hhCount = Math.min(Math.floor(K / 2), config.humanHumanMax);
  for (let i = 0; i < hhCount; i++) {
    const a = humans.shift()!;
    const b = humans.shift()!;
    matches.push({
      kind: "HUMAN_HUMAN",
      blue: { type: "USER_SUBMISSION", submissionId: a },
      red: { type: "USER_SUBMISSION", submissionId: b },
    });
  }

  // Phase 2: 남은 인간은 모두 봇과 매칭
  while (humans.length > 0) {
    const h = humans.shift()!;
    matches.push({
      kind: "HUMAN_BOT",
      blue: { type: "USER_SUBMISSION", submissionId: h },
      red: newBotSlot(),
    });
  }

  // Phase 3: 총 매치 수 채우기 위해 봇 매치 추가
  // 단, AI vs AI 는 aiAiTarget 까지만, 나머지는 (인간 부족 시) 없음 — 인간이 0명이면 BOT_BOT 만 추가.
  const remaining = Math.max(0, config.totalTarget - matches.length);
  const aiAiToAdd = Math.min(config.aiAiTarget, remaining);
  for (let i = 0; i < aiAiToAdd; i++) {
    matches.push({
      kind: "BOT_BOT",
      blue: newBotSlot(),
      red: newBotSlot(),
    });
  }
  // 남은 슬롯은 비워둠 (target 미달은 허용). 인간이 부족하면 무리하게 봇만 채우지 않음 (컨셉 보호).

  const breakdown = matches.reduce(
    (acc, m) => {
      acc[m.kind]++;
      return acc;
    },
    { HUMAN_HUMAN: 0, HUMAN_BOT: 0, BOT_BOT: 0 },
  );

  return {
    matches,
    botSlotsNeeded: nextSlot,
    botSlotPersonaIndices,
    breakdown,
  };
}
