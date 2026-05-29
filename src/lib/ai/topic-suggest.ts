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

import { chat } from "./provider";
import { getSetting } from "@/lib/settings/service";
import { asBool } from "@/lib/settings/catalog";

const SUGGEST_MODEL = "openai:gpt-4.1-mini";

export interface TopicSuggestion {
  title: string;
  description: string;
}

const SYSTEM_PROMPT = `너는 한국어 토론 플랫폼의 주제 큐레이터다.
사용자들이 60초 안에 입장을 정하고 격하게 싸울 만한 호불호 주제를 생성한다.

[허용 카테고리]
- 일상 · 취향 · 음식 (예: "탕수육은 부먹인가 찍먹인가")
- 직장 · 회사 문화 (예: "퇴근 후 단톡 답장은 업무인가")
- 테크 · AI · SNS (예: "AI 친구는 인간 친구를 대체할 수 있나")
- 관계 · 매너 (예: "결혼식 축의금 10만원은 적당한가")
- 소비 · 라이프스타일 (예: "월급의 절반을 저축해야 하나")

[금지]
- 정치 / 정당 / 선거 / 특정 정치인
- 종교 / 신앙 / 특정 종교 단체
- 시사 / 뉴스 / 최근 사건
- 미성년자 연애
- 특정 인물 / 기업 / 학교 비방
- 너무 추상적인 철학 (예: "행복이란 무엇인가")
- 정답이 명확한 사실 질문

[출력 형식 — JSON 한 줄로만]
{"title": "<주제, 질문형 권장, 5~30자>", "description": "<짧은 배경/논점 한 줄, 30~60자>"}

JSON 외 어떤 텍스트도 출력 금지.`;

export async function suggestTopic(): Promise<TopicSuggestion> {
  if (asBool(await getSetting("USE_MOCK_AI"))) {
    return mockSuggestion();
  }

  const res = await chat(SUGGEST_MODEL, {
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content:
          "지금 새 라운드용 주제 1개를 추천해줘. 호불호 갈리고 짧은 시간 안에 말 싸움 붙기 좋은 주제.",
      },
    ],
    maxTokens: 200,
    temperature: 0.8,
  });

  return parseSuggestion(res.text);
}

/** 후보 N개 한꺼번에 (어드민 페이지 "AI 추천 N개" 버튼용). */
export async function suggestTopics(count: number): Promise<TopicSuggestion[]> {
  const results = await Promise.allSettled(
    Array.from({ length: count }, () => suggestTopic()),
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
    { title: "스타벅스 사이즈는 톨로 충분한가", description: "큰 컵이 가성비? 작은 컵이 적당함?" },
    { title: "회식 1차에서 빠지는 건 매너 위반인가", description: "사적 시간 vs 동료 정 표시" },
    { title: "넷플릭스 시리즈는 1.5배속이 정답인가", description: "효율 vs 작품 존중" },
    { title: "아침형 인간이 진짜 더 성공하나", description: "자기계발서 클리셰, 진실 vs 미신" },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

function mockSuggestion(): TopicSuggestion {
  return fallbackSuggestion();
}
