import { z } from "zod";

export const createTopicSchema = z.object({
  title: z
    .string()
    .min(5, "주제는 5자 이상이어야 합니다.")
    .max(80, "주제는 80자 이하여야 합니다."),
  description: z.string().max(500, "설명은 500자 이하여야 합니다.").optional(),
  scheduledDate: z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)), "올바른 날짜가 아닙니다."),
});

export type CreateTopicInput = z.infer<typeof createTopicSchema>;
