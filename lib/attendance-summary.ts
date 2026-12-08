// 출석 현황 계산 (S8). 결과는 저장하지 않고, 열 때마다 지금 기록으로 다시 계산한다(D10).

export const SESSIONS_PER_COHORT = 4; // 기수 = 회차 4개 (D3)
export const COMPLETION_MIN_ATTENDANCE = 3; // 3회 이상 출석하면 완주 (D3)

export type AttendanceRecord = {
  memberId: string;
  memberName: string;
  numberInCohort: number; // 기수 안에서 몇 회차 (1~4)
};

export type MemberRow = {
  memberId: string;
  memberName: string;
  attended: boolean[]; // 1~4회차 출석 여부 (index 0 = 1회차)
  count: number;
  completed: boolean;
};

export type AttendanceSummary = {
  rows: MemberRow[];
  attendedMembers: number; // 이 기수에 한 번이라도 출석한 사람 = 완주율의 분모 (D9)
  completedMembers: number;
  completionRate: number | null; // 0~100, 반올림. 출석한 사람이 없으면 null
};

export function summarizeAttendance(
  records: AttendanceRecord[],
): AttendanceSummary {
  const byMember = new Map<string, MemberRow>();

  for (const record of records) {
    let row = byMember.get(record.memberId);
    if (!row) {
      row = {
        memberId: record.memberId,
        memberName: record.memberName,
        attended: Array(SESSIONS_PER_COHORT).fill(false),
        count: 0,
        completed: false,
      };
      byMember.set(record.memberId, row);
    }
    const index = record.numberInCohort - 1;
    if (index >= 0 && index < SESSIONS_PER_COHORT && !row.attended[index]) {
      row.attended[index] = true;
      row.count += 1;
    }
  }

  const rows = [...byMember.values()].map((row) => ({
    ...row,
    completed: row.count >= COMPLETION_MIN_ATTENDANCE,
  }));

  // 출석 횟수가 많은 순, 같으면 이름순
  rows.sort(
    (a, b) => b.count - a.count || a.memberName.localeCompare(b.memberName, "ko"),
  );

  const attendedMembers = rows.length;
  const completedMembers = rows.filter((row) => row.completed).length;

  return {
    rows,
    attendedMembers,
    completedMembers,
    completionRate:
      attendedMembers === 0
        ? null
        : Math.round((completedMembers / attendedMembers) * 100),
  };
}
