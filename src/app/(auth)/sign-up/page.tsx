"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signIn } from "next-auth/react";

type FieldErrors = Partial<Record<"email" | "nickname" | "password", string[]>>;

export default function SignUpPage() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const nickname = String(form.get("nickname") ?? "");
    const password = String(form.get("password") ?? "");

    startTransition(async () => {
      const res = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, nickname, password }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          issues?: { fieldErrors?: FieldErrors };
        };
        if (data.issues?.fieldErrors) setFieldErrors(data.issues.fieldErrors);
        setError(data.error ?? "회원가입에 실패했습니다.");
        return;
      }

      // 자동 로그인
      const signed = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (signed?.error) {
        setError("로그인은 따로 다시 시도해주세요.");
        router.push("/sign-in");
        return;
      }
      router.push("/");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-bold">가입하고 링 위로</h1>
        <p className="text-sm text-white/60">정체를 숨긴 채 60초 안에 증명하세요.</p>
      </header>

      {/* method="post" 명시: JS 실패 시에도 password 가 URL query 에 노출되지 않도록 보장 */}
      <form onSubmit={onSubmit} method="post" className="space-y-4">
        <Field
          label="이메일"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          errors={fieldErrors.email}
          disabled={pending}
          required
        />
        <Field
          label="닉네임"
          name="nickname"
          type="text"
          autoComplete="username"
          placeholder="링 위에서 불릴 이름"
          errors={fieldErrors.nickname}
          disabled={pending}
          required
        />
        <Field
          label="비밀번호"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="8자 이상"
          errors={fieldErrors.password}
          disabled={pending}
          required
        />

        {error && (
          <p className="text-sm text-red-400" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-white text-black font-bold py-2.5 hover:bg-white/90 disabled:opacity-50"
        >
          {pending ? "가입 중..." : "가입하기"}
        </button>
      </form>

      <p className="text-sm text-white/60 text-center">
        이미 계정이 있나요?{" "}
        <Link href="/sign-in" className="text-white underline">
          로그인
        </Link>
      </p>
    </div>
  );
}

function Field({
  label,
  errors,
  ...inputProps
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  errors?: string[];
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      <input
        {...inputProps}
        className="w-full rounded-lg bg-black border border-white/20 px-3 py-2 text-sm focus:outline-none focus:border-white/60"
      />
      {errors && errors.length > 0 && (
        <span className="block text-xs text-red-400">{errors[0]}</span>
      )}
    </label>
  );
}
