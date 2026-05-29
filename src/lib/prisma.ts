import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma 7: PrismaClient 는 driver adapter 가 필수.
// .env 의 DATABASE_URL 을 직접 사용.

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL 환경변수가 없습니다. .env 를 확인하세요.");
  }

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

  // 기본은 error + warn 만. 디버깅 시 PRISMA_DEBUG=true 로 query 로깅 활성.
  const log =
    process.env.PRISMA_DEBUG === "true"
      ? (["query", "error", "warn"] as const)
      : (["error", "warn"] as const);

  return new PrismaClient({
    adapter,
    log: [...log],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
