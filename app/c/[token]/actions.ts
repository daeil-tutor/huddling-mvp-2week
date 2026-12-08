"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  MEMBER_DEVICE_COOKIE,
  deviceCookieOptions,
  hashDeviceToken,
  newDeviceToken,
} from "@/lib/member-device";

export type CheckInState =
  | { status: "idle" }
  | { status: "checked" }
  | { status: "duplicate_name"; name: string }
  | { status: "invalid_name"; name: string }
  | { status: "closed" }
  | { status: "invalid_link" }
  | { status: "error"; name: string };

const MAX_NAME_LENGTH = 20;

// 멤버가 처음으로 이름을 남기고 출석을 체크한다. (로그인 없음, D1)
export async function checkInNewMember(
  _prev: CheckInState,
  formData: FormData,
): Promise<CheckInState> {
  const token = String(formData.get("token") ?? "");
  const name = String(formData.get("name") ?? "").trim();

  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    return { status: "invalid_name", name };
  }

  // 브라우저에 줄 무작위 값과, DB에 남길 되돌릴 수 없게 바꾼 값(SHA-256)
  const deviceToken = newDeviceToken();
  const deviceTokenHash = hashDeviceToken(deviceToken);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_new_member", {
    p_token: token,
    p_name: name,
    p_token_hash: deviceTokenHash,
  });

  if (error) return { status: "error", name };

  switch (data as string) {
    case "checked": {
      const cookieStore = await cookies();
      cookieStore.set(MEMBER_DEVICE_COOKIE, deviceToken, deviceCookieOptions(token));
      return { status: "checked" };
    }
    case "duplicate_name":
      return { status: "duplicate_name", name };
    case "invalid_name":
      return { status: "invalid_name", name };
    case "closed":
      return { status: "closed" };
    case "invalid_link":
      return { status: "invalid_link" };
    default:
      return { status: "error", name };
  }
}
