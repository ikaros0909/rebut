import { z } from "zod";

// 닉네임: 2~16자, 한글/영문/숫자/언더바
export const nicknameSchema = z
  .string()
  .min(2, "닉네임은 2자 이상이어야 합니다.")
  .max(16, "닉네임은 16자 이하여야 합니다.")
  .regex(/^[가-힣A-Za-z0-9_]+$/, "한글/영문/숫자/언더바만 사용할 수 있습니다.");

export const passwordSchema = z
  .string()
  .min(8, "비밀번호는 8자 이상이어야 합니다.")
  .max(72, "비밀번호는 72자 이하여야 합니다."); // bcrypt 한계

export const signUpSchema = z.object({
  email: z.email("올바른 이메일 형식이 아닙니다."),
  nickname: nicknameSchema,
  password: passwordSchema,
});

export const signInSchema = z.object({
  email: z.email("올바른 이메일 형식이 아닙니다."),
  password: z.string().min(1, "비밀번호를 입력하세요."),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
