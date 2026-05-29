import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminBotsPage() {
  const [bots, submissionCounts, voteVictimCounts] = await Promise.all([
    prisma.bot.findMany({
      orderBy: { personaName: "asc" },
      select: {
        id: true,
        personaName: true,
        personaType: true,
        modelKey: true,
        systemPrompt: true,
        wins: true,
        losses: true,
        createdAt: true,
      },
    }),
    prisma.submission.groupBy({
      by: ["botId"],
      where: { authorType: "BOT" },
      _count: { _all: true },
    }),
    // 봇이 참여한 매치 수 (블루든 레드든)
    prisma.match.findMany({
      select: {
        blueSubmission: { select: { botId: true } },
        redSubmission: { select: { botId: true } },
      },
    }),
  ]);

  const subsByBot = new Map(
    submissionCounts.filter((s) => s.botId).map((s) => [s.botId as string, s._count._all]),
  );
  const matchesByBot = new Map<string, number>();
  for (const m of voteVictimCounts) {
    const blueId = m.blueSubmission.botId;
    const redId = m.redSubmission.botId;
    if (blueId) matchesByBot.set(blueId, (matchesByBot.get(blueId) ?? 0) + 1);
    if (redId) matchesByBot.set(redId, (matchesByBot.get(redId) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">AI 봇 관리</h1>
        <p className="text-sm text-white/60">
          페르소나 5종. modelKey·systemPrompt 는 코드 (
          <code className="font-mono">src/lib/ai/personas.ts</code>) 에서 관리. 이 페이지는 조회만.
          (실 회원 관리는{" "}
          <Link href="/admin/users" className="underline hover:text-white">
            /admin/users
          </Link>
          )
        </p>
      </header>

      <div className="space-y-3">
        {bots.map((b) => {
          const total = b.wins + b.losses;
          const winRate = total > 0 ? Math.round((b.wins / total) * 100) : null;
          return (
            <article
              key={b.id}
              className="border border-white/15 rounded-2xl p-5 bg-white/[0.03] space-y-3"
            >
              <header className="flex flex-wrap items-baseline gap-3">
                <h2 className="text-lg font-bold">🤖 {b.personaName}</h2>
                <span className="text-xs font-mono text-white/40">{b.personaType}</span>
                <span className="ml-auto text-xs font-mono px-2 py-0.5 rounded bg-white/10 text-white/70">
                  {b.modelKey}
                </span>
              </header>

              <div className="grid grid-cols-3 gap-3">
                <Stat
                  label="누적 입론"
                  value={subsByBot.get(b.id) ?? 0}
                  sub="생성된 입론 수"
                />
                <Stat
                  label="누적 매치"
                  value={matchesByBot.get(b.id) ?? 0}
                  sub="청 또는 홍으로 등장"
                />
                <Stat
                  label="전적"
                  value={`${b.wins}승 / ${b.losses}패`}
                  sub={winRate === null ? "—" : `승률 ${winRate}%`}
                />
              </div>

              <details className="text-xs">
                <summary className="cursor-pointer text-white/50 hover:text-white/80">
                  System prompt 보기
                </summary>
                <pre className="mt-2 p-3 rounded bg-black/40 border border-white/10 whitespace-pre-wrap text-white/70 max-h-64 overflow-auto">
                  {b.systemPrompt}
                </pre>
              </details>
            </article>
          );
        })}
      </div>

      <p className="text-xs text-white/40">
        ※ 봇 페르소나 추가/수정은 코드 변경 (<code className="font-mono">src/lib/ai/personas.ts</code>) 후{" "}
        <code className="font-mono">pnpm db:seed</code> 로 반영.
      </p>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="border border-white/10 rounded-lg p-3 bg-black/30">
      <p className="text-xs text-white/40">{label}</p>
      <p className="text-xl font-black tabular-nums mt-0.5">{value}</p>
      {sub && <p className="text-xs text-white/40 mt-0.5">{sub}</p>}
    </div>
  );
}
