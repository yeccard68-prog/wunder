"use client";

// Glühwürmchen: fireflies light up one after another somewhere in the night – catch them before their light goes out.
import { useMemo, useState } from "react";
import { GAME_SECONDS, fireflies, fireflyLife } from "@/lib/games";
import { useT } from "@/lib/store";
import { TimeBar, tap, useCountdown, type PlayProps } from "./common";

export default function Fireflies({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const list = useMemo(() => fireflies(level, seed), [level, seed]);
  const life = fireflyLife(level);
  const [caught, setCaught] = useState<number[]>([]);
  const total = GAME_SECONDS * 1000;
  const left = useCountdown(total, () => onEnd(caught.length, t("{a} von {b} gefangen", { a: caught.length, b: list.length })));
  const now = total - left;
  // a firefly glows fully at first, then its light fades until it goes out
  const shining = list.filter((f) => f.at <= now && now < f.at + life && !caught.includes(f.id));

  return (
    <div className="space-y-4">
      <TimeBar left={left} total={total} color="var(--earth)" />
      <div
        className="relative mx-auto aspect-square w-full max-w-[var(--game-w,100%)] touch-manipulation select-none overflow-hidden rounded-3xl"
        style={{ background: "radial-gradient(circle at 30% 20%, #1f3324, #0b130d 70%)" }}
        data-testid="firefly-field"
      >
        {shining.map((f) => {
          const glow = Math.max(0.35, Math.min(1, 1 - ((now - f.at) / life - 0.6) / 0.4 * 0.65));
          return (
            <button
              key={f.id}
              {...tap(() => setCaught((c) => (c.includes(f.id) ? c : [...c, f.id])))}
              data-testid="firefly"
              aria-label={t("Glühwürmchen")}
              className="pop absolute flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
              style={{ left: `${f.x}%`, top: `${f.y}%`, opacity: glow }}
            >
              <span
                className="block h-6 w-6 rounded-full"
                style={{ background: "radial-gradient(circle, #fefce8 0%, #fde047 40%, #a3e635 75%)", boxShadow: "0 0 18px 8px rgba(253, 224, 71, 0.45)" }}
              />
            </button>
          );
        })}
      </div>
      <p className="tnum text-center text-sm font-semibold">{t("{n} gefangen", { n: caught.length })}</p>
    </div>
  );
}
