// AI 주제 자동 생성.
//
// 용도: 어드민이 다음 라운드 주제를 등록 안 했을 때 자동 fallback.
// 또는 어드민이 "AI 추천 주제" 버튼으로 후보를 받을 때.
//
// 안전 가드 (CONCEPT Anti-goals):
//   - 정치 / 종교 / 시사 금지
//   - 미성년 연애 금지
//   - 특정 인물 / 회사 / 학교 비방 금지
//   - 호불호가 갈리는 일상·취향·테크·관계·소비·문화 주제만
//
// 핫함 메커니즘 (docs/02_DEV_LOG.md 2026-05-29):
//   - 프레이밍: 갈등·판단·관계 동사 (1인칭/판단형)
//   - 시간 컨텍스트: KST 캘린더 hook (시사 아님)

import { chat } from "./provider";
import { getSetting } from "@/lib/settings/service";
import { asBool } from "@/lib/settings/catalog";
import { buildCalendarContext } from "./calendar-context";

const SUGGEST_MODEL = "openai:gpt-4.1-mini";

export interface TopicSuggestion {
  title: string;
  description: string;
}

export interface SuggestOpts {
  /** AI 가 "지금 시점"을 인지하도록 주입할 기준 시각. 기본 현재. */
  targetDate?: Date;
  /** 캘린더 컨텍스트 주입 끄기 (테스트/디버그용). */
  disableCalendar?: boolean;
}

const SYSTEM_PROMPT = `너는 한국어 토론 플랫폼의 주제 큐레이터다.
사용자들이 60초 안에 입장을 정하고 격하게 싸울 만한 호불호 주제를 생성한다.

[허용 카테고리]
- 일상 · 취향 · 음식
- 직장 · 회사 문화
- 테크 · AI · SNS
- 관계 · 매너
- 소비 · 라이프스타일

[금지]
- 정치 / 정당 / 선거 / 특정 정치인
- 종교 / 신앙 / 특정 종교 단체
- 시사 / 뉴스 / 최근 사건 / 재난 / 사고 / 범죄
- 미성년자 연애
- 특정 인물 / 기업 / 학교 비방
- 너무 추상적인 철학 (예: "행복이란 무엇인가")
- 정답이 명확한 사실 질문

[프레이밍 — 평범하지 말 것]
같은 카테고리도 단어 선택으로 토론 온도가 결정된다.
미지근한 사실 질문 대신, 갈등·판단·관계 동사를 넣어 입장이 갈리는 1인칭/판단형 문장으로 만들 것.
- 미지근: "탕수육은 부먹인가 찍먹인가"
- 뜨거움: "찍먹 강요하는 친구, 손절각인가"
- 미지근: "회식 1차에서 빠져도 되는가"
- 뜨거움: "회식 째고 집 가는 동료, 매너 위반인가"
- 미지근: "월급의 절반을 저축해야 하나"
- 뜨거움: "저축 안 하는 30대 친구, 한심한가"
선호 어미: "~한가" / "손절각인가" / "선 넘은 건가" / "내 잘못인가" / "이상한 건가" / "예의 없는 건가" / "민폐인가"

[시간 컨텍스트]
사용자가 [지금 시점] 정보를 함께 줄 수 있다.
요일·계절·시즌이 자연스럽게 떠올리게 하는 호불호 주제면 활용할 것. 단,
- 시사/뉴스 금지는 그대로 유지 — 시즌 hook 은 "분위기"일 뿐.
- 억지로 끼워 맞추지 말 것. 잘 안 맞으면 그냥 에버그린 주제로 가도 됨.

[출력 형식 — JSON 한 줄로만]
{"title": "<주제, 5~30자, 1인칭/판단형 권장>", "description": "<짧은 배경/논점 한 줄, 30~60자>"}

JSON 외 어떤 텍스트도 출력 금지.`;

export async function suggestTopic(opts: SuggestOpts = {}): Promise<TopicSuggestion> {
  if (asBool(await getSetting("USE_MOCK_AI"))) {
    return mockSuggestion();
  }

  const userPrompt = buildUserPrompt(opts);

  const res = await chat(SUGGEST_MODEL, {
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
    maxTokens: 200,
    temperature: 0.9,
  });

  return parseSuggestion(res.text);
}

/** 후보 N개 한꺼번에 (어드민 페이지 "AI 추천 N개" 버튼용). */
export async function suggestTopics(
  count: number,
  opts: SuggestOpts = {},
): Promise<TopicSuggestion[]> {
  const results = await Promise.allSettled(
    Array.from({ length: count }, () => suggestTopic(opts)),
  );
  // 중복 제거 (title 기준)
  const seen = new Set<string>();
  const ok: TopicSuggestion[] = [];
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    const key = r.value.title.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    ok.push(r.value);
  }
  return ok;
}

function buildUserPrompt(opts: SuggestOpts): string {
  const base =
    "지금 새 라운드용 주제 1개를 추천해줘. 호불호 갈리고 60초 안에 입장 정해서 싸움 붙기 좋은 주제. 프레이밍 규칙(갈등·판단·관계 동사) 반드시 적용.";

  if (opts.disableCalendar) return base;

  const calendar = buildCalendarContext(opts.targetDate);
  return `[지금 시점]\n${calendar}\n\n${base}`;
}

function parseSuggestion(text: string): TopicSuggestion {
  const match = text.match(/\{[\s\S]*?\}/);
  if (!match) return fallbackSuggestion();
  try {
    const raw = JSON.parse(match[0]) as Partial<TopicSuggestion>;
    const title = (raw.title ?? "").toString().trim();
    const description = (raw.description ?? "").toString().trim();
    if (!title || title.length > 80) return fallbackSuggestion();
    return {
      title,
      description: description.slice(0, 200),
    };
  } catch {
    return fallbackSuggestion();
  }
}

function fallbackSuggestion(): TopicSuggestion {
  // AI 파싱 실패 시 안전 default
  const pool = [
    { title: "찍먹 강요하는 친구, 손절각인가", description: "취향 강요 vs 친구 사이 농담" },
    { title: "회식 째고 집 가는 동료, 매너 위반인가", description: "사적 시간 vs 동료 정 표시" },
    { title: "넷플릭스 1.5배속 보는 사람, 작품 모독인가", description: "효율 vs 작품 존중" },
    { title: "저축 안 하는 30대 친구, 한심한가", description: "자기책임 vs 라이프스타일 존중" },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

function mockSuggestion(): TopicSuggestion {
  return fallbackSuggestion();
}
