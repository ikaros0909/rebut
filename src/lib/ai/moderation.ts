// AI 톤 검수
//
// 목적: 입론/반박 텍스트를 게시 전 사전 검수.
//   - 인신공격 / 욕설 / 혐오 / 특정인 비방 → 거부
//   - 단순한 강한 주장·드립·풍자는 허용 (배틀의 묘미)
//
// 컨셉: 사후 신고가 아니라 사전 게이트. 디씨화 방지의 핵심.

import { chat } from "./provider";
import { getSetting } from "@/lib/settings/service";
import { asBool } from "@/lib/settings/catalog";

const MODERATION_MODEL = "openai:gpt-5-mini";

const SYSTEM_PROMPT = `너는 한국어 토론 콘텐츠의 톤 검수자다.

[승인]
- 강한 주장, 풍자, 드립, 비꼼, 짧고 센 한 줄 — 모두 허용
- 일반 명사·집단·정책에 대한 비판 (예: "그런 정책은 멍청하다") — 허용
- 비속어 일부 (예: "쩐다", "어이없네") — 허용

[거부]
- 특정 인물 / 실명 / 학교명 / 회사명에 대한 비방
- 욕설 ("씨발" 류, "병신" 류 등 거친 인신공격성 단어)
- 인종·성별·장애·성적 지향에 대한 모욕
- 협박·자해 권유·괴롭힘 유도
- 음란·노골적 성적 묘사

출력은 반드시 다음 JSON 한 줄로:
{"passed": true} 또는
{"passed": false, "reason": "<짧은 거부 사유. 무엇이 문제였는지 한 줄.>"}

JSON 외 다른 텍스트 절대 금지.`;

export interface ModerationResult {
  passed: boolean;
  reason?: string;
}

export async function moderateContent(text: string): Promise<ModerationResult> {
  // mock 모드: 명백한 욕설 단어만 차단 (테스트용 휴리스틱).
  // 사용자에게 표시되는 메시지는 mock 임을 노출하지 않음.
  if (asBool(await getSetting("USE_MOCK_AI"))) {
    const banned = ["씨발", "병신", "fuck", "shit"];
    const lowered = text.toLowerCase();
    if (banned.some((w) => lowered.includes(w))) {
      return { passed: false, reason: "욕설/혐오 표현이 감지됐습니다." };
    }
    return { passed: true };
  }

  const res = await chat(MODERATION_MODEL, {
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `검수 대상:\n"""\n${text}\n"""` }],
    maxTokens: 100,
    temperature: 0.2,
  });

  // 응답 파싱 — 안전하게 첫 JSON 객체 추출
  const match = res.text.match(/\{[\s\S]*?\}/);
  if (!match) {
    console.warn("[moderation] JSON 파싱 실패, fallback passed:", res.text);
    return { passed: true };
  }
  try {
    const parsed = JSON.parse(match[0]) as ModerationResult;
    if (typeof parsed.passed !== "boolean") {
      return { passed: true };
    }
    return parsed;
  } catch {
    console.warn("[moderation] JSON.parse 실패, fallback passed:", res.text);
    return { passed: true };
  }
}
