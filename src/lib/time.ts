// 시간 관련 헬퍼.
//
// 라이프사이클 규칙 (CONCEPT §4.④):
//   - 매일 20:00 KST: 새 주제 매칭 시작 + 어제 주제 종료
//   - 20:00 ~ 22:00 KST (2시간): 반박 작성
//   - 22:00 ~ 익일 20:00 KST (22시간): 시민 평가 (정체 숨김 유지)
//   - 익일 20:00 KST: 정체 공개 (CLOSED) + 새 주제 시작
//
// KST = UTC+9. 매일 20:00 KST = 매일 11:00 UTC.

const KST_DROP_HOUR_UTC = 11;
const REBUTTAL_DURATION_MS = 2 * 60 * 60 * 1000;
const FULL_CYCLE_MS = 24 * 60 * 60 * 1000;

/**
 * 다음 매일 20:00 KST 의 UTC ISO 를 계산.
 * - 현재가 오늘 20:00 KST 이전이면 오늘 20:00 KST.
 * - 이미 지났으면 내일 20:00 KST.
 */
export function nextDailyDropIso(): string {
  return nextDailyDrop().toISOString();
}

export function nextDailyDrop(): Date {
  const now = new Date();
  const target = new Date(now);
  target.setUTCHours(KST_DROP_HOUR_UTC, 0, 0, 0);
  if (now.getTime() >= target.getTime()) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target;
}

/**
 * 특정 날(KST 자정 기준) 의 20:00 KST 시각.
 * daysOffset = 0 이면 오늘 20:00 KST, -1 이면 어제 20:00 KST.
 */
export function dailyDropAt(daysOffset: number): Date {
  const d = new Date();
  d.setUTCHours(KST_DROP_HOUR_UTC, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d;
}

/**
 * 주제의 다음 phase 시각 + 라벨.
 *
 * 입력: topic.status + topic.scheduledDate (그 주제의 시작 시각 = D-Day 20:00 KST)
 * 출력:
 *   - SCHEDULED/COLLECTING → 매칭 시작 (= scheduledDate)
 *   - MATCHING/REBUTTING → 시민 평가 시작 (= scheduledDate + 2h)
 *   - VOTING → 정체 공개 (= scheduledDate + 24h)
 *   - CLOSED → null (이미 종료)
 */
export function getNextPhaseAt(topic: {
  scheduledDate: Date;
  status: string;
}): { label: string; at: Date } | null {
  const sd = topic.scheduledDate;
  switch (topic.status) {
    case "SCHEDULED":
    case "COLLECTING":
      return { label: "매칭 시작", at: sd };
    case "MATCHING":
    case "REBUTTING":
      return { label: "시민 평가 시작", at: new Date(sd.getTime() + REBUTTAL_DURATION_MS) };
    case "VOTING":
      return { label: "정체 공개", at: new Date(sd.getTime() + FULL_CYCLE_MS) };
    case "CLOSED":
    default:
      return null;
  }
}

/**
 * 주제의 phase 단계 (0~3) — 게이지 표시용.
 * 0: 입론 수집, 1: 반박, 2: 시민 평가, 3: 종료
 */
export function getPhaseIndex(status: string): number {
  switch (status) {
    case "SCHEDULED":
    case "COLLECTING":
      return 0;
    case "MATCHING":
    case "REBUTTING":
      return 1;
    case "VOTING":
      return 2;
    case "CLOSED":
      return 3;
    default:
      return 0;
  }
}
