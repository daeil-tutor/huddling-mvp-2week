"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  MEMBER_DEVICE_COOKIE,
  deviceCookieOptions,
  hashDeviceToken,
} from "@/lib/member-device";

export type ReturningCheckState =
  | { status: "idle" }
  | { status: "checked" }
  | { status: "already_checked" }
  | { status: "closed" }
  | { status: "invalid_link" }
  | { status: "unknown_member" }
  | { status: "error" };

// 같은 브라우저로 다시 온 멤버가 이름 없이 체크한다. (S6)
// 쿠키에 연결된 그 멤버의 출석만 남는다. 어느 멤버인지는 쿠키로만 정하고, 화면에서 받지 않는다.
export async function checkInReturningMember(
  _prev: ReturningCheckState,
  formData: FormData,
): Promise<ReturningCheckState> {
  const token = String(formData.get("token") ?? "");
  const deviceToken = (await cookies()).get(MEMBER_DEVICE_COOKIE)?.value;
  if (!deviceToken) return { status: "unknown_member" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_returning_member", {
    p_token: token,
    p_token_hash: hashDeviceToken(deviceToken),
  });

  if (error) return { status: "error" };

  switch (data as string) {
    case "checked":
    case "already_checked":
    case "closed":
    case "invalid_link":
    case "unknown_member":
      return { status: data as Exclude<ReturningCheckState["status"], "idle" | "error"> };
    default:
      return { status: "error" };
  }
}

// "제가 아니에요": 이 브라우저의 기억(쿠키)을 지운다. 그러면 이름 입력 화면(S5)이 다시 나온다.
export async function forgetThisDevice(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const cookieStore = await cookies();
  // 만들 때와 같은 주소 범위(path)로 지워야 지워진다.
  cookieStore.set(MEMBER_DEVICE_COOKIE, "", deviceCookieOptions(token, 0));
}
