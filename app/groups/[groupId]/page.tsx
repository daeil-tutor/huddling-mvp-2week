import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { CopyButton } from "./copy-button";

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

// 지금 접속한 사이트 주소 (예: http://localhost:3000, https://○○.vercel.app)
async function getOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
