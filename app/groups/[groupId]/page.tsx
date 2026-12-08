import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { formatCheckWindow, formatSeoulDateTime } from "@/lib/check-window";
import { CopyButton } from "./copy-button";
import { CreateSessionForm } from "./create-session-form";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function GroupPage({ params }: PageProps<"/groups/[groupId]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <Link href="/groups" className="text-sm text-gray-600 underline">
        ← 내 정기 모임
      </Link>
      <Suspense fallback={<p>불러오는 중…</p>}>
        {params.then(({ groupId }) => (
          <GroupDetail groupId={groupId} />
        ))}
      </Suspense>
    </main>
  );
}

async function GroupDetail({ groupId }: { groupId: string }) {
  // proxy.ts가 먼저 막지만, 화면에서도 한 번 더 확인한다.
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // 주소가 모임 ID 모양이 아니면 DB에 묻지 않고 바로 "볼 수 없음"
  if (!UUID_PATTERN.test(groupId)) return <NotAllowed />;

  // 내 모임이 아니면 DB 권한(RLS) 때문에 아무 줄도 오지 않는다.
  const supabase = await createClient();
  const { data: group, error } = await supabase
    .from("groups")
    .select("id, name, check_token")
    .eq("id", groupId)
    .maybeSingle();

  if (error) {
    return (
      <p role="alert" className="text-red-700">
        모임을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
      </p>
    );
  }
  if (!group) return <NotAllowed />;

  const checkUrl = `${await getOrigin()}/c/${group.check_token}`;

  return (
    <>
      <h1 className="text-xl font-bold">{group.name}</h1>
      <Link
        href={`/groups/${group.id}/attendance`}
        className="self-start rounded border border-gray-400 px-3 py-1"
      >
        출석 현황 보기
      </Link>
      <section className="flex flex-col gap-2 rounded border border-gray-300 p-3">
        <h2 className="font-medium">출석 링크</h2>
        <p className="text-sm text-gray-600">
          멤버에게 공지할 때 이 링크를 함께 보내 주세요. 매주 같은 링크예요.
        </p>
        <p
          data-testid="check-url"
          className="break-all rounded bg-gray-100 p-2 font-mono text-sm"
        >
          {checkUrl}
        </p>
        <CopyButton text={checkUrl} />
      </section>
      <section className="flex flex-col gap-3 rounded border border-gray-300 p-3">
        <h2 className="font-medium">회차</h2>
        <CreateSessionForm groupId={group.id} />
        <SessionList groupId={group.id} />
      </section>
    </>
  );
}

// 회차 목록. 그 모임의 운영자만 볼 수 있다(DB 권한, RLS).
async function SessionList({ groupId }: { groupId: string }) {
  const supabase = await createClient();
  const { data: sessions, error } = await supabase
    .from("sessions")
    .select("id, number_in_cohort, starts_at, cohorts!inner(number)")
    .eq("group_id", groupId);

  if (error) {
    return (
      <p role="alert" className="text-red-700">
        회차를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
      </p>
    );
  }

  if (sessions.length === 0) {
    return <p className="text-gray-600">아직 회차가 없어요</p>;
  }

  // 기수 번호 → 회차 번호 순서로 정렬 (만든 순서와 같다)
  const rows = sessions
    .map((s) => ({
      id: s.id,
      // 회차 하나에 기수는 하나다. 타입 정보가 없어 목록 모양으로도 올 수 있어 둘 다 받는다.
      cohortNumber: Number(
        (Array.isArray(s.cohorts) ? s.cohorts[0] : s.cohorts)?.number,
      ),
      numberInCohort: s.number_in_cohort,
      startsAt: new Date(s.starts_at),
    }))
    .sort(
      (a, b) =>
        a.cohortNumber - b.cohortNumber || a.numberInCohort - b.numberInCohort,
    );

  return (
    <ul className="flex flex-col divide-y divide-gray-200 rounded border border-gray-200">
      {rows.map((row) => (
        <li key={row.id} className="p-2">
          {row.cohortNumber}기 {row.numberInCohort}회차 ·{" "}
          {formatSeoulDateTime(row.startsAt)} · 체크 시간{" "}
          {formatCheckWindow(row.startsAt)}
        </li>
      ))}
    </ul>
  );
}

function NotAllowed() {
  return (
    <p className="rounded border border-red-600 bg-red-50 p-3 text-red-800">
      볼 수 없는 모임이에요
    </p>
  );
}

// 출석 링크에 쓸 사이트 주소
// 1) 설정값 NEXT_PUBLIC_SITE_URL(.env.local, Vercel 환경 변수)이 있으면 그 주소를 쓴다.
//    → 내 컴퓨터(localhost)에서 모임 화면을 봐도 참석자에게 보낼 배포 주소로 나온다.
// 2) 없으면 지금 접속한 사이트 주소를 쓴다. (예: https://○○.vercel.app)
async function getOrigin() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (siteUrl) return siteUrl;

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
