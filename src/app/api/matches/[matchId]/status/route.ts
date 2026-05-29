import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/matches/[matchId]/status
 * JudgingWatcher 등 클라이언트 폴링용 가벼운 status 조회.
 * 인증 불필요 (status·revealedAt 은 공개 정보).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const { matchId } = await params;
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { status: true, revealedAt: true },
  });
  if (!match) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(
    {
      status: match.status,
      revealedAt: match.revealedAt?.toISOString() ?? null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
