"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

export type CreateSessionState =
  | { status: "idle" }
  | { status: "created"; at: string }
  | { status: "error"; message: string; date: string; time: string };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{2}:\d{2}$/;

// 회차를 만든다. 날짜와 시작 시각은 한국 시간으로 받는다.
// 어느 기수의 몇 회차인지는 DB 함수(create_session)가 정한다.
export async function createSession(
  _prev: CreateSessionState,
  formData: FormData,
): Promise<CreateSessionState> {
  const groupId = String(formData.get("groupId") ?? "");
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const fail = (message: string): CreateSessionState => ({
    status: "error",
    message,
    date,
    time,
  });

  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  // (그 모임의 운영자인지는 DB 함수가 확인한다.)
  const user = await getCurrentUser();
  if (!user) return fail("다시 로그인해 주세요.");

  if (!DATE_PATTERN.test(date) || !TIME_PATTERN.test(time)) {
    return fail("날짜와 시작 시각을 넣어 주세요.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_session", {
    p_group_id: groupId,
    p_date: date,
    p_time: time,
  });

  if (error) {
    return fail(
      error.code === "42501"
        ? "이 모임의 운영자만 회차를 만들 수 있어요."
        : "회차를 만들지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
    );
  }

  // 목록에 새 회차가 바로 보이도록 지금 화면을 새로 그린다.
  refresh();
  return { status: "created", at: `${date} ${time}` };
}
