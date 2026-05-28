import OpenAI from "openai";
import type { ChatFn } from "./types";

let _client: OpenAI | null = null;
function client(): OpenAI {
  if (!_client) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY 가 설정되지 않았습니다.");
    }
    _client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _client;
}

export const openaiChat: ChatFn = async (req, model) => {
  const start = Date.now();
  const res = await client().chat.completions.create({
    model,
    messages: [
      { role: "system", content: req.system },
      ...req.messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    max_completion_tokens: req.maxTokens ?? 600,
    temperature: req.temperature ?? 0.9,
  });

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
