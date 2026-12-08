"use client";

import { useActionState } from "react";
import { createSession, type CreateSessionState } from "./actions";

const initialState: CreateSessionState = { status: "idle" };

export function CreateSessionForm({ groupId }: { groupId: string }) {
  const [state, formAction, pending] = useActionState(
    createSession,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">날짜</span>
          <input
            name="date"
            type="date"
            required
            defaultValue={state.status === "error" ? state.date : ""}
            className="rounded border border-gray-400 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">시작 시각 (한국 시간)</span>
          <input
            name="time"
            type="time"
            required
            defaultValue={state.status === "error" ? state.time : ""}
            className="rounded border border-gray-400 px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-black px-3 py-2 text-white disabled:opacity-50"
        >
          {pending ? "만드는 중…" : "회차 만들기"}
        </button>
      </div>
      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          {state.message}
        </p>
      )}
      {state.status === "created" && (
        <p className="text-green-700">{state.at} 회차를 만들었어요.</p>
      )}
    </form>
  );
}
