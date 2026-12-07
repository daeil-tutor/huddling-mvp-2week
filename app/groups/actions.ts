"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

export type CreateGroupState =
  | { status: "idle" }
  | { status: "created"; name: string }
  | { status: "error"; message: string; name: string };

const MAX_NAME_LENGTH = 50;

// 정기 모임을 만든다.
// DB 함수(create_group)가 링크값을 만들고, 만든 사람을 운영자로 등록한다.
export async function createGroup(
  _prev: CreateGroupState,
  formData: FormData,
): Promise<CreateGroupState> {
  const name = String(formData.get("name") ?? "").trim();

  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "다시 로그인해 주세요.", name };
  }

  if (name.length === 0) {
    return { status: "error", message: "모임 이름을 넣어 주세요.", name };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return {
      status: "error",
      message: `모임 이름은 ${MAX_NAME_LENGTH}자까지 넣을 수 있어요.`,
      name,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_group", { p_name: name });

  if (error) {
    return {
      status: "error",
      message: "모임을 만들지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      name,
    };
  }

  // 목록에 새 모임이 바로 보이도록 지금 화면을 새로 그린다.
  refresh();
  return { status: "created", name };
}
