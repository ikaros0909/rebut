export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm border border-white/15 rounded-2xl p-6 bg-white/5 backdrop-blur">
        {children}
      </div>
      <p className="mt-8 text-xs text-white/40">인간인가, AI인가.</p>
    </div>
  );
}
