import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, HttpError } from "@/lib/authz";
import { createTopicSchema } from "@/lib/validations/topic";

export async function GET() {
  try {
    await requireAdmin();
    const topics = await prisma.topic.findMany({
      orderBy: { scheduledDate: "desc" },
      take: 50,
      select: {
        id: true,
        title: true,
        description: true,
        scheduledDate: true,
        status: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ topics });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();

    const raw = (await req.json().catch(() => null)) as unknown;
    const parsed = createTopicSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "입력값이 올바르지 않습니다.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { title, description, scheduledDate } = parsed.data;
    const target = new Date(scheduledDate);

    // 컨셉 §4.④: 매일 1주제. 같은 날에 SCHEDULED/COLLECTING/MATCHING/REBUTTING/VOTING 주제 있으면 거부.
    const dayStart = new Date(target);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const conflicting = await prisma.topic.findFirst({
      where: {
        scheduledDate: { gte: dayStart, lt: dayEnd },
        status: { in: ["SCHEDULED", "COLLECTING", "MATCHING", "REBUTTING", "VOTING"] },
      },
      select: { id: true, title: true, status: true },
    });
    if (conflicting) {
      return NextResponse.json(
        {
          error: `같은 날(${dayStart.toISOString().slice(0, 10)})에 이미 진행 중인 주제가 있습니다: "${conflicting.title}" (${conflicting.status}). 매일 1주제만 허용됩니다.`,
        },
        { status: 409 },
      );
    }

    const topic = await prisma.topic.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        scheduledDate: target,
        status: "SCHEDULED",
      },
    });
    return NextResponse.json({ topic }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

function errorResponse(e: unknown) {
  if (e instanceof HttpError) {
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
  console.error("[admin/topics]", e);
  return NextResponse.json({ error: "서버 오류" }, { status: 500 });
}
