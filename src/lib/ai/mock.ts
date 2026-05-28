import type { ChatFn } from "./types";

// USE_MOCK_AI=true 일 때 사용. API 호출 없이 결정적 응답 생성.
// 흐름 테스트 / 시드 / CI 에서 비용 0.

const SAMPLE_PHRASES = [
  "흠 그건 좀 다르게 봐야 하는 거 아닌가",
  "그 논리면 냉장고도 투표권 있겠다",
  "사실 그건 절반만 맞는 얘기",
  "통계 보면 정확히 반대야",
  "내 친구도 그래서 망했음",
  "왜 다들 그걸 못 봐",
  "전제부터 다시 짚자",
];

function pseudoRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h = (h ^ seed.charCodeAt(i)) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return (h >>> 0) / 4294967296;
  };
}

export const mockChat: ChatFn = async (req, model) => {
  const seed = `${model}::${req.system.slice(0, 32)}::${req.messages[req.messages.length - 1]?.content.slice(0, 64)}`;
  const rand = pseudoRandom(seed);

  const count = 2 + Math.floor(rand() * 3);
  const phrases: string[] = [];
  for (let i = 0; i < count; i++) {
    phrases.push(SAMPLE_PHRASES[Math.floor(rand() * SAMPLE_PHRASES.length)]);
  }

  await new Promise((r) => setTimeout(r, 50 + Math.floor(rand() * 200)));

  // mock 티 안 나게 — 그냥 phrases 만. 사용자에겐 봇 응답으로 보임.
  void model;
  return {
    text: phrases.join(" "),
    latencyMs: 50,
    usage: { inputTokens: 0, outputTokens: 0 },
  };
};
