import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { submissionSchema } from "@/lib/validations/submission";
import { moderateContent } from "@/lib/ai/moderation";

/**
 * POST /api/topics/[topicId]/submissions
 *
 * 흐름:
 *  1. 인증 확인
 *  2. 주제 존재 + 입론 수집 가능 상태 확인
 *  3. 1인 1입론 (당일) — 중복 차단
 *  4. AI 톤 검수 (실패 시 422 + reason)
 *  5. Submission 생성 (USER 유형)
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ topicId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { topicId } = await params;

  const topic = await prisma.topic.findUnique({ where: { id: topicId } });
  if (!topic) {
    return NextResponse.json({ error: "주제를 찾을 수 없습니다." }, { status: 404 });
  }

  // 현재 입론을 받는 상태인지 확인
  // MVP: SCHEDULED / COLLECTING 단계에서만 허용
  if (!["SCHEDULED", "COLLECTING"].includes(topic.status)) {
    return NextResponse.json(
      { error: `현재 입론을 받지 않는 단계입니다. (상태: ${topic.status})` },
      { status: 409 },
    );
  }

  const raw = (await req.json().catch(() => null)) as unknown;
  const parsed = submissionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "입력값이 올바르지 않습니다.", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  // 1인 1입론
  const already = await prisma.submission.findFirst({
    where: {
      topicId,
      authorType: "USER",
      userId: session.user.id,
    },
    select: { id: true },
  });
  if (already) {
    return NextResponse.json({ error: "이미 입론을 제출했습니다." }, { status: 409 });
  }

  // AI 톤 검수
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

  const submission = await prisma.submission.create({
    data: {
      topicId,
      authorType: "USER",
      userId: session.user.id,
      content: parsed.data.content,
      stance: parsed.data.stance,
      toneCheckPassed: true,
      toneCheckNotes: null,
    },
    select: { id: true, createdAt: true },
  });

  return NextResponse.json({ submission }, { status: 201 });
}
