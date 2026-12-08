import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { formatSeoulDateTime } from "@/lib/check-window";
import {
  COMPLETION_MIN_ATTENDANCE,
  SESSIONS_PER_COHORT,
  summarizeAttendance,
  type AttendanceRecord,
} from "@/lib/attendance-summary";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 운영자 전용 출석 현황 (S8). 로그인 안 한 사람은 proxy.ts가 /login으로 보낸다.
export default function AttendancePage({
  params,
  searchParams,
}: PageProps<"/groups/[groupId]/attendance">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <Suspense fallback={<p>불러오는 중…</p>}>
        {Promise.all([params, searchParams]).then(([{ groupId }, query]) => (
          <AttendanceContent
            groupId={groupId}
            cohortParam={typeof query.cohort === "string" ? query.cohort : undefined}
          />
        ))}
      </Suspense>
    </main>
  );
}

async function AttendanceContent({
  groupId,
  cohortParam,
}: {
  groupId: string;
  cohortParam?: string;
}) {
  // proxy.ts가 먼저 막지만, 화면에서도 한 번 더 확인한다.
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (!UUID_PATTERN.test(groupId)) return <NotAllowed />;

  // 아래 읽기는 모두 DB 권한(RLS)을 거친다. 그 모임의 운영자가 아니면 아무 줄도 오지 않는다.
  const supabase = await createClient();

  const { data: group } = await supabase
    .from("groups")
    .select("id, name")
    .eq("id", groupId)
    .maybeSingle();
  if (!group) return <NotAllowed />;

  const header = (
    <>
      <Link href={`/groups/${group.id}`} className="text-sm text-gray-600 underline">
        ← {group.name}
      </Link>
      <h1 className="text-xl font-bold">{group.name} 출석 현황</h1>
    </>
  );

  const { data: cohorts, error: cohortsError } = await supabase
    .from("cohorts")
    .select("id, number")
    .eq("group_id", group.id)
    .order("number", { ascending: true });

  if (cohortsError) return <>{header}<LoadError /></>;
  if (cohorts.length === 0) {
    return (
      <>
        {header}
        <p className="text-gray-600">아직 기수가 없어요. 모임 화면에서 회차를 먼저 만들어 주세요.</p>
      </>
    );
  }

  // 기수 선택: 주소의 ?cohort=번호, 없거나 틀리면 가장 최근 기수
  const latest = cohorts[cohorts.length - 1];
  const selected =
    cohorts.find((c) => String(c.number) === cohortParam) ?? latest;

  const { data: sessions, error: sessionsError } = await supabase
    .from("sessions")
    .select("id, number_in_cohort, starts_at")
    .eq("cohort_id", selected.id)
    .order("number_in_cohort", { ascending: true });
  if (sessionsError) return <>{header}<LoadError /></>;

  const sessionIds = sessions.map((s) => s.id);
  const numberBySession = new Map(sessions.map((s) => [s.id, s.number_in_cohort]));

  const { data: attendances, error: attendancesError } =
    sessionIds.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("attendances")
          .select("session_id, member_id, members(name)")
          .in("session_id", sessionIds);
  if (attendancesError) return <>{header}<LoadError /></>;

  const records: AttendanceRecord[] = attendances.map((a) => {
    // 출석 한 줄에 멤버는 한 명이다. 타입 정보가 없어 목록 모양으로도 올 수 있어 둘 다 받는다.
    const member = Array.isArray(a.members) ? a.members[0] : a.members;
    return {
      memberId: a.member_id,
      memberName: String(member?.name ?? "(이름 없음)"),
      numberInCohort: numberBySession.get(a.session_id) ?? 0,
    };
  });

  const summary = summarizeAttendance(records);

  // 1~4회차 칸 제목: 만든 회차는 날짜, 아직 없는 회차는 "아직 없음"
  const columns = Array.from({ length: SESSIONS_PER_COHORT }, (_, i) => {
    const session = sessions.find((s) => s.number_in_cohort === i + 1);
    return {
      label: `${i + 1}회차`,
      sub: session ? formatSeoulDateTime(new Date(session.starts_at)) : "아직 없음",
    };
  });

  return (
    <>
      {header}

      <nav className="flex flex-wrap items-center gap-2" aria-label="기수 선택">
        <span className="text-sm text-gray-600">기수</span>
        {cohorts.map((c) =>
          c.id === selected.id ? (
            <span key={c.id} className="rounded bg-black px-3 py-1 text-white">
              {c.number}기
            </span>
          ) : (
            <Link
              key={c.id}
              href={`/groups/${group.id}/attendance?cohort=${c.number}`}
              className="rounded border border-gray-400 px-3 py-1"
            >
              {c.number}기
            </Link>
          ),
        )}
      </nav>

      {summary.attendedMembers === 0 ? (
        <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
          {selected.number}기에는 아직 출석이 없어요
        </p>
      ) : (
        <>
          <p className="rounded border border-gray-300 bg-gray-50 p-3 font-medium">
            완주 {summary.completedMembers}명 / 출석한 멤버 {summary.attendedMembers}명 ·
            완주율 {summary.completionRate}%
          </p>
          <p className="text-sm text-gray-600">
            {SESSIONS_PER_COHORT}회차 중 {COMPLETION_MIN_ATTENDANCE}회 이상 출석하면 완주예요.
            열 때마다 지금 기록으로 다시 계산해요.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center">
              <thead>
                <tr className="border-b border-gray-300">
                  <th className="p-2 text-left">멤버</th>
                  {columns.map((col) => (
                    <th key={col.label} className="p-2">
                      <div>{col.label}</div>
                      <div className="text-xs font-normal text-gray-500">{col.sub}</div>
                    </th>
                  ))}
                  <th className="p-2">출석</th>
                </tr>
              </thead>
              <tbody>
                {summary.rows.map((row) => (
                  <tr key={row.memberId} className="border-b border-gray-200">
                    <td className="p-2 text-left">{row.memberName}</td>
                    {row.attended.map((came, i) => (
                      <td key={i} className="p-2" aria-label={came ? "출석" : "결석"}>
                        {came ? "○" : ""}
                      </td>
                    ))}
                    <td className="p-2">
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
      )}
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
