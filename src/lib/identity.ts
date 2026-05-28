/**
 * 매치의 한 측(blue/red) 의 정체 라벨.
 * - 매치 종료 후 (정체 공개됨) 에만 사용 — 진행 중 매치에서는 노출 금지 (컨셉 §4.①).
 */
export interface IdentitySide {
  authorType: string;
  bot: { personaName: string } | null;
  user: { nickname: string } | null;
}

/** "🤖 검사봇" / "👤 키보드한사발" */
export function identityLabel(sub: IdentitySide): string {
  if (sub.authorType === "BOT") return `🤖 ${sub.bot?.personaName ?? "봇"}`;
  return `👤 ${sub.user?.nickname ?? "사용자"}`;
}

/** Prisma include 헬퍼 — 닉네임·페르소나 둘 다 가져옴 */
export const SIDE_INCLUDE = {
  bot: { select: { personaName: true } },
  user: { select: { nickname: true } },
} as const;
