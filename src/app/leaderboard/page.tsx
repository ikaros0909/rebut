import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const MIN_FIGHTER_GAMES = 1;
const MIN_JUDGE_VOTES = 3;
const TOP_N = 20;

export default async function LeaderboardPage() {
  // 파이터 랭킹 — 승률 우선 (최소 출전 가드)
  const fighters = await prisma.user.findMany({
    where: {
      OR: [
        { wins: { gt: 0 } },
        { losses: { gt: 0 } },
      ],
    },
    select: {
      id: true,
      nickname: true,
      wins: true,
      losses: true,
    },
  });
  const fighterRanking = fighters
    .filter((f) => f.wins + f.losses >= MIN_FIGHTER_GAMES)
    .map((f) => ({
      ...f,
      total: f.wins + f.losses,
      winrate: (f.wins / (f.wins + f.losses)) * 100,
    }))
    .sort((a, b) => {
      // 1순위: 승률, 2순위: 승수
      if (b.winrate !== a.winrate) return b.winrate - a.winrate;
      return b.wins - a.wins;
    })
    .slice(0, TOP_N);

  // 심판 랭킹 — judgeCorrect/judgeTotal 정확도 (최소 N표 이상)
  const judges = await prisma.user.findMany({
    where: { judgeTotal: { gte: MIN_JUDGE_VOTES } },
    select: {
      id: true,
      nickname: true,
      judgeCorrect: true,
      judgeTotal: true,
    },
  });
  const judgeRanking = judges
    .map((u) => ({
      ...u,
      accuracy: (u.judgeCorrect / u.judgeTotal) * 100,
    }))
    .sort((a, b) => {
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return b.judgeTotal - a.judgeTotal;
    })
    .slice(0, TOP_N);

  return (
    <main className="flex-1 px-6 py-10">
      <div className="max-w-3xl mx-auto space-y-10">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-white/40">RANKINGS</p>
          <h1 className="text-3xl font-black">랭킹</h1>
          <p className="text-sm text-white/60">
            두 가지 정체성: 링에서 싸우는 파이터 / 정체를 알아맞히는 심판.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-base font-bold">🥊 파이터 TOP {Math.min(fighterRanking.length, TOP_N)}</h2>
          {fighterRanking.length === 0 ? (
            <p className="text-sm text-white/50">아직 종료된 매치가 없습니다.</p>
          ) : (
            <ol className="space-y-1.5">
              {fighterRanking.map((f, i) => (
                <RankRow
                  key={f.id}
                  rank={i + 1}
                  nickname={f.nickname}
                  primary={`${Math.round(f.winrate)}%`}
                  secondary={`${f.wins}승 ${f.losses}패 · 총 ${f.total}`}
                />
              ))}
            </ol>
          )}
          <p className="text-xs text-white/40">기준: 승률 ↓ → 승수 ↓ (최소 {MIN_FIGHTER_GAMES}매치)</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-bold">🎭 심판 TOP {Math.min(judgeRanking.length, TOP_N)}</h2>
          {judgeRanking.length === 0 ? (
            <p className="text-sm text-white/50">
              아직 {MIN_JUDGE_VOTES}표 이상의 정체 추측을 한 사용자가 없습니다.
            </p>
          ) : (
            <ol className="space-y-1.5">
              {judgeRanking.map((j, i) => (
                <RankRow
                  key={j.id}
                  rank={i + 1}
                  nickname={j.nickname}
                  primary={`${Math.round(j.accuracy)}%`}
                  secondary={`${j.judgeCorrect}/${j.judgeTotal}`}
                />
              ))}
            </ol>
          )}
          <p className="text-xs text-white/40">
            기준: 정체 식별 정확도 ↓ → 추측 수 ↓ (최소 {MIN_JUDGE_VOTES}표)
          </p>
        </section>
      </div>
    </main>
  );
}

function RankRow({
  rank,
  nickname,
  primary,
  secondary,
}: {
  rank: number;
  nickname: string;
  primary: string;
  secondary: string;
}) {
  const isPodium = rank <= 3;
  const podiumColor =
    rank === 1 ? "text-yellow-400" : rank === 2 ? "text-slate-300" : rank === 3 ? "text-amber-600" : "text-white/40";

  return (
    <li>
      <Link
        href={`/u/${encodeURIComponent(nickname)}`}
        className="flex items-center gap-3 border border-white/10 rounded-lg px-3 py-2 bg-white/5 hover:bg-white/10 transition-colors"
      >
        <span className={`font-mono text-sm w-7 text-right ${podiumColor} ${isPodium ? "font-bold" : ""}`}>
          {rank}
        </span>
        <span className="flex-1 truncate text-sm font-medium">{nickname}</span>
        <span className="font-bold text-base">{primary}</span>
        <span className="text-xs text-white/40 w-24 text-right">{secondary}</span>
      </Link>
    </li>
  );
}
