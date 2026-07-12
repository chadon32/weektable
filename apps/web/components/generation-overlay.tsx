"use client";

import { useEffect, useState } from "react";

const STAGES = [
  "Reading your kitchen profile",
  "Balancing budget & nutrition",
  "Drafting your 21 meals",
  "Building your shopping list",
];
const STAGE_MS = [1200, 1400, 1600];

export function GenerationOverlay({ status }: { status: "working" | "done" }) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (status !== "working" || stage >= STAGES.length - 1) return;
    const t = setTimeout(() => setStage((s) => s + 1), STAGE_MS[stage] ?? 1400);
    return () => clearTimeout(t);
  }, [stage, status]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-stone-50/95 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <p className="text-xs font-semibold tracking-[0.25em] text-emerald-900">
        WEEKTABLE
      </p>
      {status === "done" ? (
        <p className="weektable-display mt-6 text-3xl font-semibold text-stone-900">
          Your week is set.
        </p>
      ) : (
        <>
          <p
            className={`weektable-display mt-6 text-2xl font-semibold text-stone-900 ${
              stage === STAGES.length - 1 ? "animate-pulse" : ""
            }`}
          >
            {STAGES[stage]}…
          </p>
          <div className="mt-6 flex gap-2">
            {STAGES.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 w-8 rounded-full transition-colors duration-500 ${
                  i <= stage ? "bg-emerald-900" : "bg-stone-200"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
