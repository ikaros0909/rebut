import { parseModelKey, type ChatRequest, type ChatResponse } from "./types";
import { openaiChat } from "./openai";
import { geminiChat } from "./gemini";
import { mockChat } from "./mock";
import { getSetting } from "@/lib/settings/service";
import { asBool } from "@/lib/settings/catalog";

/**
 * 단일 진입점. modelKey 만 알면 어떤 provider 든 호출 가능.
 *
 * @example
 *   await chat("openai:gpt-5-mini", { system, messages })
 *   await chat("google:gemini-2.5-flash", { ... })
 */
export async function chat(modelKey: string, req: ChatRequest): Promise<ChatResponse> {
  // 전역 mock 모드 — 키 절약 + 결정적 테스트
  if (asBool(await getSetting("USE_MOCK_AI"))) {
    const { model } = parseModelKey(modelKey);
    const res = await mockChat(req, model);
    return { ...res, modelKey };
  }

  const { provider, model } = parseModelKey(modelKey);

  switch (provider) {
    case "openai": {
      const res = await openaiChat(req, model);
      return { ...res, modelKey };
    }
    case "google": {
      const res = await geminiChat(req, model);
      return { ...res, modelKey };
    }
    case "mock": {
      const res = await mockChat(req, model);
      return { ...res, modelKey };
    }
    default:
      throw new Error(`Unknown provider: "${provider}" (modelKey="${modelKey}")`);
  }
}
