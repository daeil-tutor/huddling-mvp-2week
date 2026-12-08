import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { formatSeoulDateTime } from "@/lib/check-window";
import {
  summarizeAttendance,
  type AttendanceRecord,
} from "@/lib/attendance-summary";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 운영자 전용 출석 현황 (S8). 로그인 안 한 사람은 proxy.ts가 /login으로 보낸다.
// 모임에는 기수가 없다(D3). 표는 그 모임의 모든 회차, 멤버 옆에는 참가자의 기수(D12).
export default function AttendancePage({
  params,
}: PageProps<"/groups/[groupId]/attendance">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <Suspense fallback={<p>불러오는 중…</p>}>
        {params.then(({ groupId }) => (
          <AttendanceContent groupId={groupId} />
        ))}
      </Suspense>
    </main>
  );
}

async function AttendanceContent({ groupId }: { groupId: string }) {
  // proxy.ts가 먼저 막지만, 화면에서도 한 번 더 확인한다.
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (!UUID_PATTERN.test(groupId)) return <NotAllowed />;

  // 아래 읽기는 모두 DB 권한(RLS)을 거친다. 그 모임의 운영자가 아니면 아무 줄도 오지 않는다.
  const supabase = await createClient();

  const { data: group } = await supabase
    .from("groups")
    .select("id, name, completion_min")
    .eq("id", groupId)
    .maybeSingle();
  if (!group) return <NotAllowed />;

  const completionMin: number | null = group.completion_min ?? null;

  const header = (
    <>
      <Link href={`/groups/${group.id}`} className="text-sm text-gray-600 underline">
        ← {group.name}
      </Link>
      <h1 className="text-xl font-bold">{group.name} 출석 현황</h1>
      <p className="text-sm text-gray-700">
        {completionMin ? `${completionMin}회 이상 출석하면 완주` : "완주 기준 없음"}
      </p>
    </>
  );

  const { data: sessions, error: sessionsError } = await supabase
    .from("sessions")
    .select("id, number, starts_at")
    .eq("group_id", group.id)
    .order("number", { ascending: true });
  if (sessionsError) return <>{header}<LoadError /></>;

  if (sessions.length === 0) {
    return (
      <>
        {header}
        <p className="text-gray-600">아직 회차가 없어요. 모임 화면에서 회차를 먼저 만들어 주세요.</p>
      </>
    );
  }

  const numberBySession = new Map(sessions.map((s) => [s.id, s.number]));

  const { data: attendances, error: attendancesError } = await supabase
    .from("attendances")
    .select("session_id, member_id, members(name, cohort_number)")
    .in("session_id", sessions.map((s) => s.id));
  if (attendancesError) return <>{header}<LoadError /></>;

  const records: AttendanceRecord[] = attendances.map((a) => {
    // 출석 한 줄에 멤버는 한 명이다. 타입 정보가 없어 목록 모양으로도 올 수 있어 둘 다 받는다.
    const member = Array.isArray(a.members) ? a.members[0] : a.members;
    return {
      memberId: a.member_id,
      memberName: String(member?.name ?? "(이름 없음)"),
      memberCohort: member?.cohort_number ?? null,
      sessionNumber: numberBySession.get(a.session_id) ?? 0,
    };
  });

  const summary = summarizeAttendance(
    records,
    sessions.map((s) => s.number),
    completionMin,
  );

  if (summary.attendedMembers === 0) {
    return (
      <>
        {header}
        <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
          이 모임에는 아직 출석이 없어요
        </p>
      </>
    );
  }

  return (
    <>
      {header}

      <p className="rounded border border-gray-300 bg-gray-50 p-3 font-medium">
        {summary.completedMembers !== null
          ? `완주 ${summary.completedMembers}명 / 출석한 멤버 ${summary.attendedMembers}명 · 완주율 ${summary.completionRate}%`
          : `출석한 멤버 ${summary.attendedMembers}명`}
      </p>
      <p className="text-sm text-gray-600">열 때마다 지금 기록으로 다시 계산해요.</p>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr className="border-b border-gray-300">
              <th className="p-2 text-left">멤버</th>
              <th className="p-2">기수</th>
              {sessions.map((s) => (
                <th key={s.id} className="p-2">
                  <div>{s.number}회차</div>
                  <div className="text-xs font-normal text-gray-500">
                    {formatSeoulDateTime(new Date(s.starts_at))}
                  </div>
                </th>
              ))}
              <th className="p-2">출석</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.memberId} className="border-b border-gray-200">
                <td className="p-2 text-left">{row.memberName}</td>
                <td className="p-2 text-sm">
                  {row.memberCohort ? `${row.memberCohort}기` : (
                    <span className="text-gray-400">기수 없음</span>
                  )}
                </td>
                {row.attended.map((came, i) => (
                  <td key={i} className="p-2" aria-label={came ? "출석" : "결석"}>
                    {came ? "○" : ""}
                  </td>
                ))}
                <td className="p-2 whitespace-nowrap">
                  {row.count}회
                  {row.completed && (
                    <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-green-800">
                      완주
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function NotAllowed() {
  return (
    <p className="rounded border border-red-600 bg-red-50 p-3 text-red-800">
      볼 수 없는 모임이에요
    </p>
  );
}

function LoadError() {
  return (
    <p role="alert" className="text-red-700">
      출석 현황을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
    </p>
  );
}
