import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { CreateTopicForm } from "./create-form";

export const dynamic = "force-dynamic";

export default async function AdminTopicsPage() {
  const topics = await prisma.topic.findMany({
    orderBy: { scheduledDate: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      description: true,
      scheduledDate: true,
      status: true,
      createdAt: true,
    },
  });

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">주제 관리</h1>
        <p className="text-sm text-white/60">
          매일 밤 8시 메인 매치의 주제를 등록합니다. 정치·종교·시사·미성년 연애 카테고리는 컨셉상 금지.
        </p>
      </header>

      <CreateTopicForm />

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-white/70 uppercase tracking-wide">최근 주제 ({topics.length})</h2>
        {topics.length === 0 ? (
          <p className="text-sm text-white/50">아직 등록된 주제가 없습니다.</p>
        ) : (
          <ul className="space-y-2">
            {topics.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/admin/topics/${t.id}`}
                  className="border border-white/15 rounded-lg p-4 bg-white/5 flex items-start gap-4 hover:bg-white/10 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-bold truncate">{t.title}</p>
                    {t.description && (
                      <p className="text-sm text-white/60 mt-1 line-clamp-2">{t.description}</p>
                    )}
                  </div>
                  <div className="text-right text-xs text-white/50 shrink-0">
                    <p>{t.scheduledDate.toISOString().slice(0, 10)}</p>
                    <p className="mt-1 inline-block rounded bg-white/10 px-1.5 py-0.5 font-mono">
                      {t.status}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
