// 관리자 모드에서 다룰 수 있는 설정 키 카탈로그.
// .env 의 일부 변수를 DB(AppSetting 테이블)로 옮긴다.
//
// 룰:
//  - isSecret=true 는 저장 시 AES-256-GCM 암호화 (lib/settings/crypto.ts).
//  - restartRequired=true 인 항목은 프로세스 시작 시 1회 읽혀 cron/log 에 박힘.
//    DB 에서 바꿔도 다음 재시작 후 반영.
//  - envFallback: DB 미설정 시 process.env 값을 그대로 사용 (마이그레이션 호환).

export type SettingCategory = "ai" | "schedule" | "feature";

export interface SettingDef {
  key: string;
  isSecret: boolean;
  category: SettingCategory;
  label: string;
  description: string;
  /** DB 미설정 시 fallback 으로 읽을 process.env 키. 보통 같음. */
  envFallback?: string;
  /** 값이 비었을 때 사용할 기본값 (envFallback 도 비었을 때만). */
  defaultValue?: string;
  /** 변경 후 서버 재시작이 필요한 항목인지 (UI 라벨용). */
  restartRequired?: boolean;
  /** UI 가 노출할 placeholder. */
  placeholder?: string;
}

export const SETTING_CATALOG: Record<string, SettingDef> = {
  OPENAI_API_KEY: {
    key: "OPENAI_API_KEY",
    isSecret: true,
    category: "ai",
    label: "OpenAI API Key",
    description: "봇 입론·반박·심판·톤 검수에 사용. https://platform.openai.com/api-keys",
    envFallback: "OPENAI_API_KEY",
    placeholder: "sk-...",
  },
  GOOGLE_API_KEY: {
    key: "GOOGLE_API_KEY",
    isSecret: true,
    category: "ai",
    label: "Google Gemini API Key",
    description: "검사봇·감성봇 등 Gemini 페르소나에 사용. https://aistudio.google.com/app/apikey",
    envFallback: "GOOGLE_API_KEY",
    placeholder: "AIza...",
  },
  USE_MOCK_AI: {
    key: "USE_MOCK_AI",
    isSecret: false,
    category: "feature",
    label: "Mock AI 모드",
    description: "true 일 때 외부 LLM 호출 없이 결정적 가짜 응답. 비용 0 흐름 테스트용.",
    envFallback: "USE_MOCK_AI",
    defaultValue: "false",
    placeholder: "true | false",
  },
  DAILY_MATCH_START_KST: {
    key: "DAILY_MATCH_START_KST",
    isSecret: false,
    category: "schedule",
    label: "데일리 매치 시작 시각 (KST)",
    description: "매일 매칭 시작 시각. 형식 HH:mm. 변경 시 서버 재시작 필요 (cron 등록 시점에 1회 읽음).",
    envFallback: "DAILY_MATCH_START_KST",
    defaultValue: "20:00",
    restartRequired: true,
    placeholder: "20:00",
  },
};

export const SETTING_KEYS = Object.keys(SETTING_CATALOG);

export function getSettingDef(key: string): SettingDef | undefined {
  return SETTING_CATALOG[key];
}

/** boolean 으로 해석되는 문자열인지 — "true" 만 true 로 판정 (기존 process.env 관례 유지). */
export function asBool(value: string | null | undefined): boolean {
  return value === "true";
}
