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
