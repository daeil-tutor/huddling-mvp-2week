"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type CheckInState =
  | { status: "idle" }
  | { status: "checked" }
  | { status: "duplicate_name"; name: string }
  | { status: "invalid_name"; name: string }
  | { status: "closed" }
  | { status: "invalid_link" }
  | { status: "error"; name: string };

// 이 멤버를 알아볼 기기 표시값을 담는 쿠키 이름.
// 쿠키는 그 모임의 출석 링크 주소(/c/[링크값])에서만 쓰여서, 다른 모임 링크로는 보내지지 않는다.
const MEMBER_DEVICE_COOKIE = "member_device";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;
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
  const deviceToken = randomBytes(32).toString("base64url");
  const deviceTokenHash = createHash("sha256").update(deviceToken).digest("hex");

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
      cookieStore.set(MEMBER_DEVICE_COOKIE, deviceToken, {
        path: `/c/${token}`,
        maxAge: ONE_YEAR_SECONDS,
        httpOnly: true, // 화면의 코드(자바스크립트)에서는 읽을 수 없게
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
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
