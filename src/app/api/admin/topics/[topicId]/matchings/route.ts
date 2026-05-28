import { NextResponse } from "next/server";
import { requireAdmin, HttpError } from "@/lib/authz";
import { runMatchingForTopic } from "@/lib/matching-runner";

/**
 * POST /api/admin/topics/[topicId]/matchings
 * 어드민 트리거. 한 주제에 대해 매칭을 실행한다.
 * 응답은 매칭 결과 통계만 (정체 정보 제외).
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ topicId: string }> },
) {
  try {
    await requireAdmin();
    const { topicId } = await params;
    const result = await runMatchingForTopic(topicId);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    if (e instanceof HttpError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    const msg = e instanceof Error ? e.message : "알 수 없는 에러";
    console.error("[admin matching]", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
