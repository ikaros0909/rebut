// Next.js 시작 hook. Node.js runtime 에서만 1회 실행.
//
// 여기서 node-cron 으로 데일리 잡을 등록한다.
// dev 서버에서도 호출되므로 개발 중 잡이 동작. 원하지 않으면 NODE_ENV 또는 ENABLE_CRON 으로 가드.
//
// 주의: 이 함수는 프로세스 시작 시 1회만 실행되므로
// AppSetting 의 DAILY_MATCH_START_KST 를 변경해도 다음 재시작 전까지 반영되지 않는다.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.ENABLE_CRON !== "true") {
    console.log("[scheduler] ENABLE_CRON !== true — cron 비활성. /api/cron/* 으로 수동 호출 가능.");
    return;
  }

  const cron = await import("node-cron");
  const { startDay, closeDay, autoCreateNextTopic } = await import("./lib/scheduler");
  const { getSetting } = await import("./lib/settings/service");

  // DAILY_MATCH_START_KST: HH:mm. AppSetting → .env → "20:00" 순.
  // 형식 오류 시 안전하게 20:00 fallback.
  const rawStart = (await getSetting("DAILY_MATCH_START_KST")) ?? "20:00";
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(rawStart);
  const hh = match ? Number(match[1]) : 20;
  const mm = match ? Number(match[2]) : 0;
  if (!match) {
    console.warn(
      `[scheduler] DAILY_MATCH_START_KST 형식 오류 ("${rawStart}") — 20:00 fallback 적용.`,
    );
  }

  // closeDay 는 매치 시작 +2h. autoTopic 은 매치 시작 -8h (음수면 전날 처리).
  const closeHh = (hh + 2) % 24;
  const autoHh = (hh + 24 - 8) % 24;

  const startPattern = `${mm} ${hh} * * *`;
  const closePattern = `${mm} ${closeHh} * * *`;
  const autoPattern = `${mm} ${autoHh} * * *`;

  cron.schedule(
    startPattern,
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

  cron.schedule(
    closePattern,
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

  cron.schedule(
    autoPattern,
    async () => {
      try {
        const r = await autoCreateNextTopic();
        console.log("[cron autoCreateNextTopic]", r);
      } catch (e) {
        console.error("[cron autoCreateNextTopic] 실패:", e);
      }
    },
    { timezone: "Asia/Seoul" },
  );

  const fmt = (h: number) => `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  console.log(
    `[scheduler] cron 등록 완료 — autoTopic ${fmt(autoHh)} KST, startDay ${fmt(hh)} KST, closeDay ${fmt(closeHh)} KST`,
  );
}
