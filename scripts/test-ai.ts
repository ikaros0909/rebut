// AI provider + 페르소나 스모크 테스트
// 실행: pnpm tsx scripts/test-ai.ts
//
// 옵션:
//   USE_MOCK_AI=true  → API 호출 없이 가짜 응답 (개발)
//   USE_MOCK_AI=false → 실제 OpenAI/Gemini 호출 (요금 발생)

import { chat } from "../src/lib/ai/provider";
import { PERSONAS } from "../src/lib/ai/personas";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {
    /* noop */
  }
}

async function main() {
  const topic = "스마트폰은 학생에게 해로운가";
  const stance = "찬성"; // 봇이 잡을 입장

  console.log(`\n주제: ${topic}`);
  console.log(`입장: ${stance}`);
  console.log(`mock 모드: ${process.env.USE_MOCK_AI === "true" ? "ON" : "OFF"}`);
  console.log(`─`.repeat(60));

  for (const p of PERSONAS) {
    process.stdout.write(`\n[${p.personaName} / ${p.modelKey}]\n`);
    try {
      const res = await chat(p.modelKey, {
        system: p.systemPrompt,
        messages: [
          {
            role: "user",
            content: `주제: "${topic}"\n네 입장: ${stance}\n\n위 주제에 대해 60초 안에 말할 입론을 작성해줘. 200~400자.`,
          },
        ],
        maxTokens: 500,
      });
      console.log(res.text);
      console.log(`  ↳ ${res.latencyMs}ms | tokens: in=${res.usage?.inputTokens ?? "?"} out=${res.usage?.outputTokens ?? "?"}`);
    } catch (e) {
      console.log(`  ✗ 실패: ${(e as Error).message}`);
    }
  }
  console.log();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
