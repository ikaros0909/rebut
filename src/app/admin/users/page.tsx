import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { isAdminEmail } from "@/lib/authz";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;
const SEED_DOMAIN = "@rebut.seed";

type Filter = "real" | "seed" | "admin" | "all";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; filter?: Filter }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const filter: Filter = (sp.filter as Filter) ?? "real";
  const skip = (page - 1) * PAGE_SIZE;

  // 어드민 이메일 목록 (filter=admin 시)
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  // filter → where 조건
  const filterWhere = (() => {
    if (filter === "real") return { NOT: { email: { endsWith: SEED_DOMAIN } } };
    if (filter === "seed") return { email: { endsWith: SEED_DOMAIN } };
    if (filter === "admin") return { email: { in: adminEmails } };
    return {};
  })();

  // 검색 조건
  const searchWhere = q
    ? {
        OR: [
          { nickname: { contains: q, mode: "insensitive" as const } },
          { email: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {};

  const where = { AND: [filterWhere, searchWhere] };

  // 카운트 4종 (탭 표시용) + 본 페이지 데이터
  const [countAll, countReal, countSeed, countAdmin, total, users, subCounts, voteCounts] =
    await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { NOT: { email: { endsWith: SEED_DOMAIN } } } }),
      prisma.user.count({ where: { email: { endsWith: SEED_DOMAIN } } }),
      adminEmails.length > 0
        ? prisma.user.count({ where: { email: { in: adminEmails } } })
        : Promise.resolve(0),
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: PAGE_SIZE,
        select: {
          id: true,
          email: true,
          nickname: true,
          createdAt: true,
          wins: true,
          losses: true,
          judgeCorrect: true,
          judgeTotal: true,
        },
      }),
      prisma.submission.groupBy({
        by: ["userId"],
        where: { authorType: "USER" },
        _count: { _all: true },
      }),
      prisma.vote.groupBy({
        by: ["voterId"],
        _count: { _all: true },
      }),
    ]);

  const subsByUser = new Map(
    subCounts.filter((s) => s.userId).map((s) => [s.userId as string, s._count._all]),
  );
  const votesByUser = new Map(voteCounts.map((v) => [v.voterId, v._count._all]));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function tabHref(f: Filter): string {
    const params = new URLSearchParams({ filter: f });
    if (q) params.set("q", q);
    return `/admin/users?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">회원관리</h1>
        <p className="text-sm text-white/60">
          AI 봇은{" "}
          <Link href="/admin/bots" className="underline hover:text-white">
            /admin/bots
          </Link>{" "}
          에서 별도 관리.
        </p>
      </header>

      {/* 필터 탭 */}
      <div className="flex flex-wrap gap-2 text-sm border-b border-white/10">
        <Tab href={tabHref("real")} active={filter === "real"} label="실 사용자" count={countReal} />
        <Tab href={tabHref("seed")} active={filter === "seed"} label="시드 (데모)" count={countSeed} />
        <Tab href={tabHref("admin")} active={filter === "admin"} label="어드민" count={countAdmin} />
        <Tab href={tabHref("all")} active={filter === "all"} label="전체" count={countAll} />
      </div>

      {/* 검색 */}
      <form className="flex gap-2" action="/admin/users" method="get">
        <input type="hidden" name="filter" value={filter} />
        <input
          name="q"
          defaultValue={q}
          placeholder="닉네임 또는 이메일로 검색"
          className="flex-1 rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60"
        />
        <button
          type="submit"
          className="rounded-lg bg-white text-black font-bold px-4 py-2 text-sm hover:bg-white/90"
        >
          검색
        </button>
        {q && (
          <Link
            href={tabHref(filter)}
            className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
          >
            초기화
          </Link>
        )}
      </form>

      {/* 회원 목록 */}
      {users.length === 0 ? (
        <p className="text-sm text-white/50 py-8 text-center">
          {q ? `"${q}" 검색 결과 없음` : "회원 없음"}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-xs text-white/40 uppercase tracking-wider border-b border-white/10">
                <th className="py-2 px-2">닉네임</th>
                <th className="py-2 px-2">이메일</th>
                <th className="py-2 px-2 text-right">가입일</th>
                <th className="py-2 px-2 text-right">입론</th>
                <th className="py-2 px-2 text-right">투표</th>
                <th className="py-2 px-2 text-right">전적</th>
                <th className="py-2 px-2 text-right">정체 식별</th>
                <th className="py-2 px-2">권한</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isAdmin = isAdminEmail(u.email);
                const isSeed = u.email.endsWith(SEED_DOMAIN);
                const subCount = subsByUser.get(u.id) ?? 0;
                const voteCount = votesByUser.get(u.id) ?? 0;
                const totalGames = u.wins + u.losses;
                const winRate =
                  totalGames > 0 ? Math.round((u.wins / totalGames) * 100) : null;
                const judgeAcc =
                  u.judgeTotal > 0
                    ? Math.round((u.judgeCorrect / u.judgeTotal) * 100)
                    : null;
                return (
                  <tr
                    key={u.id}
                    className="border-b border-white/5 hover:bg-white/[0.02]"
                  >
                    <td className="py-2 px-2">
                      <Link
                        href={`/u/${encodeURIComponent(u.nickname)}`}
                        className="font-medium text-white hover:underline"
                      >
                        {u.nickname}
                      </Link>
                    </td>
                    <td className="py-2 px-2 text-white/60 text-xs">{u.email}</td>
                    <td className="py-2 px-2 text-right text-xs text-white/50 tabular-nums">
                      {u.createdAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums">{subCount}</td>
                    <td className="py-2 px-2 text-right tabular-nums">{voteCount}</td>
                    <td className="py-2 px-2 text-right tabular-nums">
                      {totalGames === 0 ? (
                        <span className="text-white/30">—</span>
                      ) : (
                        <span>
                          {u.wins}/{u.losses}
                          <span className="text-white/40 text-xs ml-1">
                            ({winRate}%)
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums">
                      {judgeAcc === null ? (
                        <span className="text-white/30">—</span>
                      ) : (
                        <span>
                          {judgeAcc}%
                          <span className="text-white/40 text-xs ml-1">
                            ({u.judgeCorrect}/{u.judgeTotal})
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex gap-1 flex-wrap">
                        {isAdmin && (
                          <span className="rounded bg-amber-500/15 border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            ADMIN
                          </span>
                        )}
                        {isSeed && (
                          <span className="rounded bg-white/5 border border-white/15 px-1.5 py-0.5 text-[10px] text-white/50">
                            SEED
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 페이지네이션 */}
      {totalPages > 1 && (
        <nav className="flex items-center justify-between text-sm">
          <span className="text-white/50">
            {page} / {totalPages} 페이지
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`/admin/users?${new URLSearchParams({ filter, ...(q && { q }), page: String(page - 1) }).toString()}`}
                className="rounded border border-white/20 px-3 py-1 hover:bg-white/10"
              >
                ← 이전
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`/admin/users?${new URLSearchParams({ filter, ...(q && { q }), page: String(page + 1) }).toString()}`}
                className="rounded border border-white/20 px-3 py-1 hover:bg-white/10"
              >
                다음 →
              </Link>
            )}
          </div>
        </nav>
      )}

      <p className="text-xs text-white/40">
        ※ 어드민 권한은 환경변수 <code className="font-mono">ADMIN_EMAILS</code> 로 관리됩니다.
        시드 계정은 데모용 (도메인 <code className="font-mono">@rebut.seed</code>).
        계정 삭제·정지는 V1.1 이후.
      </p>
    </div>
  );
}

function Tab({
  href,
  active,
  label,
  count,
}: {
  href: string;
  active: boolean;
  label: string;
  count: number;
}) {
  const cls = active
    ? "border-white text-white font-bold"
    : "border-transparent text-white/50 hover:text-white/80";
  return (
    <Link
      href={href}
      className={`px-3 py-2 border-b-2 -mb-px transition-colors ${cls}`}
    >
      {label}{" "}
      <span className="text-xs text-white/40 tabular-nums">({count})</span>
    </Link>
  );
}
