"use client";

// Blitzstart: wait for "Jetzt!", then tap. Five tries; the score is the average reaction time.
import { useEffect, useMemo, useRef, useState } from "react";
import { REACTION_ROUNDS, average, reactionDelays } from "@/lib/games";
import { useT } from "@/lib/store";
import { tap, type PlayProps } from "./common";

type Step = "wait" | "go" | "early" | "shown";
/** Faster than this, nobody reacts to what they see – the tap was a guess and counts as too early. */
const HUMAN_MIN_MS = 100;

export default function Reaction({ seed, onEnd }: PlayProps) {
  const t = useT();
  const delays = useMemo(() => reactionDelays(seed, 50), [seed]);
  const [step, setStep] = useState<Step>("wait");
  const [times, setTimes] = useState<number[]>([]);
  const tries = useRef(0); // every start of a wait, false starts included: each gets its own delay
  const goAt = useRef(0);

  useEffect(() => {
    if (step !== "wait") return;
    const id = setTimeout(() => {
      goAt.current = performance.now();
      setStep("go");
    }, delays[tries.current % delays.length]);
    return () => clearTimeout(id);
  }, [step, delays]);

  const press = () => {
    if (step === "wait") {
      tries.current++;
      setStep("early");
    } else if (step === "go") {
      const ms = Math.round(performance.now() - goAt.current);
      tries.current++;
      if (ms < HUMAN_MIN_MS) return setStep("early");
      const next = [...times, ms];
      setTimes(next);
      if (next.length >= REACTION_ROUNDS) onEnd(average(next), `${next.join(" · ")} ms`);
      else setStep("shown");
    } else setStep("wait");
  };

  const last = times[times.length - 1];
  const label =
    step === "wait" ? t("Warten …") : step === "go" ? t("Jetzt!") : step === "early" ? t("Zu früh!") : `${last} ms`;
  const hint =
    step === "wait" ? t("Tippe, sobald „Jetzt!“ erscheint.") : step === "go" ? "" : step === "early" ? t("Tippe, um es noch einmal zu versuchen.") : t("Tippe für den nächsten Versuch.");
  return (
    <div className="space-y-3">
      <p className="text-center text-sm font-semibold text-muted" aria-live="polite">
        {t("Versuch {n} von {m}", { n: Math.min(times.length + 1, REACTION_ROUNDS), m: REACTION_ROUNDS })}
      </p>
      <button
        {...tap(press)}
        data-testid="reaction-pad"
        data-step={step}
        className="flex min-h-[var(--game-h,55vh)] w-full touch-manipulation select-none flex-col items-center justify-center gap-3 rounded-3xl px-6 text-center"
        style={{
          background: step === "go" ? "var(--accent)" : step === "early" ? "color-mix(in oklab, var(--bad) 22%, var(--surface))" : "var(--raised)",
          color: step === "go" ? "#fff" : "var(--ink)",
        }}
      >
        <span className="tnum font-display text-5xl font-semibold" aria-live="assertive">{label}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </button>
      {times.length > 0 && <p className="tnum text-center text-xs text-muted">{times.join(" · ")} ms</p>}
    </div>
  );
}
