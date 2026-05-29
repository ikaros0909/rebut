// 매칭 엔진 — 순수 함수 (LLM/DB 호출 없음).
//
// 입력: 인간 입론 + (선택) stance + 봇 페르소나 풀
// 출력: 매치 페어 + 각 페어의 종류 (HUMAN_HUMAN | HUMAN_BOT | BOT_BOT) + 봇 슬롯 명세
//
// 컨셉 §4.② 비율:
//   AI vs AI       1~2 매치
//   AI vs Human    4~5 매치
//   Human vs Human 2~3 매치
//
// stance 정책 (2026-05-29 추가):
//   - 인간끼리 페어링 시 stance 반대 쌍을 우선 매칭 (FOR↔AGAINST)
//   - 같은 stance 끼리는 마지막에 fallback
//   - NEUTRAL 또는 null 은 어느 쪽과도 매칭 가능 (wildcard)
//   - 봇은 HB 매치에서 인간 stance 의 반대 stance 로 입론 생성 (bot-runner 가 처리)

export type MatchKind = "HUMAN_HUMAN" | "HUMAN_BOT" | "BOT_BOT";
export type Stance = "FOR" | "AGAINST" | "NEUTRAL" | null;

export interface PlannedMatch {
  kind: MatchKind;
  blue: PairSide;
  red: PairSide;
  /** 봇 슬롯에 강제할 stance (HB 면 인간 반대, BB 면 한쪽 FOR/한쪽 AGAINST) */
  blueForceStance?: "FOR" | "AGAINST";
  redForceStance?: "FOR" | "AGAINST";
}

export type PairSide =
  | { type: "USER_SUBMISSION"; submissionId: string }
  | { type: "BOT_SLOT"; slotIndex: number; personaIndex: number };

export interface MatchingConfig {
  totalTarget: number;
  aiAiTarget: number;
  humanHumanMax: number;
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  totalTarget: 9,
  aiAiTarget: 1,
  humanHumanMax: 3,
};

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

export interface HumanSub {
  id: string;
  stance: Stance;
}

export interface PlanMatchesInput {
  /** 인간 입론 — id + stance. stance 정보가 없으면 stance: null 로 전달. */
  humanSubmissions: HumanSub[];
  personaCount: number;
  config?: MatchingConfig;
  seed?: number;
}

export interface PlanMatchesOutput {
  matches: PlannedMatch[];
  botSlotsNeeded: number;
  botSlotPersonaIndices: number[];
  breakdown: { HUMAN_HUMAN: number; HUMAN_BOT: number; BOT_BOT: number };
}

/**
 * 입력 stance 들을 받아 반대 stance 쌍을 우선 페어링하는 헬퍼.
 *
 * 정책:
 *   1. (FOR ↔ AGAINST) 쌍 우선 매칭 (가장 좋은 매치)
 *   2. (FOR ↔ NEUTRAL/null), (AGAINST ↔ NEUTRAL/null) 다음
 *   3. 같은 stance 끼리 (FOR↔FOR, AGAINST↔AGAINST) 마지막 fallback
 *
 * 반환: { pairs: [a, b][], leftovers: 남은 단일 입론들 }
 */
function pairByOppositeStance(
  subs: HumanSub[],
  maxPairs: number,
  seed: number,
): { pairs: [HumanSub, HumanSub][]; leftovers: HumanSub[] } {
  const shuffled = shuffleWithSeed(subs, seed);
  const fors = shuffled.filter((s) => s.stance === "FOR");
  const againsts = shuffled.filter((s) => s.stance === "AGAINST");
  const neutrals = shuffled.filter((s) => s.stance === "NEUTRAL" || s.stance == null);

  const pairs: [HumanSub, HumanSub][] = [];

  // 1) FOR ↔ AGAINST
  while (pairs.length < maxPairs && fors.length > 0 && againsts.length > 0) {
    pairs.push([fors.shift()!, againsts.shift()!]);
  }
  // 2) FOR ↔ NEUTRAL
  while (pairs.length < maxPairs && fors.length > 0 && neutrals.length > 0) {
    pairs.push([fors.shift()!, neutrals.shift()!]);
  }
  // 3) AGAINST ↔ NEUTRAL
  while (pairs.length < maxPairs && againsts.length > 0 && neutrals.length > 0) {
    pairs.push([againsts.shift()!, neutrals.shift()!]);
  }
  // 4) 같은 stance 끼리 (fallback)
  for (const group of [fors, againsts, neutrals]) {
    while (pairs.length < maxPairs && group.length >= 2) {
      pairs.push([group.shift()!, group.shift()!]);
    }
  }

  const leftovers = [...fors, ...againsts, ...neutrals];
  return { pairs, leftovers };
}

export function planMatches({
  humanSubmissions,
  personaCount,
  config = DEFAULT_MATCHING_CONFIG,
  seed = Date.now() & 0xffffffff,
}: PlanMatchesInput): PlanMatchesOutput {
  if (personaCount <= 0) {
    throw new Error("personaCount 가 1 이상이어야 합니다.");
  }

  const matches: PlannedMatch[] = [];
  const botSlotPersonaIndices: number[] = [];
  let nextSlot = 0;

  function nextPersona(): number {
    return (botSlotPersonaIndices.length + (seed >> 4)) % personaCount;
  }
  function newBotSlot(): PairSide {
    const personaIndex = nextPersona();
    botSlotPersonaIndices.push(personaIndex);
    return { type: "BOT_SLOT", slotIndex: nextSlot++, personaIndex };
  }

  // Phase 1: Human vs Human — stance 반대 우선 페어링
  const hhMax = Math.min(Math.floor(humanSubmissions.length / 2), config.humanHumanMax);
  const { pairs: hhPairs, leftovers: hhLeftovers } = pairByOppositeStance(
    humanSubmissions,
    hhMax,
    seed,
  );
  for (const [a, b] of hhPairs) {
    matches.push({
      kind: "HUMAN_HUMAN",
      blue: { type: "USER_SUBMISSION", submissionId: a.id },
      red: { type: "USER_SUBMISSION", submissionId: b.id },
    });
  }

  // Phase 2: 남은 인간 → 봇과 매칭. 봇은 인간 stance 반대로 강제.
  for (const h of hhLeftovers) {
    const force = oppositeOf(h.stance);
    matches.push({
      kind: "HUMAN_BOT",
      blue: { type: "USER_SUBMISSION", submissionId: h.id },
      red: newBotSlot(),
      redForceStance: force,
    });
  }

  // Phase 3: BB 매치 추가 — 한쪽 FOR / 한쪽 AGAINST 강제
  const remaining = Math.max(0, config.totalTarget - matches.length);
  const aiAiToAdd = Math.min(config.aiAiTarget, remaining);
  for (let i = 0; i < aiAiToAdd; i++) {
    matches.push({
      kind: "BOT_BOT",
      blue: newBotSlot(),
      red: newBotSlot(),
      blueForceStance: "FOR",
      redForceStance: "AGAINST",
    });
  }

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

/** 인간 stance 의 반대. NEUTRAL/null 은 랜덤 (FOR 기본). */
function oppositeOf(s: Stance): "FOR" | "AGAINST" {
  if (s === "FOR") return "AGAINST";
  if (s === "AGAINST") return "FOR";
  return "AGAINST"; // NEUTRAL/null → AGAINST 로 (인간이 적당히 보이도록 봇은 명확한 입장 잡음)
}
