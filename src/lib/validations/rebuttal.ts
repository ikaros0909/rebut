import { z } from "zod";

export const rebuttalSchema = z.object({
  content: z
    .string()
    .min(50, "최소 50자 이상 작성해주세요.")
    .max(500, "최대 500자까지 작성 가능합니다."),
});

export type RebuttalInput = z.infer<typeof rebuttalSchema>;
