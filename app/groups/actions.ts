"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

export type CreateGroupState =
  | { status: "idle" }
  | { status: "created"; name: string }
  | { status: "error"; message: string; name: string; completionMin: string };

const MAX_NAME_LENGTH = 50;
const MAX_COMPLETION_MIN = 100;

// 정기 모임을 만든다. 완주 기준(N회 이상)은 비워 두면 완주 판정이 없는 모임이다(D3).
// DB 함수(create_group)가 링크값을 만들고, 만든 사람을 운영자로 등록한다.
export async function createGroup(
  _prev: CreateGroupState,
  formData: FormData,
): Promise<CreateGroupState> {
  const name = String(formData.get("name") ?? "").trim();
  const completionMin = String(formData.get("completionMin") ?? "").trim();
  const fail = (message: string): CreateGroupState => ({
    status: "error",
    message,
    name,
    completionMin,
  });

  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  const user = await getCurrentUser();
  if (!user) return fail("다시 로그인해 주세요.");

  if (name.length === 0) return fail("모임 이름을 넣어 주세요.");
  if (name.length > MAX_NAME_LENGTH) {
    return fail(`모임 이름은 ${MAX_NAME_LENGTH}자까지 넣을 수 있어요.`);
  }

  // 완주 기준: 비어 있으면 없음, 있으면 1~100 사이의 정수
  let completionMinValue: number | null = null;
  if (completionMin !== "") {
    const n = Number(completionMin);
    if (!Number.isInteger(n) || n < 1 || n > MAX_COMPLETION_MIN) {
      return fail(`완주 기준은 1~${MAX_COMPLETION_MIN} 사이의 숫자로 넣거나 비워 두세요.`);
    }
    completionMinValue = n;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_group", {
    p_name: name,
    p_completion_min: completionMinValue,
  });

  if (error) return fail("모임을 만들지 못했어요. 잠시 뒤에 다시 시도해 주세요.");

  // 목록에 새 모임이 바로 보이도록 지금 화면을 새로 그린다.
  refresh();
  return { status: "created", name };
}
