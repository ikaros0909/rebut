// 매칭 알고리즘 단위 스모크 테스트
// 실행: pnpm tsx scripts/test-matching.ts

import { planMatches, DEFAULT_MATCHING_CONFIG } from "../src/lib/matching";

const cases = [
  { K: 0, label: "인간 0명" },
  { K: 1, label: "인간 1명 (혼자)" },
  { K: 2, label: "인간 2명" },
  { K: 3, label: "인간 3명 (홀수)" },
  { K: 4, label: "인간 4명" },
  { K: 6, label: "인간 6명 (max HH 도달)" },
  { K: 10, label: "인간 10명 (HH max 초과)" },
];

console.log("config:", DEFAULT_MATCHING_CONFIG);
console.log();

for (const { K, label } of cases) {
  const ids = Array.from({ length: K }, (_, i) => `u${i}`);
  const out = planMatches({
    humanSubmissionIds: ids,
    personaCount: 5,
    seed: 42,
  });
  const total = out.matches.length;
  console.log(
    `[${label.padEnd(24)}] total=${total}  HH=${out.breakdown.HUMAN_HUMAN}  HB=${out.breakdown.HUMAN_BOT}  BB=${out.breakdown.BOT_BOT}  botSlots=${out.botSlotsNeeded}`,
  );
}
