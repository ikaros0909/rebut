import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { signInSchema } from "@/lib/validations/auth";

// Auth.js v5 (NextAuth v5 beta)
// - Credentials Provider 사용 → 세션 전략은 "jwt" 필수
// - PrismaAdapter 는 OAuth 추가 시 도입 (V2)
// - 컨셉상 모든 사용자가 닉네임으로 식별되며, 실명 노출 없음

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: {
    signIn: "/sign-in",
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = signInSchema.safeParse(raw);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
        });
        if (!user) return null;

        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.nickname,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // 로그인 직후 user 가 채워짐 → 토큰에 id/nickname 박아둠
      if (user) {
        token.id = user.id as string;
        token.nickname = user.name as string;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.id && session.user) {
        session.user.id = token.id as string;
        session.user.nickname = (token.nickname as string) ?? session.user.name ?? "";
      }
      return session;
    },
  },
});
