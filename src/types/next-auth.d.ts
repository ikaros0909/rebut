// Auth.js v5 세션/토큰 타입 확장
// 이 파일은 컴파일 결과물이 없는 ambient declaration

import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      nickname: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    nickname?: string;
  }
}
