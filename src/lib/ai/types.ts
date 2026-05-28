// AI provider 공통 인터페이스
// 모든 LLM 호출은 이 타입을 통과한다.

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  /** system prompt — 페르소나/역할 정의 */
  system: string;
  /** 대화 히스토리 (최소 1개 user 메시지) */
  messages: ChatMessage[];
  /** 응답 길이 상한 (tokens). 기본 600 */
  maxTokens?: number;
  /** 창발성. 기본 0.9 (페르소나 다양성 ↑) */
  temperature?: number;
}

export interface ChatResponse {
  text: string;
  /** 실제 사용된 모델 식별자 — 예: "openai:gpt-5-mini" */
  modelKey: string;
  latencyMs: number;
  /** provider 가 제공하면 채움 */
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

/** 각 provider 가 구현해야 하는 함수 */
export type ChatFn = (req: ChatRequest, modelName: string) => Promise<Omit<ChatResponse, "modelKey">>;

/**
 * modelKey 포맷: "provider:model"
 * 예) "openai:gpt-5-mini", "google:gemini-2.5-flash", "mock:default"
 */
export function parseModelKey(modelKey: string): { provider: string; model: string } {
  const idx = modelKey.indexOf(":");
  if (idx < 0) throw new Error(`Invalid modelKey: "${modelKey}". 형식: "provider:model"`);
  return {
    provider: modelKey.slice(0, idx),
    model: modelKey.slice(idx + 1),
  };
}
