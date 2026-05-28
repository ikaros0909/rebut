import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";

/**
 * POST /api/matches/[matchId]/rematch
 *
 * 도전장 보내기.
 *  - 본인이 참여한 매치만 가능
 *  - 매치가 CLOSED 상태여야 함 (정체 공개 후)
 *  - 본인이 패자 또는 무승부일 때만 (이긴 사람이 도전 못 함)
 *  - 같은 매치에 중복 도전 금지
 *  - 상대가 BOT 이면 targetUserId = null + RematchRequest 만들고 매칭 엔진이 같은 봇으로 페어링
 *  - 상대가 USER 이면 targetUserId = 상대 userId
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { matchId } = await params;
  const myId = session.user.id;

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      blueSubmission: { select: { authorType: true, userId: true, botId: true } },
      redSubmission: { select: { authorType: true, userId: true, botId: true } },
    },
  });
  if (!match) {
    return NextResponse.json({ error: "매치를 찾을 수 없습니다." }, { status: 404 });
  }
  if (match.status !== "CLOSED") {
    return NextResponse.json(
      { error: "정체가 공개된 매치만 복수전 신청이 가능합니다." },
      { status: 409 },
    );
  }

  // 본인이 어느 쪽?
  let mySide: "BLUE" | "RED" | null = null;
  if (match.blueSubmission.authorType === "USER" && match.blueSubmission.userId === myId) {
    mySide = "BLUE";
  } else if (match.redSubmission.authorType === "USER" && match.redSubmission.userId === myId) {
    mySide = "RED";
  }
  if (!mySide) {
    return NextResponse.json(
      { error: "본인이 참여한 매치만 도전 가능합니다." },
      { status: 403 },
    );
  }

  // 이긴 사람은 도전 불가
  const verdict = match.aiVerdict as unknown as AiVerdict | null;
  if (verdict?.winner === mySide) {
    return NextResponse.json(
      { error: "이긴 사람은 도전장을 보낼 수 없습니다. (진 사람이 복수해야지)" },
      { status: 409 },
    );
  }

  // 중복 도전 차단 (스키마에 unique 제약 없어 앱 레이어에서 가드)
  const existing = await prisma.rematchRequest.findFirst({
    where: { requesterId: myId, originMatchId: matchId },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ error: "이미 도전했습니다." }, { status: 409 });
  }

  // 상대 측 결정
  const opponentSub = mySide === "BLUE" ? match.redSubmission : match.blueSubmission;
  const targetUserId = opponentSub.authorType === "USER" ? opponentSub.userId : null;
  // (봇이면 targetUserId=null, 매칭 엔진이 originMatch 에서 동적으로 botId 추출)

  const req = await prisma.rematchRequest.create({
    data: {
      requesterId: myId,
      targetUserId,
      originMatchId: matchId,
    },
    select: { id: true },
  });
  return NextResponse.json(
    { rematch: req, opponentType: opponentSub.authorType },
    { status: 201 },
  );
}
