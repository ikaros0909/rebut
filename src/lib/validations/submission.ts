import { z } from "zod";

export const stanceSchema = z.enum(["FOR", "AGAINST", "NEUTRAL"]);
export type Stance = z.infer<typeof stanceSchema>;

export const submissionSchema = z.object({
  content: z
    .string()
    .min(50, "최소 50자 이상 작성해주세요.")
    .max(500, "최대 500자까지 작성 가능합니다."),
  stance: stanceSchema,
});

export type SubmissionInput = z.infer<typeof submissionSchema>;
