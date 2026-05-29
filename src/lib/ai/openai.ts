import OpenAI from "openai";
import type { ChatFn } from "./types";
import { requireSetting } from "@/lib/settings/service";

// API 키는 관리자 모드에서 변경 가능 (AppSetting).
// 동일 키 재호출 시 OpenAI 클라이언트는 재사용, 키가 바뀌면 새로 만든다.
let _client: OpenAI | null = null;
let _cachedKey: string | null = null;

async function client(): Promise<OpenAI> {
  const apiKey = await requireSetting("OPENAI_API_KEY", "OpenAI API Key");
  if (_client && _cachedKey === apiKey) return _client;
  _client = new OpenAI({ apiKey });
  _cachedKey = apiKey;
  return _client;
}

// 일부 reasoning 모델 (gpt-5-*, o1-*, o3-*, gpt-4.1-* 등) 은
// temperature 가 default(1) 외엔 'unsupported_value' 에러.
// 첫 호출에서 감지하면 캐싱해 다음부터 빼고 보냄.
const TEMP_UNSUPPORTED = new Set<string>();

function isTemperatureError(e: unknown): boolean {
  return (
    e instanceof Error &&
    e.message.toLowerCase().includes("temperature") &&
    e.message.toLowerCase().includes("unsupported")
  );
}

export const openaiChat: ChatFn = async (req, model) => {
  const start = Date.now();
  const baseParams = {
    model,
    messages: [
      { role: "system" as const, content: req.system },
      ...req.messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    max_completion_tokens: req.maxTokens ?? 600,
  };

  const sendWithoutTemp = TEMP_UNSUPPORTED.has(model);
  const c = await client();

  let res;
  try {
    res = await c.chat.completions.create(
      sendWithoutTemp
        ? baseParams
        : { ...baseParams, temperature: req.temperature ?? 0.9 },
    );
  } catch (e) {
    if (isTemperatureError(e) && !sendWithoutTemp) {
      TEMP_UNSUPPORTED.add(model);
      res = await c.chat.completions.create(baseParams);
    } else {
      throw e;
    }
  }

  const text = res.choices[0]?.message?.content ?? "";
  return {
    text,
    latencyMs: Date.now() - start,
    usage: {
      inputTokens: res.usage?.prompt_tokens,
      outputTokens: res.usage?.completion_tokens,
    },
  };
};
