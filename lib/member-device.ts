import "server-only";
import { createHash, randomBytes } from "node:crypto";

// 멤버를 알아볼 기기 표시값(쿠키) — S5에서 만들고 S6에서 읽는다.
// 쿠키에는 무작위 값을 두고, DB에는 되돌릴 수 없게 바꾼 값(SHA-256)만 저장한다.

export const MEMBER_DEVICE_COOKIE = "member_device";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function newDeviceToken() {
  return randomBytes(32).toString("base64url");
}

export function hashDeviceToken(deviceToken: string) {
  return createHash("sha256").update(deviceToken).digest("hex");
}

// 쿠키는 그 모임의 출석 링크 주소(/c/[링크값])에서만 쓰여서, 다른 모임 링크로는 보내지지 않는다.
export function deviceCookieOptions(checkToken: string, maxAge = ONE_YEAR_SECONDS) {
  return {
    path: `/c/${checkToken}`,
    maxAge,
    httpOnly: true, // 화면의 코드(자바스크립트)에서는 읽을 수 없게
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
}
