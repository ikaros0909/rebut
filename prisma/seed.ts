// REBUT 시드 스크립트
// 실행: pnpm db:seed
//
// 시드 내용:
// 1. 봇 5종 (PERSONAS) — upsert (재실행 안전)
// 2. 샘플 주제 1개 (오늘 날짜로 SCHEDULED)
//
// 주의: 사용자 계정은 시드하지 않음. 회원가입으로 생성.

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { PERSONAS } from "../src/lib/ai/personas";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {
    // 환경변수 외부 주입 케이스 허용
  }
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL 이 없습니다. .env 를 확인하세요.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  console.log("─── 봇 5종 시드 ───");
  for (const p of PERSONAS) {
    const bot = await prisma.bot.upsert({
      where: { personaName: p.personaName },
      create: {
        personaName: p.personaName,
        personaType: p.personaType,
        systemPrompt: p.systemPrompt,
        modelKey: p.modelKey,
      },
      update: {
        personaType: p.personaType,
        systemPrompt: p.systemPrompt,
        modelKey: p.modelKey,
      },
    });
    console.log(`  ✓ ${bot.personaName.padEnd(10)}  ${bot.modelKey}`);
  }

  console.log("\n─── 샘플 주제 1개 시드 ───");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sampleTitle = "스마트폰은 학생에게 해로운가";
  const existing = await prisma.topic.findFirst({
    where: { title: sampleTitle },
  });
  if (existing) {
    console.log(`  - 이미 존재: "${sampleTitle}" (skipped)`);
  } else {
    const topic = await prisma.topic.create({
      data: {
        title: sampleTitle,
        description: "MVP 시드 주제. 진행자가 어드민에서 새 주제로 교체 가능.",
        scheduledDate: today,
        status: "SCHEDULED",
      },
    });
    console.log(`  ✓ "${topic.title}"  ${topic.scheduledDate.toISOString().slice(0, 10)}`);
  }

  console.log("\n시드 완료.");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("시드 실패:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
