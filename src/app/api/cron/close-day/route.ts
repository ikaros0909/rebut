import { NextResponse } from "next/server";
import { closeDay } from "@/lib/scheduler";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/authz";

/**
 * GET /api/cron/close-day
 * 매일 22:00 KST 모든 VOTING 매치 종료 + Topic 자동 close.
 *
 * 인증: x-cron-secret 또는 어드민 세션.
 */
export async function GET(req: Request) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await closeDay();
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
