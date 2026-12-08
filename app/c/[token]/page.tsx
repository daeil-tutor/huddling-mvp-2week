import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatSeoulDateTime, getCheckWindow } from "@/lib/check-window";
import { CheckInForm } from "./check-in-form";

// 멤버가 여는 출석 체크 화면. 로그인이 필요 없다(D1).
export default function CheckPage({ params }: PageProps<"/c/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 p-6">
      <Suspense fallback={<p>불러오는 중…</p>}>
        {params.then(({ token }) => (
          <CheckContent token={token} />
        ))}
      </Suspense>
    </main>
  );
}

type CheckPageInfo =
  | { status: "invalid" }
  | {
      status: "open";
      group_name: string;
      cohort_number: number;
      number_in_cohort: number;
    }
  | { status: "closed"; group_name: string; next_starts_at: string | null };

async function CheckContent({ token }: { token: string }) {
  // 멤버는 표를 직접 읽지 못한다. 링크값이 맞을 때 필요한 정보만 알려 주는 DB 함수를 부른다.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_check_page", {
    p_token: token,
  });

  if (error) {
    return (
      <p role="alert" className="text-red-700">
        화면을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.
      </p>
    );
  }

  const info = data as CheckPageInfo;

  if (info.status === "invalid") {
    return (
      <p className="rounded border border-red-600 bg-red-50 p-4 text-red-800">
        없는 출석 링크예요
      </p>
    );
  }

  if (info.status === "closed") {
    // 다음 체크는 다음 회차 시작 30분 전부터 열린다(D6)
    const nextOpensAt = info.next_starts_at
      ? getCheckWindow(new Date(info.next_starts_at)).opensAt
      : null;
    return (
      <div className="flex flex-col gap-2 rounded border border-gray-400 p-4">
        <p className="text-sm text-gray-600">{info.group_name}</p>
        <p className="text-lg font-bold">지금은 체크 시간이 아니에요</p>
        <p>
          {nextOpensAt
            ? `다음 체크는 ${formatSeoulDateTime(nextOpensAt)}부터예요`
            : "예정된 회차가 없어요"}
        </p>
      </div>
    );
  }

  return (
    <CheckInForm
      token={token}
      title={`${info.group_name} · ${info.cohort_number}기 ${info.number_in_cohort}회차 출석 체크`}
    />
  );
}
