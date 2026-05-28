import { auth } from "@/lib/auth";

/** ADMIN_EMAILS 환경변수 (콤마 구분) 기반 권한 체크. */
function adminEmailSet(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return adminEmailSet().has(email.toLowerCase());
}

/** 서버 컴포넌트/라우트에서 현재 사용자가 어드민인지 확인. */
export async function requireAdmin(): Promise<{ userId: string; email: string }> {
  const session = await auth();
  if (!session?.user?.email) {
    throw new HttpError(401, "로그인이 필요합니다.");
  }
  if (!isAdminEmail(session.user.email)) {
    throw new HttpError(403, "어드민 권한이 필요합니다.");
  }
  return { userId: session.user.id, email: session.user.email };
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
