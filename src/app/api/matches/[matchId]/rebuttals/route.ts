import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rebuttalSchema } from "@/lib/validations/rebuttal";
import { moderateContent } from "@/lib/ai/moderation";
import { runJudgeForMatch } from "@/lib/judge-runner";

/**
 * POST /api/matches/[matchId]/rebuttals
 *
 * 인간 사용자가 본인이 입론한 매치에 대해 반박을 제출.
 * - 본인 매치 확인 (blue/red 중 본인 USER 측)
 * - 이미 반박 있으면 409
 * - AI 톤 검수
 * - 저장 후 양쪽 반박 다 있으면 status = JUDGING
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
      blueSubmission: { select: { userId: true, authorType: true } },
      redSubmission: { select: { userId: true, authorType: true } },
    },
  });
  if (!match) {
    return NextResponse.json({ error: "매치를 찾을 수 없습니다." }, { status: 404 });
  }

  // 본인이 어느 쪽인지 확인
  const myUserId = session.user.id;
  let mySide: "BLUE" | "RED" | null = null;
  if (match.blueSubmission.authorType === "USER" && match.blueSubmission.userId === myUserId) {
    mySide = "BLUE";
  } else if (match.redSubmission.authorType === "USER" && match.redSubmission.userId === myUserId) {
    mySide = "RED";
  }
  if (!mySide) {
    return NextResponse.json(
      { error: "이 매치는 본인의 매치가 아닙니다." },
      { status: 403 },
    );
  }

  if (!["PAIRED", "REBUTTING"].includes(match.status)) {
    return NextResponse.json(
      { error: `현재 반박을 받지 않는 상태입니다. (${match.status})` },
      { status: 409 },
    );
  }

  const alreadyHasMine = mySide === "BLUE" ? !!match.blueRebuttal : !!match.redRebuttal;
  if (alreadyHasMine) {
    return NextResponse.json({ error: "이미 반박을 제출했습니다." }, { status: 409 });
  }

  const raw = (await req.json().catch(() => null)) as unknown;
  const parsed = rebuttalSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "입력값이 올바르지 않습니다.", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const moderation = await moderateContent(parsed.data.content);
  if (!moderation.passed) {
    return NextResponse.json(
      {
        error: "톤 검수에서 거부됐습니다.",
        reason: moderation.reason ?? "표현을 다듬어 다시 시도해주세요.",
      },
      { status: 422 },
    );
  }

  // 저장 + 양쪽 상태 점검 후 상태 전이
  const updateData =
    mySide === "BLUE"
      ? { blueRebuttal: parsed.data.content }
      : { redRebuttal: parsed.data.content };

  const updated = await prisma.match.update({
    where: { id: matchId },
    data: updateData,
    select: { id: true, blueRebuttal: true, redRebuttal: true },
  });

  const bothDone = !!updated.blueRebuttal && !!updated.redRebuttal;
  await prisma.match.update({
    where: { id: matchId },
    data: { status: bothDone ? "JUDGING" : "REBUTTING" },
  });

  // fire-and-forget AI 심판 채점
  // 사용자는 즉시 응답 받고, 채점은 백그라운드에서 진행 (1~3초).
  // 결과는 다음 페이지 로드 시 매치 페이지에서 확인 가능.
  if (bothDone) {
    runJudgeForMatch(matchId).catch((e) => {
      console.error(`[auto-judge] match ${matchId} 실패:`, e);
    });
  }

  return NextResponse.json({ ok: true, bothDone }, { status: 201 });
}
