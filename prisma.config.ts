import { defineConfig } from "prisma/config";

// Prisma 7 의 @prisma/config 는 .env 자동 로드를 끈다 (dotenv: false).
// Node 20.6+ 의 built-in 으로 직접 로드.
if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {
    // .env 파일이 없어도 에러로 멈추지 않음 (CI 등 환경변수 직접 주입 케이스)
  }
}

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL 이 설정되지 않았습니다. .env.example 을 .env 로 복사하고 값을 채우세요.",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL,
  },
  migrations: {
    seed: "tsx prisma/seed.ts",
  },
});
