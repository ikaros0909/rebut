import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/authz";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?callbackUrl=/admin/topics");
  if (!isAdminEmail(session.user.email)) {
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold mb-2">접근 권한 없음</h1>
        <p className="text-white/60 text-sm">어드민으로 등록된 계정만 접근 가능합니다.</p>
        <Link href="/" className="mt-6 text-white underline">
          홈으로
        </Link>
      </main>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="border-b border-white/10 px-6 py-4 flex items-center gap-4">
        <Link href="/" className="text-lg font-black tracking-tight">
          REBUT
        </Link>
        <span className="text-xs text-white/40">/ admin</span>
        <nav className="ml-auto flex gap-4 text-sm">
          <Link href="/admin/topics" className="hover:underline">
            주제 관리
          </Link>
        </nav>
      </header>
      <div className="flex-1 px-6 py-8 max-w-4xl w-full mx-auto">{children}</div>
    </div>
  );
}
