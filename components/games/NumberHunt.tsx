"use client";

// Zahlenjagd: tap 1, 2, 3 … in order as fast as you can; a wrong tap adds a second.
import { useEffect, useMemo, useState } from "react";
import { HUNT_PENALTY, huntGrid, huntSize } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { tap, useStopwatch, type PlayProps } from "./common";

export default function NumberHunt({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const n = huntSize(level), cols = Math.round(Math.sqrt(n));
  const grid = useMemo(() => huntGrid(n, seed), [n, seed]);
  const [next, setNext] = useState(1);
  const [wrong, setWrong] = useState(0);
  const [miss, setMiss] = useState<{ k: number; at: number } | null>(null);
  const [now, elapsed] = useStopwatch();
  useEffect(() => {
    if (!miss) return;
    const id = setTimeout(() => setMiss(null), 400);
    return () => clearTimeout(id);
  }, [miss]);

  const hit = (k: number) => {
    if (k < next) return;
    if (k !== next) {
      setWrong(wrong + 1);
      setMiss({ k, at: performance.now() });
      return;
    }
    if (k === n) {
      onEnd(Math.round(elapsed() + wrong * HUNT_PENALTY), wrong ? t(wrong === 1 ? "1 falscher Tipp (+1 s)" : "{n} falsche Tipps (+{n} s)", { n: wrong }) : t("Ohne falschen Tipp"));
      return;
    }
    setNext(k + 1);
  };
  const shown = (now + wrong * HUNT_PENALTY) / 1000;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-muted">
          {t("Nächste Zahl:")} <span className="tnum text-base text-ink" data-testid="hunt-next">{next}</span>
        </p>
        <p className="tnum text-sm font-semibold" aria-hidden>
          {shown.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s
          {wrong > 0 && <span className="ml-1.5 text-bad">(+{wrong} s)</span>}
        </p>
      </div>
      <div className="mx-auto grid max-w-[var(--game-w,100%)] gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {grid.map((k) => {
          const done = k < next;
          return (
            <button
              key={k}
              {...tap(() => hit(k))}
              disabled={done}
              className={`tnum flex aspect-square touch-manipulation select-none items-center justify-center rounded-2xl font-display font-semibold ${cols > 4 ? "text-2xl" : "text-3xl"} ${done ? "bg-raised text-muted opacity-40" : "card"} ${miss?.k === k ? "shake text-bad" : ""}`}
            >
              {k}
            </button>
          );
        })}
      </div>
    </div>
  );
}
