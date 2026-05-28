import { NextResponse } from "next/server";
import { requireAdmin, HttpError } from "@/lib/authz";
import { runCloseForMatch } from "@/lib/close-runner";

/**
 * POST /api/admin/matches/[matchId]/close
 * VOTING 상태의 매치를 CLOSED 로 전이 (정체 공개 + 전적 갱신 + 정체 추측 정확도 갱신).
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  try {
    await requireAdmin();
    const { matchId } = await params;
    const result = await runCloseForMatch(matchId);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    if (e instanceof HttpError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    const msg = e instanceof Error ? e.message : "알 수 없는 에러";
    console.error("[admin close]", e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
