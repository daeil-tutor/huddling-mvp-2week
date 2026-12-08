"use client";

import type { CheckInState } from "./actions";

// S5: 처음 온 멤버의 이름·기수 입력 화면. 결과 상태는 CheckPanel이 들고 있다.

const COHORTS = [1, 2, 3, 4, 5]; // 고를 수 있는 기수 (D12)

export function CheckInForm({
  token,
  title,
  state,
  formAction,
  pending,
}: {
  token: string;
  title: string;
  state: CheckInState;
  formAction: (formData: FormData) => void;
  pending: boolean;
}) {
  // 화면을 연 뒤에 체크 시간이 끝난 경우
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

  const previousName = "name" in state ? state.name : "";
  const previousCohort = "cohort" in state ? state.cohort : "";

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <h1 className="text-lg font-bold">{title}</h1>
      <input type="hidden" name="token" value={token} />
      <label htmlFor="name" className="font-medium">
        이름
      </label>
      <input
        id="name"
        name="name"
        type="text"
        maxLength={20}
        autoComplete="name"
        defaultValue={previousName}
        placeholder="예: 김민수"
        className="rounded border border-gray-400 px-3 py-2 text-lg"
      />
      <label htmlFor="cohort" className="font-medium">
        기수
      </label>
      <select
        // 결과가 올 때마다 새로 그려서, 오류가 나도 고른 기수가 그대로 남게 한다
        key={"at" in state ? state.at : 0}
        id="cohort"
        name="cohort"
        defaultValue={previousCohort}
        className="rounded border border-gray-400 px-3 py-2 text-lg"
      >
        <option value="">기수를 골라 주세요</option>
        {COHORTS.map((n) => (
          <option key={n} value={n}>
            {n}기
          </option>
        ))}
      </select>
      {state.status === "invalid_cohort" && (
        <p role="alert" className="text-red-700">
          기수를 골라 주세요
        </p>
      )}
      {state.status === "duplicate_name" && (
        <p role="alert" className="text-red-700">
          같은 기수에 이미 있는 이름이에요. 구별할 수 있게 다른 이름을 넣어
          주세요 (예: 김민수(디자인))
        </p>
      )}
      {state.status === "invalid_name" && (
        <p role="alert" className="text-red-700">
          이름을 1~20자로 넣어 주세요.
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
  );
}
