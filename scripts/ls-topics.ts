// 임시 진단 스크립트: 최근 토픽 상태 한눈에.
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {}
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  const topics = await prisma.topic.findMany({
    orderBy: { scheduledDate: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      status: true,
      scheduledDate: true,
      _count: { select: { matches: true, submissions: true } },
    },
  });
  console.log(`총 ${topics.length}건`);
  console.log("─".repeat(110));
  for (const t of topics) {
    const dt = t.scheduledDate.toISOString().slice(0, 16);
    console.log(
      `${dt}  ${t.status.padEnd(10)}  sub=${String(t._count.submissions).padStart(2)}  match=${String(t._count.matches).padStart(2)}  ${t.title}`,
    );
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
