import Link from "next/link";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// 라이브 토론 — 부가 도구.
// 실제 토론 화면은 외부 이너뷰밋 솔루션을 호출. 현 시점은 API 명세 대기 중이라
// placeholder 페이지로 메뉴 위치만 잡아둠.
// 스펙: docs/01_MVP_SPEC.md §2bis.1

export default async function DiscussionsIndexPage() {
  const session = await auth();

  return (
    <main className="flex-1 px-6 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-white/40">
            부가 도구
          </p>
          <h1 className="text-3xl font-black">라이브 토론</h1>
          <p className="text-sm text-white/60">
            메인 매치(튜링 아레나) 와 별개로, 사용자끼리 실시간 토론방을 만들고
            초대할 수 있는 공간입니다.
          </p>
        </header>

        <section className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.04] p-5 space-y-2">
          <p className="text-sm font-bold text-amber-300">🚧 준비 중</p>
          <p className="text-sm text-white/80 leading-relaxed">
            이너뷰밋 솔루션 API 연동 작업 진행 중. API 명세 적용이 끝나면
            토론방 생성 / 입장 기능이 활성화됩니다.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-bold">예정된 기능</h2>
          <ul className="space-y-2 text-sm text-white/80">
            <Item>
              <strong>방 만들기</strong> — 로그인한 사용자 누구나 새 토론방을
              만들 수 있어요. URL 이 자동으로 발급됩니다.
            </Item>
            <Item>
              <strong>공개 / 비공개</strong> — 누구나 참여하는 공개 방, 또는
              비밀번호로 보호되는 비공개 방.
            </Item>
            <Item>
              <strong>이너뷰밋 팝업</strong> — 실제 토론 화면은 외부 이너뷰밋
              솔루션이 팝업으로 띄웁니다.
            </Item>
            <Item>
              <strong>메인 매치와 분리</strong> — 라이브 토론의 결과는 본인의
              매치 전적·랭킹에 영향을 주지 않아요. 자유 활용 도구입니다.
            </Item>
          </ul>
        </section>

        {!session?.user && (
          <p className="text-xs text-white/50">
            <Link
              href="/sign-in?callbackUrl=/discussions"
              className="underline hover:text-white"
            >
              로그인
            </Link>{" "}
            하면 토론방 생성 / 초대 기능이 열립니다.
          </p>
        )}
      </div>
    </main>
  );
}

function Item({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="text-white/40 mt-0.5">·</span>
      <span className="text-white/80 leading-relaxed">{children}</span>
    </li>
  );
}
