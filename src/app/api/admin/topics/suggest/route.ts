import { NextResponse } from "next/server";
import { requireAdmin, HttpError } from "@/lib/authz";
import { suggestTopic } from "@/lib/ai/topic-suggest";
import { nextDailyDrop } from "@/lib/time";

/**
 * POST /api/admin/topics/suggest
 * AI 가 주제 1개 제안. 어드민 폼에서 "AI 추천 받기" 버튼이 호출.
 * 응답을 받아 폼에 채우고, 어드민은 그대로 등록하거나 수정 후 등록.
 *
 * 캘린더 컨텍스트는 "다음 라운드 시작 시각"(20:00 KST) 기준으로 주입.
 */
export async function POST() {
  try {
    await requireAdmin();
    const suggestion = await suggestTopic({ targetDate: nextDailyDrop() });
    return NextResponse.json({ suggestion });
  } catch (e) {
    if (e instanceof HttpError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    const msg = e instanceof Error ? e.message : "알 수 없는 에러";
    console.error("[admin suggest]", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
