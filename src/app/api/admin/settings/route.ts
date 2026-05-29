import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, HttpError } from "@/lib/authz";
import { listSettings, setSetting } from "@/lib/settings/service";
import { SETTING_CATALOG, SETTING_KEYS } from "@/lib/settings/catalog";

const updateSchema = z.object({
  key: z.string().refine((v) => SETTING_KEYS.includes(v), "알 수 없는 설정 키"),
  value: z.string(),
});

export async function GET() {
  try {
    await requireAdmin();
    const settings = await listSettings();
    return NextResponse.json({ settings });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request) {
  try {
    const { userId } = await requireAdmin();
    const raw = (await req.json().catch(() => null)) as unknown;
    const parsed = updateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "입력값이 올바르지 않습니다.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { key, value } = parsed.data;

    // 값 형식 가벼운 검증 (UI 가드와 별개로 서버에서도 한 번 더)
    const def = SETTING_CATALOG[key];
    const trimmed = value.trim();
    if (trimmed.length > 0 && def.key === "DAILY_MATCH_START_KST") {
      if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
        return NextResponse.json(
          { error: "DAILY_MATCH_START_KST 는 HH:mm 형식이어야 합니다 (예: 20:00)." },
          { status: 400 },
        );
      }
    }
    if (trimmed.length > 0 && def.key === "USE_MOCK_AI") {
      if (trimmed !== "true" && trimmed !== "false") {
        return NextResponse.json(
          { error: "USE_MOCK_AI 는 true 또는 false 여야 합니다." },
          { status: 400 },
        );
      }
    }

    await setSetting(key, value, { updatedBy: userId });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

function errorResponse(e: unknown) {
  if (e instanceof HttpError) {
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
  console.error("[admin/settings]", e);
  return NextResponse.json({ error: "서버 오류" }, { status: 500 });
}
