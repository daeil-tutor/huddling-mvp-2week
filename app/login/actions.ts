"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type LoginState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 이메일로 로그인 링크를 보낸다.
export async function sendLoginLink(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "이메일 형식이 맞지 않아요.", email };
  }

  // 메일 링크가 돌아올 주소: 지금 접속한 사이트 주소 + /auth/callback
  const origin = (await headers()).get("origin") ?? "http://localhost:3000";

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });

  if (error) {
    const tooMany = error.status === 429;
    return {
      status: "error",
      message: tooMany
        ? "메일을 너무 자주 보냈어요. 잠시 뒤에 다시 시도해 주세요."
        : "메일을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      email,
    };
  }

  return { status: "sent", email };
}

// 로그아웃하고 로그인 화면으로 보낸다.
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
