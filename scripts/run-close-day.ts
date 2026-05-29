// 일회용: closeDay + syncTopicStatuses 강제 호출.
//   pnpm tsx scripts/run-close-day.ts
if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {}
}

(async () => {
  // env 로드 후 dynamic import — top-level import 는 prisma 가 env 보다 먼저 로드됨
  const { closeDay } = await import("../src/lib/scheduler");
  const r = await closeDay();
  console.log("closeDay 결과:", JSON.stringify(r, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
