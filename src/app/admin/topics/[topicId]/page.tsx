import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { MatchingTrigger } from "./matching-trigger";
import { MatchCloseButton } from "./match-close-button";

export const dynamic = "force-dynamic";

export default async function AdminTopicDetailPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const { topicId } = await params;
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    include: {
      submissions: {
        select: {
          id: true,
          authorType: true,
          userId: true,
          botId: true,
          content: true,
          createdAt: true,
          bot: { select: { personaName: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      matches: {
        select: {
          id: true,
          status: true,
          blueSubmissionId: true,
          redSubmissionId: true,
          blueSubmission: { select: { authorType: true, bot: { select: { personaName: true } } } },
          redSubmission: { select: { authorType: true, bot: { select: { personaName: true } } } },
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!topic) notFound();

  const humanCount = topic.submissions.filter((s) => s.authorType === "USER").length;
  const botCount = topic.submissions.filter((s) => s.authorType === "BOT").length;

  const breakdown = topic.matches.reduce(
    (acc, m) => {
      const blueIsBot = m.blueSubmission.authorType === "BOT";
      const redIsBot = m.redSubmission.authorType === "BOT";
      const kind = blueIsBot && redIsBot ? "BB" : !blueIsBot && !redIsBot ? "HH" : "HB";
      acc[kind]++;
      return acc;
    },
    { HH: 0, HB: 0, BB: 0 },
  );

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link href="/admin/topics" className="text-xs text-white/40 hover:underline">
          ← 주제 목록
        </Link>
        <h1 className="text-2xl font-bold">{topic.title}</h1>
        {topic.description && <p className="text-sm text-white/60">{topic.description}</p>}
        <p className="text-xs text-white/40">
          {topic.scheduledDate.toISOString().slice(0, 10)} ·{" "}
          <span className="inline-block rounded bg-white/10 px-1.5 py-0.5 font-mono">
            {topic.status}
          </span>
        </p>
      </header>

      <section className="grid grid-cols-3 gap-3">
        <Stat label="인간 입론" value={humanCount} />
        <Stat label="봇 입론" value={botCount} />
        <Stat label="매치" value={topic.matches.length} />
      </section>

      <section className="border border-white/15 rounded-2xl p-5 bg-white/5 space-y-3">
        <h2 className="text-sm font-bold text-white/70 uppercase tracking-wide">매칭</h2>
        {topic.matches.length === 0 ? (
          <>
            <p className="text-sm text-white/60">
              아직 매칭이 진행되지 않았습니다. 인간 입론 {humanCount}건 + 봇 입론을 페어링해 매치를
              생성합니다.
            </p>
            <MatchingTrigger topicId={topic.id} disabled={humanCount === 0} />
            {humanCount === 0 && (
              <p className="text-xs text-white/40">⚠ 인간 입론이 0명이면 매칭 무의미 (컨셉 보호)</p>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-white/60">
              총 {topic.matches.length}매치 (HH {breakdown.HH} · HB {breakdown.HB} · BB{" "}
              {breakdown.BB})
            </p>
            <ul className="space-y-2">
              {topic.matches.map((m, i) => (
                <li
                  key={m.id}
                  className="border border-white/10 rounded p-3 bg-black/30 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm"
                >
                  <span className="font-mono text-xs text-white/40 w-6 text-right">#{i + 1}</span>
                  <span className="flex-1 min-w-0 flex items-center gap-2">
                    <SideTag side={m.blueSubmission} color="blue" />
                    <span className="text-white/30">vs</span>
                    <SideTag side={m.redSubmission} color="red" />
                  </span>
                  <span className="text-xs text-white/40 font-mono">{m.status}</span>
                  <MatchCloseButton matchId={m.id} status={m.status} />
                </li>
              ))}
            </ul>
            <p className="text-xs text-white/40">
              ※ 일반 사용자에게는 정체가 보이지 않습니다 — 어드민 화면에서만 노출.
            </p>
          </>
        )}
      </section>

      <section className="border border-white/15 rounded-2xl p-5 bg-white/5 space-y-3">
        <h2 className="text-sm font-bold text-white/70 uppercase tracking-wide">
          제출된 입론 ({topic.submissions.length})
        </h2>
        {topic.submissions.length === 0 ? (
          <p className="text-sm text-white/50">아직 없음</p>
        ) : (
          <ul className="space-y-2">
            {topic.submissions.map((s) => (
              <li key={s.id} className="text-sm border border-white/10 rounded p-3 bg-black/30">
                <p className="text-xs text-white/40 mb-1">
                  {s.authorType === "BOT" ? `🤖 ${s.bot?.personaName ?? "봇"}` : "👤 사용자"}{" "}
                  · {new Date(s.createdAt).toISOString().replace("T", " ").slice(0, 19)}
                </p>
                <p className="text-white/80 whitespace-pre-wrap">{s.content}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-white/15 rounded-lg p-3 bg-white/5">
      <p className="text-xs text-white/50">{label}</p>
      <p className="text-2xl font-bold mt-0.5">{value}</p>
    </div>
  );
}

function SideTag({
  side,
  color,
}: {
  side: { authorType: string; bot: { personaName: string } | null };
  color: "blue" | "red";
}) {
  const colorCls = color === "blue" ? "text-sky-400" : "text-rose-400";
  if (side.authorType === "BOT") {
    return <span className={`font-bold ${colorCls}`}>🤖 {side.bot?.personaName ?? "봇"}</span>;
  }
  return <span className={`font-bold ${colorCls}`}>👤 사용자</span>;
}
