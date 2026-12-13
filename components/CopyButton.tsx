"use client";

import { useState } from "react";

export function CopyButton({ text, label = "복사" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // clipboard API가 막힌 환경 대비
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    window.setTimeout(() => setDone(false), 1400);
  };

  return (
    <button
      type="button"
      onClick={copy}
      className={[
        "min-h-8 shrink-0 border px-3 text-xs font-medium transition-colors",
        done ? "border-accent bg-accent text-white" : "border-line bg-surface hover:border-ink",
      ].join(" ")}
    >
      <span aria-live="polite">{done ? "복사됨" : label}</span>
    </button>
  );
}
