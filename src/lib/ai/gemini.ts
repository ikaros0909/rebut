import { GoogleGenerativeAI } from "@google/generative-ai";
import type { ChatFn } from "./types";
import { requireSetting } from "@/lib/settings/service";

let _client: GoogleGenerativeAI | null = null;
let _cachedKey: string | null = null;

async function client(): Promise<GoogleGenerativeAI> {
  const apiKey = await requireSetting("GOOGLE_API_KEY", "Google Gemini API Key");
  if (_client && _cachedKey === apiKey) return _client;
  _client = new GoogleGenerativeAI(apiKey);
  _cachedKey = apiKey;
  return _client;
}

export const geminiChat: ChatFn = async (req, model) => {
  const start = Date.now();
  const c = await client();
  const generative = c.getGenerativeModel({
    model,
    systemInstruction: req.system,
    generationConfig: {
      maxOutputTokens: req.maxTokens ?? 600,
      temperature: req.temperature ?? 0.9,
    },
  });

  // Gemini history: 마지막 user 메시지는 sendMessage 로, 나머지는 history 로.
  const last = req.messages[req.messages.length - 1];
  if (!last) throw new Error("messages 는 최소 1개 필요합니다.");

  const history = req.messages.slice(0, -1).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const chat = generative.startChat({ history });
  const result = await chat.sendMessage(last.content);

  return {
    text: result.response.text(),
    latencyMs: Date.now() - start,
    usage: {
      inputTokens: result.response.usageMetadata?.promptTokenCount,
      outputTokens: result.response.usageMetadata?.candidatesTokenCount,
    },
  };
};
