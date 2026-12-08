// 회차의 체크 시간 계산과 한국 시간 표시 (D6)
// 체크 시간은 저장하지 않고, 시작 시각으로 그때그때 계산한다.

export const CHECK_OPENS_BEFORE_MINUTES = 30; // 시작 30분 전부터
export const CHECK_CLOSES_AFTER_MINUTES = 180; // 시작 3시간 후까지

const MINUTE = 60 * 1000;
const TIME_ZONE = "Asia/Seoul";

export function getCheckWindow(startsAt: Date) {
  return {
    opensAt: new Date(startsAt.getTime() - CHECK_OPENS_BEFORE_MINUTES * MINUTE),
    closesAt: new Date(startsAt.getTime() + CHECK_CLOSES_AFTER_MINUTES * MINUTE),
  };
}

// 한국 시간 기준 날짜 칸 나누기
function seoulParts(date: Date) {
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
    month: get("month"),
    day: get("day"),
    time: `${get("hour")}:${get("minute")}`,
  };
}

// 예: "12월 9일 20:30"
export function formatSeoulDateTime(date: Date) {
  const p = seoulParts(date);
  return `${p.month}월 ${p.day}일 ${p.time}`;
}

// 예: "20:00~23:30", 자정을 넘으면 "21:30~다음 날 01:00"
export function formatCheckWindow(startsAt: Date) {
  const { opensAt, closesAt } = getCheckWindow(startsAt);
  const open = seoulParts(opensAt);
  const close = seoulParts(closesAt);
  const closeLabel =
    open.ymd === close.ymd ? close.time : `다음 날 ${close.time}`;
  return `${open.time}~${closeLabel}`;
}
