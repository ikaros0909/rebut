import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { voteSchema, MIN_WATCH_MS } from "@/lib/validations/vote";

/**
 * POST /api/matches/[matchId]/votes
 * 시민 평가 제출.
 *
 * 규칙:
 *  - 로그인 필요
 *  - 매치 상태 VOTING 만 허용 (PAIRED/REBUTTING/JUDGING/CLOSED 거부)
 *  - 본인이 참여한 매치엔 투표 불가 (이해충돌)
 *  - 매치당 1표 (@@unique([matchId, voterId]))
 *  - watchTimeMs >= MIN_WATCH_MS (어뷰징 가드)
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { matchId } = await params;

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      blueSubmission: { select: { authorType: true, userId: true } },
      redSubmission: { select: { authorType: true, userId: true } },
    },
  });
  if (!match) {
    return NextResponse.json({ error: "매치를 찾을 수 없습니다." }, { status: 404 });
  }
  if (match.status !== "VOTING") {
    return NextResponse.json(
      { error: `현재 평가를 받지 않는 상태입니다. (${match.status})` },
      { status: 409 },
    );
  }

  // 본인 매치 거부
  const myId = session.user.id;
  if (
    (match.blueSubmission.authorType === "USER" && match.blueSubmission.userId === myId) ||
    (match.redSubmission.authorType === "USER" && match.redSubmission.userId === myId)
  ) {
    return NextResponse.json(
      { error: "본인이 참여한 매치는 평가할 수 없습니다." },
      { status: 403 },
    );
  }

  const raw = (await req.json().catch(() => null)) as unknown;
  const parsed = voteSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "입력값이 올바르지 않습니다.", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  if (parsed.data.watchTimeMs < MIN_WATCH_MS) {
    return NextResponse.json(
      { error: `최소 ${Math.ceil(MIN_WATCH_MS / 1000)}초 이상 매치를 본 후 투표할 수 있습니다.` },
      { status: 422 },
    );
  }

  try {
    const vote = await prisma.vote.create({
      data: {
        matchId,
        voterId: myId,
        choice: parsed.data.choice,
        comment: parsed.data.comment || null,
        watchTimeMs: parsed.data.watchTimeMs,
        guessedBlueIsAi: parsed.data.guessedBlueIsAi ?? null,
        guessedRedIsAi: parsed.data.guessedRedIsAi ?? null,
      },
      select: { id: true },
    });
    return NextResponse.json({ vote }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: "이미 투표했습니다." }, { status: 409 });
    }
    console.error("[votes]", e);
    return NextResponse.json({ error: "서버 오류" }, { status: 500 });
  }
}
