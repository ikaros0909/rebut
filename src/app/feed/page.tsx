import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const matches = await prisma.match.findMany({
    where: { status: "CLOSED" },
    orderBy: { revealedAt: "desc" },
    take: 30,
    include: {
      topic: { select: { id: true, title: true } },
      blueSubmission: {
        select: { authorType: true, bot: { select: { personaName: true } } },
      },
      redSubmission: {
        select: { authorType: true, bot: { select: { personaName: true } } },
      },
      _count: { select: { votes: true } },
    },
  });

  return (
    <main className="flex-1 px-6 py-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="space-y-2">
          <p className="text-xs text-white/40 uppercase tracking-wider">REBUT FEED</p>
          <h1 className="text-3xl font-black">종료된 매치</h1>
          <p className="text-sm text-white/60">
            정체가 공개된 매치들. 어떤 매치는 AI 가 인간을 KO 했고, 어떤 매치는 인간이 AI 를 잡았다.
          </p>
        </header>

        {matches.length === 0 ? (
          <p className="text-white/50 text-sm">아직 종료된 매치가 없습니다.</p>
        ) : (
          <ul className="space-y-3">
            {matches.map((m) => {
              const v = m.aiVerdict as unknown as AiVerdict | null;
              const blueId = identityLabel(m.blueSubmission);
              const redId = identityLabel(m.redSubmission);
              const aiWinner = v?.winner ?? "DRAW";

              const totalVotes = m.blueVoteCount + m.redVoteCount;
              const civicWinner =
                totalVotes === 0
                  ? null
                  : m.blueVoteCount === m.redVoteCount
                    ? "DRAW"
                    : m.blueVoteCount > m.redVoteCount
                      ? "BLUE"
                      : "RED";
              const disagreement = v && civicWinner && aiWinner !== civicWinner;

              return (
                <li key={m.id}>
                  <Link
                    href={`/match/${m.id}`}
                    className="block border border-white/15 rounded-2xl p-4 bg-white/5 hover:bg-white/10 transition-colors"
                  >
                    <p className="text-xs text-white/40 mb-2 truncate">{m.topic.title}</p>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="font-bold text-sky-400 truncate flex-1 text-right">{blueId}</span>
                      <span className="text-white/30 text-xs">vs</span>
                      <span className="font-bold text-rose-400 truncate flex-1">{redId}</span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-white/50">
                        AI:{" "}
                        <span
                          className={
                            aiWinner === "BLUE"
                              ? "text-sky-400"
                              : aiWinner === "RED"
                                ? "text-rose-400"
                                : "text-white/60"
                          }
                        >
                          {aiWinner === "DRAW" ? "DRAW" : aiWinner === "BLUE" ? "청 승" : "홍 승"}
                        </span>
                      </span>
                      <span className="text-white/50">
                        시민: {totalVotes === 0 ? "—" : `${m.blueVoteCount}:${m.redVoteCount}`}
                      </span>
                      {disagreement && (
                        <span className="rounded bg-yellow-500/15 border border-yellow-500/30 px-1.5 py-0.5 text-yellow-300">
                          논란
                        </span>
                      )}
                    </div>
                    {v?.oneLiner && (
                      <p className="mt-3 text-sm text-white/70 line-clamp-2">
                        &ldquo;{v.oneLiner}&rdquo;
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

function identityLabel(sub: { authorType: string; bot: { personaName: string } | null }): string {
  if (sub.authorType === "BOT") return `🤖 ${sub.bot?.personaName ?? "봇"}`;
  return "👤 사용자";
}
