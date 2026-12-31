"use client";

// Zeitgefühl: stop the clock after so many seconds – but it hides after the first one. Three rounds; the score is how
// far off the stops were, on average.
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { CLOCK_ROUNDS, CLOCK_SHOWN_MS, average, clockTargets } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { tap, useFrames, type PlayProps } from "./common";

type Step = "ready" | "run" | "shown";

export default function TimeSense({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const targets = useMemo(() => clockTargets(level, seed), [level, seed]);
  const [step, setStep] = useState<Step>("ready");
  const [clock, setClock] = useState(0); // what the clock shows while it still can be seen
  const [stops, setStops] = useState<number[]>([]);
  const since = useRef(0);
  const round = Math.min(stops.length, CLOCK_ROUNDS - 1), target = targets[round] * 1000; // the round that is on, or comes next
  const over = stops.length === CLOCK_ROUNDS;
  const seconds = (ms: number, digits = 1) => (ms / 1000).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  const stop = (ms: number) => {
    setStops([...stops, Math.round(ms)]);
    setStep("shown");
  };
  const press = () => {
    if (over) return;
    if (step === "run") return stop(performance.now() - since.current);
    since.current = performance.now();
    setClock(0);
    setStep("run");
  };
  useFrames(() => {
    if (step !== "run") return;
    const ms = performance.now() - since.current;
    if (ms >= target * 2) stop(target * 2); // forgotten: the round ends by itself
    else if (clock < CLOCK_SHOWN_MS) setClock(Math.min(ms, CLOCK_SHOWN_MS));
  });
  const finish = useEffectEvent(() =>
    onEnd(average(stops.map((ms, i) => Math.abs(ms - targets[i] * 1000))), t("Im Schnitt daneben. Deine Zeiten: {times} s", { times: stops.map((ms) => seconds(ms, 2)).join(" · ") })),
  );
  useEffect(() => {
    if (!over) return;
    const id = setTimeout(() => finish(), 1500);
    return () => clearTimeout(id);
  }, [over]);

  const last = stops[stops.length - 1], off = last - targets[stops.length - 1] * 1000;
  const hidden = step === "run" && clock >= CLOCK_SHOWN_MS;
  const n = targets[round];
  return (
    <div className="space-y-3">
      <p className="text-center text-sm font-semibold text-muted" aria-live="polite">{t("Runde {n} von {m}", { n: step === "shown" ? stops.length : round + 1, m: CLOCK_ROUNDS })}</p>
      <button
        {...tap(press)}
        data-testid="time-pad"
        data-step={step}
        className="flex min-h-[var(--game-h,55vh)] w-full touch-manipulation select-none flex-col items-center justify-center gap-3 rounded-3xl px-6 text-center"
        style={{ background: step === "run" ? "color-mix(in oklab, var(--language) 26%, var(--surface))" : "var(--raised)" }}
      >
        {step === "ready" && (
          <>
            <span className="font-display text-3xl font-semibold">{t("Stoppe bei {n} Sekunden", { n })}</span>
            <span className="text-sm text-muted">{t("Tippe, um die Uhr zu starten.")}</span>
          </>
        )}
        {step === "run" && (
          <>
            <span className="text-sm font-semibold text-muted">{t("Stoppe bei {n} Sekunden", { n })}</span>
            <span className="tnum font-display text-6xl font-semibold" data-testid="time-clock">{hidden ? "?" : seconds(clock)}</span>
            <span className="text-sm text-muted">{hidden ? t("Tippe, wenn die Zeit um ist.") : t("Gleich ist sie weg …")}</span>
          </>
        )}
        {step === "shown" && (
          <>
            <span className="tnum font-display text-6xl font-semibold" data-testid="time-stop">{seconds(last, 2)} s</span>
            <span className="tnum font-semibold">
              {Math.abs(off) < 50 ? t("Genau getroffen!") : t(off < 0 ? "{s} s zu früh" : "{s} s zu spät", { s: seconds(Math.abs(off), 2) })}
            </span>
            {!over && <span className="text-sm text-muted">{t("Tippe – die nächste Runde geht bis {n} Sekunden.", { n })}</span>}
          </>
        )}
      </button>
    </div>
  );
}
