import { z } from "zod";

/**
 * 시민 평가 입력.
 * - choice: 청/홍 선택
 * - watchTimeMs: 매치 페이지에서 본문(입론+반박)을 본 누적 시간. 어뷰징 가드.
 * - guessedBlueIsAi / guessedRedIsAi: 정체 추측 (튜링 직감 시스템). 선택사항.
 * - comment: 짧은 한 마디. 선택사항.
 */
export const voteSchema = z.object({
  choice: z.enum(["BLUE", "RED"]),
  watchTimeMs: z.number().int().min(0).max(10 * 60 * 1000), // 최대 10분
  guessedBlueIsAi: z.boolean().nullable().optional(),
  guessedRedIsAi: z.boolean().nullable().optional(),
  comment: z.string().max(200, "한 마디는 200자 이하").optional(),
});

export type VoteInput = z.infer<typeof voteSchema>;

/** 시청 시간 최소 임계값 (ms). 50초. 컨셉 §4.⑤ 정책. */
export const MIN_WATCH_MS = 50_000;
