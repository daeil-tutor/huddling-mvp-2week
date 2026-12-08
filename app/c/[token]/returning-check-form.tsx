"use client";

import { forgetThisDevice, type ReturningCheckState } from "./returning-actions";

// S6: 같은 브라우저로 다시 온 멤버. 이름 입력 없이 체크 버튼 하나.
export function ReturningCheckForm({
  token,
  title,
  alreadyChecked,
  state,
  formAction,
  pending,
}: {
  token: string;
  title: string;
  alreadyChecked: boolean;
  state: ReturningCheckState;
  formAction: (formData: FormData) => void;
  pending: boolean;
}) {
  const notMe = (
    // 같은 컴퓨터를 다른 사람이 쓰는 경우: 기억을 지우고 이름 입력으로 돌아간다
    <form action={forgetThisDevice}>
      <input type="hidden" name="token" value={token} />
      <button type="submit" className="text-sm text-gray-600 underline">
        제가 아니에요
      </button>
    </form>
  );

  if (alreadyChecked || state.status === "already_checked") {
    return (
      <div className="flex flex-col gap-3">
        <p className="rounded border border-gray-400 p-4 text-lg">
          이미 출석 체크했어요
        </p>
        {notMe}
      </div>
    );
  }

  if (state.status === "closed") {
    return (
      <p className="rounded border border-gray-400 p-4">
        지금은 체크 시간이 아니에요
      </p>
    );
  }

  if (state.status === "invalid_link") {
    return (
      <p className="rounded border border-red-600 bg-red-50 p-4 text-red-800">
        없는 출석 링크예요
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex flex-col gap-3">
        <h1 className="text-lg font-bold">{title}</h1>
        <input type="hidden" name="token" value={token} />
        {state.status === "unknown_member" && (
          <p role="alert" className="text-red-700">
            기억된 정보를 찾지 못했어요. 아래 &ldquo;제가 아니에요&rdquo;를
            눌러 이름을 다시 넣어 주세요.
          </p>
        )}
        {state.status === "error" && (
          <p role="alert" className="text-red-700">
            체크하지 못했어요. 잠시 뒤에 다시 시도해 주세요.
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-black px-3 py-3 text-lg text-white disabled:opacity-50"
        >
          {pending ? "체크하는 중…" : "체크"}
        </button>
      </form>
      {notMe}
    </div>
  );
}
