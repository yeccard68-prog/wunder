"use client";

// Ausreißer: one field differs from all the others – a little lighter, smaller or turned. More fields and a smaller
// difference each time. 30 seconds; a wrong tap costs a point.
import { useMemo, useState, type CSSProperties } from "react";
import { GAME_SECONDS, oddBoards, tally, type OddBoard } from "@/lib/games";
import { useT } from "@/lib/store";
import { TimeBar, tap, useCountdown, type PlayProps } from "./common";

/** How a field looks: squares that differ in shade, dots that differ in size, leaves of which one is turned. */
function look(b: OddBoard, odd: boolean): CSSProperties {
  return {
    borderRadius: b.kind === "shade" ? "28%" : b.kind === "size" ? "50%" : "70% 0",
    background: `hsl(${b.hue} 52% ${50 + (odd && b.kind === "shade" ? 7 + 18 * b.by : 0)}%)`,
    transform: b.kind === "tilt" ? `scale(0.86) rotate(${odd ? 15 + 45 * b.by : 0}deg)` : odd && b.kind === "size" ? `scale(${0.86 - 0.24 * b.by})` : undefined,
  };
}

export default function OddOne({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const boards = useMemo(() => oddBoards(level, seed, 90), [level, seed]);
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [miss, setMiss] = useState<number | null>(null); // the field tapped by mistake, to shake it
  const left = useCountdown(GAME_SECONDS * 1000, () => onEnd(tally(right, wrong), t("{a} richtig · {b} falsch", { a: right, b: wrong })));
  const b = boards[right % boards.length];

  const pick = (i: number) => {
    if (left <= 0) return;
    if (i === b.odd) {
      setRight(right + 1);
      setMiss(null);
    } else {
      setWrong(wrong + 1);
      setMiss(i);
    }
  };
  return (
    <div className="space-y-4">
      <TimeBar left={left} total={GAME_SECONDS * 1000} color="var(--science)" />
      <div
        className="mx-auto grid aspect-square w-full max-w-[var(--game-w,100%)] rounded-3xl bg-raised p-3"
        style={{ gridTemplateColumns: `repeat(${b.n}, minmax(0, 1fr))` }}
        data-testid="odd-board"
      >
        {Array.from({ length: b.n * b.n }, (_, i) => (
          <button
            key={i}
            {...tap(() => pick(i))}
            data-testid="odd-field"
            aria-label={t("Feld {n}", { n: i + 1 })}
            className="flex touch-manipulation select-none items-center justify-center"
          >
            <span key={miss === i ? `miss-${wrong}` : "field"} className={`flex h-[84%] w-[84%] ${miss === i ? "shake" : ""}`}>
              <span className="h-full w-full" style={look(b, i === b.odd)} />
            </span>
          </button>
        ))}
      </div>
      <p className="tnum text-center text-sm font-semibold">{t("{a} richtig · {b} falsch", { a: right, b: wrong })}</p>
    </div>
  );
}
