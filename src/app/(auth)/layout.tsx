import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-black text-white p-6">
      <Link href="/" className="mb-8 text-3xl font-black tracking-tight">
        REBUT
      </Link>
      <div className="w-full max-w-sm border border-white/15 rounded-2xl p-6 bg-white/5 backdrop-blur">
        {children}
      </div>
      <p className="mt-8 text-xs text-white/40">인간인가, AI인가.</p>
    </div>
  );
}
