// 출석 현황 계산 (S8). 결과는 저장하지 않고, 열 때마다 지금 기록으로 다시 계산한다(D10).
// 모임에는 기수가 없다(D3). 완주 기준(N회 이상)은 모임마다 있거나 없다.

export type AttendanceRecord = {
  memberId: string;
  memberName: string;
  memberCohort: number | null; // 참가자의 기수 1~5, 없으면 null (D12)
  sessionNumber: number; // 모임 안에서 몇 회차
};

export type MemberRow = {
  memberId: string;
  memberName: string;
  memberCohort: number | null;
  attended: boolean[]; // sessionNumbers 순서대로 출석 여부
  count: number;
  completed: boolean; // 완주 기준이 없는 모임이면 늘 false
};

export type AttendanceSummary = {
  rows: MemberRow[];
  attendedMembers: number; // 이 모임에 한 번이라도 출석한 사람 = 완주율의 분모 (D9)
  completedMembers: number | null; // 완주 기준이 없으면 null
  completionRate: number | null; // 0~100, 반올림. 완주 기준이 없거나 출석한 사람이 없으면 null
};

export function summarizeAttendance(
  records: AttendanceRecord[],
  sessionNumbers: number[], // 표의 칸 순서 (예: [1, 2, 3, 4])
  completionMin: number | null,
): AttendanceSummary {
  const column = new Map(sessionNumbers.map((n, i) => [n, i]));
  const byMember = new Map<string, MemberRow>();

  for (const record of records) {
    let row = byMember.get(record.memberId);
    if (!row) {
      row = {
        memberId: record.memberId,
        memberName: record.memberName,
        memberCohort: record.memberCohort,
        attended: sessionNumbers.map(() => false),
        count: 0,
        completed: false,
      };
      byMember.set(record.memberId, row);
    }
    const index = column.get(record.sessionNumber);
    if (index !== undefined && !row.attended[index]) {
      row.attended[index] = true;
      row.count += 1;
    }
  }

  const rows = [...byMember.values()].map((row) => ({
    ...row,
    completed: completionMin !== null && row.count >= completionMin,
  }));

  // 출석 횟수가 많은 순, 같으면 이름순
  rows.sort(
    (a, b) => b.count - a.count || a.memberName.localeCompare(b.memberName, "ko"),
  );

  const attendedMembers = rows.length;
  const completedMembers =
    completionMin === null ? null : rows.filter((row) => row.completed).length;

  return {
    rows,
    attendedMembers,
    completedMembers,
    completionRate:
      completedMembers === null || attendedMembers === 0
        ? null
        : Math.round((completedMembers / attendedMembers) * 100),
  };
}
