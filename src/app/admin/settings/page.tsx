import { listSettings } from "@/lib/settings/service";
import { SettingsTable } from "./settings-table";

export const dynamic = "force-dynamic";

const CATEGORY_LABEL: Record<string, string> = {
  ai: "AI 프로바이더",
  schedule: "스케줄",
  feature: "기능 플래그",
  general: "일반",
};

export default async function AdminSettingsPage() {
  const settings = await listSettings();
  const masterKeySet = !!process.env.SETTINGS_MASTER_KEY;

  const grouped = new Map<string, typeof settings>();
  for (const s of settings) {
    const arr = grouped.get(s.category) ?? [];
    arr.push(s);
    grouped.set(s.category, arr);
  }

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">설정</h1>
        <p className="text-sm text-white/60">
          API 키와 운영 옵션을 DB 에 저장해 관리합니다. 비밀값은 AES-256-GCM 으로 암호화됩니다.
        </p>
      </header>

      {!masterKeySet && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm space-y-2">
          <p className="font-bold text-red-300">⚠️ SETTINGS_MASTER_KEY 가 .env 에 설정되지 않았습니다.</p>
          <p className="text-red-200/80">
            비밀값 암호화/복호화가 동작하지 않습니다. <code>.env.example</code> 참고해서 추가하세요.
          </p>
        </div>
      )}

      {Array.from(grouped.entries()).map(([category, items]) => (
        <section key={category} className="space-y-3">
          <h2 className="text-sm font-bold text-white/70 uppercase tracking-wide">
            {CATEGORY_LABEL[category] ?? category}
          </h2>
          <SettingsTable items={items} />
        </section>
      ))}

      <section className="rounded-lg border border-white/10 bg-white/5 p-4 text-xs text-white/60 space-y-1">
        <p className="font-bold text-white/80">참고</p>
        <p>
          · <code>ENABLE_CRON</code>, <code>PRISMA_DEBUG</code> 는 프로세스 시작 시점에 1회 읽혀
          여기서 관리하지 않습니다. <code>.env</code> 에서 변경 후 서버 재시작이 필요합니다.
        </p>
        <p>
          · 비밀값은 저장 후 마스킹된 미리보기만 표시됩니다 (원문은 복원 불가 표시).
        </p>
        <p>
          · DB 미설정 시 <code>.env</code> 의 동일 키를 fallback 으로 사용합니다.
        </p>
      </section>
    </div>
  );
}
