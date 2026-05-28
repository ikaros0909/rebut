// Next.js 시작 hook. Node.js runtime 에서만 1회 실행.
//
// 여기서 node-cron 으로 데일리 잡을 등록한다.
// dev 서버에서도 호출되므로 개발 중 잡이 동작. 원하지 않으면 NODE_ENV 또는 ENABLE_CRON 으로 가드.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.ENABLE_CRON !== "true") {
    console.log("[scheduler] ENABLE_CRON !== true — cron 비활성. /api/cron/* 으로 수동 호출 가능.");
    return;
  }

  const cron = await import("node-cron");
  const { startDay, closeDay } = await import("./lib/scheduler");

  // 매일 20:00 KST. 형식: 분 시 일 월 요일
  // TZ 인자로 명시 (서버 timezone 무관하게)
  cron.schedule(
    "0 20 * * *",
    async () => {
      try {
        const r = await startDay();
        console.log("[cron startDay]", r);
      } catch (e) {
        console.error("[cron startDay] 실패:", e);
      }
    },
    { timezone: "Asia/Seoul" },
  );

  // 매일 22:00 KST.
  cron.schedule(
    "0 22 * * *",
    async () => {
      try {
        const r = await closeDay();
        console.log("[cron closeDay]", r);
      } catch (e) {
        console.error("[cron closeDay] 실패:", e);
      }
    },
    { timezone: "Asia/Seoul" },
  );

  console.log("[scheduler] cron 등록 완료 — startDay 20:00 KST, closeDay 22:00 KST");
}
