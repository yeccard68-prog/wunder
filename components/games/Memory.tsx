"use client";

// Merkfeld: some squares light up for a moment – tap them afterwards. One more each round; three mistakes end the game.
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { MEMORY_LIVES, memoryCells, memoryMax, memoryShowMs, memorySize, memoryStart } from "@/lib/games";
import { useT } from "@/lib/store";
import { tap, type PlayProps } from "./common";

type Phase = "show" | "input" | "done" | "miss";

export default function Memory({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const size = memorySize(level), max = memoryMax(level);
  const [count, setCount] = useState(memoryStart(level));
  const [round, setRound] = useState(0);
  const [lives, setLives] = useState(MEMORY_LIVES);
  const [best, setBest] = useState(0);
  const [found, setFound] = useState<number[]>([]);
  const [wrongCell, setWrongCell] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("show");
  const cells = useMemo(() => memoryCells(size, count, `${seed}-${round}`), [size, count, seed, round]);

  const advance = useEffectEvent(() => {
    if ((phase === "done" && count >= max) || (phase === "miss" && lives === 0)) return onEnd(best);
    if (phase === "done") setCount(count + 1);
    setRound(round + 1);
    setFound([]);
    setWrongCell(null);
    setPhase("show");
  });
  useEffect(() => {
    if (phase === "input") return;
    const id = setTimeout(() => (phase === "show" ? setPhase("input") : advance()), phase === "show" ? memoryShowMs(count) : phase === "done" ? 700 : 1300);
    return () => clearTimeout(id);
  }, [phase, count]);

  const pick = (c: number) => {
    if (phase !== "input" || found.includes(c)) return;
    if (!cells.includes(c)) {
      setLives(lives - 1);
      setWrongCell(c);
      setPhase("miss");
      return;
    }
    const next = [...found, c];
    setFound(next);
    if (next.length === count) {
      setBest(count);
      setPhase("done");
    }
  };

  const status =
    phase === "show" ? t("Merk dir die Felder …") : phase === "input" ? t("Tippe sie an: {a} von {b}", { a: found.length, b: count }) : phase === "done" ? t("Richtig!") : t("Daneben – hier waren sie.");
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold" data-testid="memory-status" data-phase={phase} aria-live="polite">{status}</p>
        <span className="flex gap-1" role="img" aria-label={t("{n} Leben übrig", { n: lives })}>
          {Array.from({ length: MEMORY_LIVES }, (_, i) => (
            <Heart key={i} size={18} className={i < lives ? "text-bad" : "text-line"} fill={i < lives ? "currentColor" : "none"} />
          ))}
        </span>
      </div>
      <div className="mx-auto grid max-w-[var(--game-w,100%)] gap-2" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {Array.from({ length: size * size }, (_, i) => {
          const lit = (phase === "show" && cells.includes(i)) || found.includes(i);
          const missed = phase === "miss" && cells.includes(i) && !found.includes(i);
          const wrong = phase === "miss" && wrongCell === i;
          return (
            <button
              key={i}
              {...tap(() => pick(i))}
              data-testid="memory-cell"
              data-lit={phase === "show" && cells.includes(i) ? "true" : undefined}
              aria-label={t("Feld {n}", { n: i + 1 })}
              aria-pressed={found.includes(i)}
              className={`aspect-square w-full touch-manipulation select-none rounded-2xl transition-colors ${wrong ? "shake" : ""}`}
              style={{
                background: wrong ? "var(--bad)" : lit ? "var(--space)" : "var(--raised)",
                boxShadow: missed ? "inset 0 0 0 3px var(--space)" : undefined,
              }}
            />
          );
        })}
      </div>
      <p className="text-center text-sm text-muted">{t("{n} Felder in dieser Runde", { n: count })}</p>
    </div>
  );
}
