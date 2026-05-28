import { NextResponse } from "next/server";
import { startDay } from "@/lib/scheduler";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/authz";

/**
 * GET /api/cron/start-day
 * 매일 20:00 KST 데일리 매칭 트리거.
 *
 * 인증:
 *  - `x-cron-secret` 헤더가 CRON_SECRET 와 일치  (Vercel Cron / 외부 cron)
 *  - 또는 어드민 로그인 세션 (수동 트리거 / 디버깅)
 *
 * Vercel Cron 사용 시 vercel.json 에 등록.
 */
export async function GET(req: Request) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await startDay();
  return NextResponse.json({ ok: true, result });
}

export const POST = GET;

async function isAuthorized(req: Request): Promise<boolean> {
  const headerSecret = req.headers.get("x-cron-secret");
  const envSecret = process.env.CRON_SECRET;
  if (envSecret && headerSecret === envSecret) return true;

  const session = await auth();
  if (session?.user?.email && isAdminEmail(session.user.email)) return true;

  return false;
}
