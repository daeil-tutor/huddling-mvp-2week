"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [result, setResult] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={copy}
        className="rounded bg-black px-3 py-1 text-white"
      >
        복사
      </button>
      {result === "copied" && <span className="text-green-700">복사했어요</span>}
      {result === "failed" && (
        <span className="text-red-700">복사하지 못했어요. 직접 선택해 복사해 주세요.</span>
      )}
    </div>
  );
}
