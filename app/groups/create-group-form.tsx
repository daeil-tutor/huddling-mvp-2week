"use client";

import { useActionState } from "react";
import { createGroup, type CreateGroupState } from "./actions";

const initialState: CreateGroupState = { status: "idle" };

export function CreateGroupForm() {
  const [state, formAction, pending] = useActionState(
    createGroup,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <label htmlFor="name" className="font-medium">
        새 정기 모임 이름
      </label>
      <div className="flex gap-2">
        <input
          // 만들고 나면 입력칸을 비운다
          key={state.status === "created" ? state.name : "form"}
          id="name"
          name="name"
          type="text"
          maxLength={50}
          defaultValue={state.status === "error" ? state.name : ""}
          placeholder="예: 화요일 저녁 독서 모임"
          className="flex-1 rounded border border-gray-400 px-3 py-2"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-black px-3 py-2 text-white disabled:opacity-50"
        >
          {pending ? "만드는 중…" : "만들기"}
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span>완주 기준 (선택)</span>
        <input
          key={state.status === "created" ? `${state.name}-min` : "form-min"}
          name="completionMin"
          type="number"
          min={1}
          max={100}
          inputMode="numeric"
          defaultValue={state.status === "error" ? state.completionMin : ""}
          placeholder="예: 3"
          className="w-20 rounded border border-gray-400 px-2 py-1"
        />
        <span>회 이상 출석하면 완주</span>
      </label>
      <p className="text-xs text-gray-600">
        한 번만 하는 모임이거나 완주가 없는 모임이면 비워 두세요.
      </p>
      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          {state.message}
        </p>
      )}
      {state.status === "created" && (
        <p className="text-green-700">“{state.name}” 모임을 만들었어요.</p>
      )}
    </form>
  );
}
