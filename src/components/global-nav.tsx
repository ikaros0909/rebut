import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import { isAdminEmail } from "@/lib/authz";

export async function GlobalNav() {
  const session = await auth();
  const isAdmin = isAdminEmail(session?.user?.email);

  return (
    <header className="border-b border-white/10">
      <div className="max-w-5xl mx-auto px-6 py-3 flex items-center gap-5">
        <Link href="/" className="text-lg font-black tracking-tight">
          REBUT
        </Link>
        <nav className="flex items-center gap-4 text-sm text-white/70">
          <Link href="/today" className="hover:text-white">
            오늘
          </Link>
          <Link href="/feed" className="hover:text-white">
            피드
          </Link>
          <Link href="/leaderboard" className="hover:text-white">
            랭킹
          </Link>
          {isAdmin && (
            <Link
              href="/admin/topics"
              className="rounded border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-xs font-bold text-amber-300 hover:bg-amber-400/20"
            >
              관리
            </Link>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          {session?.user ? (
            <>
              <Link
                href={`/u/${encodeURIComponent(session.user.nickname)}`}
                className="text-white/80 hover:text-white font-medium"
              >
                {session.user.nickname}
              </Link>
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/" });
                }}
              >
                <button type="submit" className="text-white/40 hover:text-white text-xs">
                  로그아웃
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/sign-in" className="text-white/70 hover:text-white">
                로그인
              </Link>
              <Link
                href="/sign-up"
                className="rounded bg-white text-black font-bold px-3 py-1 hover:bg-white/90"
              >
                가입
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
