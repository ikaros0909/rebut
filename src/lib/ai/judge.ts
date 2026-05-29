// AI 심판
//
// 입력: 매치의 양쪽 입론 + 양쪽 반박
// 출력: aiVerdict JSON (논리/임팩트/톤 + winner + 한 줄)
//
// 컨셉 §4.⑤ 점수 가중치: 논리 40% + 임팩트 40% + 톤 20%

import { chat } from "./provider";
import { getSetting } from "@/lib/settings/service";
import { asBool } from "@/lib/settings/catalog";

const JUDGE_MODEL = "openai:gpt-4.1-mini";

export interface SideScore {
  logic: number;   // 0~10
  impact: number;  // 0~10
  tone: number;    // 0~10
  total: number;   // 0~10 (가중 합산)
}

export interface AiVerdict {
  blue: SideScore;
  red: SideScore;
  winner: "BLUE" | "RED" | "DRAW";
  oneLinerSide: "BLUE" | "RED";
  oneLiner: string;     // 한 줄 추출 (그대로 인용)
  summary: string;      // 한 줄 평
  modelKey: string;
  judgedAt: string;     // ISO datetime
}

interface JudgeInput {
  topicTitle: string;
  blueOpening: string;
  blueRebuttal: string;
  redOpening: string;
  redRebuttal: string;
}

const SYSTEM_PROMPT = `너는 한국어 토론 매치의 심판이다.
청코너(BLUE)와 홍코너(RED)의 입론+반박을 받아 다음 JSON으로만 응답한다.

{
  "blue": { "logic": 0~10, "impact": 0~10, "tone": 0~10 },
  "red":  { "logic": 0~10, "impact": 0~10, "tone": 0~10 },
  "oneLinerSide": "BLUE" 또는 "RED",
  "oneLiner": "<양쪽 글에서 가장 임팩트 강한 한 문장을 그대로 인용. 따옴표·괄호 없이 한국어 원문 그대로.>",
  "summary": "<왜 그 쪽이 더 강했는지 한 문장 (40자 이내).>"
}

[채점 기준]
- logic: 논거의 일관성, 전제→결론 흐름, 반박의 적합성
- impact: 표현의 강도, 기억 가능성, 캡처·공유 가치
- tone: 격투/배틀 톤 유지. 혐오·욕설·인신공격이 있으면 강하게 감점
- 9~10: 매우 우수, 5~6: 평균, 0~2: 낙제
- 총점은 계산하지 마라 (시스템이 가중 합산함)

JSON 외 다른 텍스트 절대 금지. 코드 블록 백틱도 쓰지 마라.`;

export async function judgeMatch(input: JudgeInput): Promise<AiVerdict> {
  // mock 모드: 결정적 가짜 verdict
  if (asBool(await getSetting("USE_MOCK_AI"))) {
    return mockVerdict(input);
  }

  const userMsg = buildUserPrompt(input);

  const res = await chat(JUDGE_MODEL, {
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userMsg }],
    maxTokens: 400,
    temperature: 0.3,
  });

  return parseVerdict(res.text, JUDGE_MODEL, input);
}

function buildUserPrompt(input: JudgeInput): string {
  return `주제: "${input.topicTitle}"

[BLUE 입론]
${input.blueOpening}

[BLUE 반박]
${input.blueRebuttal}

---

[RED 입론]
${input.redOpening}

[RED 반박]
${input.redRebuttal}

위 매치를 채점해라.`;
}

function parseVerdict(text: string, modelKey: string, input: JudgeInput): AiVerdict {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    console.warn("[judge] JSON 파싱 실패, fallback:", text.slice(0, 200));
    return fallbackVerdict(modelKey, input);
  }
  try {
    const raw = JSON.parse(match[0]) as Partial<{
      blue: Partial<SideScore>;
      red: Partial<SideScore>;
      oneLinerSide: "BLUE" | "RED";
      oneLiner: string;
      summary: string;
    }>;

    const blueRaw = raw.blue ?? {};
    const redRaw = raw.red ?? {};

    const blue = finalizeSideScore(blueRaw);
    const red = finalizeSideScore(redRaw);
    const winner = decideWinner(blue.total, red.total);

    const oneLinerSide =
      raw.oneLinerSide === "BLUE" || raw.oneLinerSide === "RED" ? raw.oneLinerSide : winner === "RED" ? "RED" : "BLUE";
    const oneLiner = (raw.oneLiner ?? "").toString().trim().slice(0, 200) || "—";
    const summary = (raw.summary ?? "").toString().trim().slice(0, 120) || "—";

    return {
      blue,
      red,
      winner,
      oneLinerSide,
      oneLiner,
      summary,
      modelKey,
      judgedAt: new Date().toISOString(),
    };
  } catch (e) {
    console.warn("[judge] JSON.parse 실패, fallback:", (e as Error).message);
    return fallbackVerdict(modelKey, input);
  }
}

function clamp(n: unknown, min: number, max: number): number {
  const v = typeof n === "number" ? n : Number(n);
  if (Number.isNaN(v)) return min;
  return Math.min(max, Math.max(min, v));
}

function finalizeSideScore(s: Partial<SideScore>): SideScore {
  const logic = clamp(s.logic, 0, 10);
  const impact = clamp(s.impact, 0, 10);
  const tone = clamp(s.tone, 0, 10);
  const total = Math.round((logic * 0.4 + impact * 0.4 + tone * 0.2) * 10) / 10;
  return { logic, impact, tone, total };
}

function decideWinner(blueTotal: number, redTotal: number): "BLUE" | "RED" | "DRAW" {
  if (Math.abs(blueTotal - redTotal) < 0.5) return "DRAW";
  return blueTotal > redTotal ? "BLUE" : "RED";
}

function fallbackVerdict(modelKey: string, input: JudgeInput): AiVerdict {
  // 파싱 실패 시: 양쪽 5점, DRAW, 한 줄은 BLUE 입론 첫 60자
  return {
    blue: { logic: 5, impact: 5, tone: 5, total: 5 },
    red: { logic: 5, impact: 5, tone: 5, total: 5 },
    winner: "DRAW",
    oneLinerSide: "BLUE",
    oneLiner: input.blueOpening.slice(0, 60),
    summary: "심판 응답 파싱 실패 — 무효 처리",
    modelKey,
    judgedAt: new Date().toISOString(),
  };
}

// ──────────────────────────────────────────────
// MOCK
// ──────────────────────────────────────────────
function mockVerdict(input: JudgeInput): AiVerdict {
  // 입력 텍스트 길이 기반으로 결정적 점수
  const blueLen = input.blueOpening.length + input.blueRebuttal.length;
  const redLen = input.redOpening.length + input.redRebuttal.length;

  // 길이가 길면 logic, 짧으면 impact 가 유리 — 의사 다양성
  const blue: SideScore = finalizeSideScore({
    logic: 5 + ((blueLen % 5) - 2),
    impact: 6 + ((blueLen % 4) - 2),
    tone: 8,
  });
  const red: SideScore = finalizeSideScore({
    logic: 5 + ((redLen % 5) - 2),
    impact: 6 + ((redLen % 4) - 2),
    tone: 8,
  });
  const winner = decideWinner(blue.total, red.total);

  const oneLinerSide: "BLUE" | "RED" = winner === "RED" ? "RED" : "BLUE";
  const text = oneLinerSide === "BLUE" ? input.blueOpening : input.redOpening;
  const oneLiner = text.split(/[.?!]/).map((s) => s.trim()).filter(Boolean)[0]?.slice(0, 60) ?? text.slice(0, 60);

  return {
    blue,
    red,
    winner,
    oneLinerSide,
    oneLiner,
    summary: winner === "DRAW" ? "박빙 — 양쪽 다 단단함" : `${winner === "BLUE" ? "청" : "홍"} 우세`,
    modelKey: JUDGE_MODEL, // mock 임을 노출하지 않음
    judgedAt: new Date().toISOString(),
  };
}
