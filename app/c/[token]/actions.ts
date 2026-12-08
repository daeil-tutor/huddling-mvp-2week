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
  | { status: "duplicate_name"; name: string; cohort: string }
  | { status: "invalid_name"; name: string; cohort: string }
  | { status: "invalid_cohort"; name: string; cohort: string }
  | { status: "closed" }
  | { status: "invalid_link" }
  | { status: "error"; name: string; cohort: string };

const MAX_NAME_LENGTH = 20;
const MAX_COHORT = 5; // 고를 수 있는 기수: 1기~5기 (D12)

// 멤버가 처음으로 이름과 기수를 남기고 출석을 체크한다. (로그인 없음, D1)
// 기수는 사람마다 고유한 값이다(D12). 멤버가 자기 기수를 고른다.
export async function checkInNewMember(
  _prev: CheckInState,
  formData: FormData,
): Promise<CheckInState> {
  const token = String(formData.get("token") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const cohort = String(formData.get("cohort") ?? "");

  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    return { status: "invalid_name", name, cohort };
  }
  const cohortNumber = Number(cohort);
  if (!Number.isInteger(cohortNumber) || cohortNumber < 1 || cohortNumber > MAX_COHORT) {
    return { status: "invalid_cohort", name, cohort };
  }

  // 브라우저에 줄 무작위 값과, DB에 남길 되돌릴 수 없게 바꾼 값(SHA-256)
  const deviceToken = newDeviceToken();
  const deviceTokenHash = hashDeviceToken(deviceToken);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_new_member", {
    p_token: token,
    p_name: name,
    p_cohort_number: cohortNumber,
    p_token_hash: deviceTokenHash,
  });

  if (error) return { status: "error", name, cohort };

  switch (data as string) {
    case "checked": {
      const cookieStore = await cookies();
      cookieStore.set(MEMBER_DEVICE_COOKIE, deviceToken, deviceCookieOptions(token));
      return { status: "checked" };
    }
    case "duplicate_name":
      return { status: "duplicate_name", name, cohort };
    case "invalid_name":
      return { status: "invalid_name", name, cohort };
    case "invalid_cohort":
      return { status: "invalid_cohort", name, cohort };
    case "closed":
      return { status: "closed" };
    case "invalid_link":
      return { status: "invalid_link" };
    default:
      return { status: "error", name, cohort };
  }
}
