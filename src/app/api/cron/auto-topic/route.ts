import { NextResponse } from "next/server";
import { autoCreateNextTopic } from "@/lib/scheduler";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/authz";

/**
 * GET/POST /api/cron/auto-topic
 * 어드민 수동 트리거 또는 외부 cron 호출용.
 * 매일 12:00 KST instrumentation cron 에서도 동일 함수 호출.
 *
 * 인증: x-cron-secret 헤더 또는 어드민 세션.
 */
export async function GET(req: Request) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await autoCreateNextTopic();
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
