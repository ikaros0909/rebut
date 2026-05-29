// AI 주제 생성용 캘린더 컨텍스트.
//
// 시사·뉴스는 금지지만 "지금 시점에 자연스럽게 떠오를 만한 hook"은 살린다.
// 양력 기준 월/일/요일/계절만 사용 (음력 명절은 매년 매핑 필요 — 후속 과제).
//
// docs/02_DEV_LOG.md 2026-05-29 항목 참고.

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

interface KstParts {
  year: number;
  month: number; // 1~12
  day: number;
  weekday: number; // 0=일
}

function toKstParts(utc: Date): KstParts {
  const kst = new Date(utc.getTime() + 9 * 60 * 60 * 1000);
  return {
    year: kst.getUTCFullYear(),
    month: kst.getUTCMonth() + 1,
    day: kst.getUTCDate(),
    weekday: kst.getUTCDay(),
  };
}

function weekdayHook(weekday: number): string {
  switch (weekday) {
    case 0: return "일요일 저녁 — 곧 월요일, 한 주의 시작 직전";
    case 1: return "월요일 저녁 — 월요병 한복판";
    case 2: case 3: return "평일 한복판 — 출근·업무 피로 누적";
    case 4: return "목요일 저녁 — 주말 직전, 약속·계획 솔솔";
    case 5: return "금요일 저녁 — 불금, 주말·약속·회식 화제 자연스러움";
    case 6: return "토요일 저녁 — 주말 한복판, 여가·소비·관계";
    default: return "";
  }
}

function seasonHook(month: number): string {
  if (month === 12 || month <= 2) return "겨울";
  if (month <= 5) return "봄";
  if (month <= 8) return "여름";
  return "가을";
}

// 월/일 기반 캘린더 마커. 가까운 시즌·기념일이 있으면 hook 으로 노출.
function monthlyHooks(month: number, day: number): string[] {
  const hooks: string[] = [];
  switch (month) {
    case 1:
      hooks.push("새해 다짐·신년 계획 시즌");
      if (day >= 15) hooks.push("연말정산 한복판");
      break;
    case 2:
      hooks.push("졸업·이별·새 출발 시즌");
      if (day >= 10 && day <= 16) hooks.push("발렌타인데이 즈음 — 연인·선물·돈 화제");
      break;
    case 3:
      hooks.push("신학기·새 직장 첫달 — 새 환경 적응");
      if (day >= 10 && day <= 16) hooks.push("화이트데이 즈음");
      break;
    case 4:
      if (day <= 3) hooks.push("만우절 직후");
      hooks.push("벚꽃·봄나들이 시즌");
      break;
    case 5:
      hooks.push("가정의달 — 어린이날·어버이날·스승의날 (가족·축의금·선물 자연스러움)");
      if (day >= 20) hooks.push("황금연휴 끝물·5월 마무리");
      break;
    case 6:
      hooks.push("초여름·장마 시작·여름 휴가 계획");
      break;
    case 7:
      hooks.push("본격 여름 휴가 시즌·무더위·휴가지 선택");
      break;
    case 8:
      hooks.push("휴가 끝물·개학 직전·광복절");
      break;
    case 9:
      hooks.push("환절기·가을 시작");
      break;
    case 10:
      hooks.push("단풍·여행 시즌");
      if (day >= 25) hooks.push("핼러윈 직전·코스튬·파티 화제");
      break;
    case 11:
      hooks.push("수능·송년회 시즌 슬슬·김장철");
      if (day >= 8 && day <= 13) hooks.push("빼빼로데이 즈음");
      break;
    case 12:
      hooks.push("송년회·연말·크리스마스 시즌");
      if (day >= 25) hooks.push("연말 마무리·새해 다짐 전야");
      break;
  }
  return hooks;
}

/**
 * 주제 추천용 캘린더 컨텍스트 문자열 빌드.
 * AI 프롬프트에 [지금 시점] 블록으로 주입.
 */
export function buildCalendarContext(target: Date = new Date()): string {
  const p = toKstParts(target);
  const lines: string[] = [
    `오늘은 ${p.year}년 ${p.month}월 ${p.day}일 ${WEEKDAY_KO[p.weekday]}요일 (KST).`,
    `- 계절: ${seasonHook(p.month)}`,
  ];
  const wh = weekdayHook(p.weekday);
  if (wh) lines.push(`- 요일: ${wh}`);
  for (const h of monthlyHooks(p.month, p.day)) {
    lines.push(`- 시즌: ${h}`);
  }
  return lines.join("\n");
}
