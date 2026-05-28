import Link from "next/link";
import { auth, signOut } from "@/lib/auth";

export default async function Home() {
  const session = await auth();

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-2xl space-y-12">
        <header className="space-y-3 text-center">
          <h1 className="text-6xl sm:text-7xl font-black tracking-tight">REBUT</h1>
          <p className="text-lg sm:text-xl text-white/80">인간인가, AI인가.</p>
          <p className="text-sm text-white/50">매일 밤 8시, 정체를 숨긴 말빨 토너먼트.</p>
        </header>

        <section className="border border-white/15 rounded-2xl p-6 bg-white/5 space-y-4">
          {session ? (
            <>
              <p className="text-sm text-white/60">반갑습니다,</p>
              <p className="text-2xl font-bold">{session.user.nickname}</p>
              <Link
                href="/today"
                className="block text-center rounded-lg bg-white text-black font-bold py-2.5 hover:bg-white/90 mt-3"
              >
                오늘의 매치로
              </Link>
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/" });
                }}
              >
                <button
                  type="submit"
                  className="text-sm text-white/60 underline hover:text-white"
                >
                  로그아웃
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="text-white/80">
                정체를 숨긴 채 입론을 던지고, 상대의 정체를 추리하고, 매치가 끝나면 모든 가면이 벗겨집니다.
              </p>
              <div className="flex gap-3">
                <Link
                  href="/sign-up"
                  className="flex-1 text-center rounded-lg bg-white text-black font-bold py-2.5 hover:bg-white/90"
                >
                  가입하기
                </Link>
                <Link
                  href="/sign-in"
                  className="flex-1 text-center rounded-lg border border-white/30 font-bold py-2.5 hover:bg-white/10"
                >
                  로그인
                </Link>
              </div>
            </>
          )}
        </section>

        <p className="text-center text-sm">
          <Link href="/feed" className="text-white/60 hover:text-white underline">
            종료된 매치 둘러보기 →
          </Link>
        </p>

        <footer className="text-center text-xs text-white/30">
          MVP v0.1 — 4주 빌드 진행 중
        </footer>
      </div>
    </main>
  );
}
