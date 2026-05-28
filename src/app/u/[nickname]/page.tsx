import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import type { AiVerdict } from "@/lib/ai/judge";

export const dynamic = "force-dynamic";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ nickname: string }>;
}) {
  const { nickname: rawNickname } = await params;
  const nickname = decodeURIComponent(rawNickname);

  const user = await prisma.user.findUnique({
    where: { nickname },
    select: {
      id: true,
      nickname: true,
      createdAt: true,
      wins: true,
      losses: true,
      judgeCorrect: true,
      judgeTotal: true,
    },
  });
  if (!user) notFound();

  const session = await auth();
  const isMe = session?.user?.id === user.id;

  const matches = await prisma.match.findMany({
    where: {
      status: "CLOSED",
      OR: [
        { blueSubmission: { userId: user.id } },
        { redSubmission: { userId: user.id } },
      ],
    },
    orderBy: { revealedAt: "desc" },
    take: 20,
    include: {
      topic: { select: { title: true } },
      blueSubmission: {
        select: {
          userId: true,
          authorType: true,
          bot: { select: { personaName: true } },
        },
      },
      redSubmission: {
        select: {
          userId: true,
          authorType: true,
          bot: { select: { personaName: true } },
        },
      },
    },
  });

  const totalGames = user.wins + user.losses;
  const winrate = totalGames > 0 ? Math.round((user.wins / totalGames) * 100) : 0;
  const judgeAcc = user.judgeTotal > 0 ? Math.round((user.judgeCorrect / user.judgeTotal) * 100) : null;

  return (
    <main className="flex-1 px-6 py-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-white/40">
            {isMe ? "내 프로필" : "프로필"}
          </p>
          <h1 className="text-3xl font-black">{user.nickname}</h1>
          <p className="text-xs text-white/40">
            가입일 {user.createdAt.toISOString().slice(0, 10)}
          </p>
        </header>

        <section className="grid grid-cols-3 gap-3">
          <StatCard label="전적" value={`${user.wins}승 ${user.losses}패`} sub={`승률 ${winrate}%`} />
          <StatCard
            label="튜링 직감"
            value={judgeAcc === null ? "—" : `${judgeAcc}%`}
            sub={user.judgeTotal === 0 ? "심판 경험 없음" : `${user.judgeCorrect}/${user.judgeTotal}`}
          />
          <StatCard
            label="총 매치"
            value={`${totalGames}`}
            sub={`최근 ${matches.length}개 표시`}
          />
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-white/70">
            최근 출전 ({matches.length})
          </h2>
          {matches.length === 0 ? (
            <p className="text-sm text-white/50">아직 종료된 매치가 없습니다.</p>
          ) : (
            <ul className="space-y-2">
              {matches.map((m) => {
                const v = m.aiVerdict as unknown as AiVerdict | null;
                const isBlue = m.blueSubmission.userId === user.id;
                const opponentSub = isBlue ? m.redSubmission : m.blueSubmission;
                const opponentLabel =
                  opponentSub.authorType === "BOT"
                    ? `🤖 ${opponentSub.bot?.personaName ?? "봇"}`
                    : "👤 사용자";
                const mySide = isBlue ? "BLUE" : "RED";
                const result =
                  v?.winner === mySide
                    ? "승"
                    : v?.winner === "DRAW"
                      ? "무"
                      : "패";
                const resultColor =
                  result === "승"
                    ? "text-emerald-400"
                    : result === "패"
                      ? "text-rose-400"
                      : "text-white/50";

                return (
                  <li key={m.id}>
                    <Link
                      href={`/match/${m.id}`}
                      className="block border border-white/15 rounded-lg p-3 bg-white/5 hover:bg-white/10 transition-colors"
                    >
                      <div className="flex items-baseline gap-3">
                        <span className={`text-lg font-black ${resultColor}`}>{result}</span>
                        <span className="flex-1 truncate text-sm text-white/80">{m.topic.title}</span>
                        <span className="text-xs text-white/40">vs {opponentLabel}</span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="border border-white/15 rounded-lg p-4 bg-white/5">
      <p className="text-xs text-white/50">{label}</p>
      <p className="text-2xl font-black mt-1">{value}</p>
      {sub && <p className="text-xs text-white/40 mt-1">{sub}</p>}
    </div>
  );
}
