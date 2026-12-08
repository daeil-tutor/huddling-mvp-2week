"use client";

import { useActionState } from "react";
import { checkInNewMember, type CheckInState } from "./actions";

const initialState: CheckInState = { status: "idle" };

export function CheckInForm({
  token,
  title,
}: {
  token: string;
  title: string;
}) {
  const [state, formAction, pending] = useActionState(
    checkInNewMember,
    initialState,
  );

  // 체크 완료: 이것만 보여 준다(D11)
  if (state.status === "checked") {
    return (
      <p className="rounded border border-green-600 bg-green-50 p-4 text-lg text-green-800">
        출석 체크됐어요
      </p>
    );
  }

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
      {state.status === "duplicate_name" && (
        <p role="alert" className="text-red-700">
          이미 있는 이름이에요. 구별할 수 있게 다른 이름을 넣어 주세요 (예:
          김민수(디자인))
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
