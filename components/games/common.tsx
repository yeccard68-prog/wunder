"use client";

// What the minigames share: the props a game gets, the countdown of the timed ones, the time bar, taps that react on
// touch-down, keys, frames for what moves, and how a result reads.
import { useEffect, useEffectEvent, useState, type MouseEvent, type PointerEvent } from "react";
import { formatScore, type Game, type Level } from "@/lib/games";

export interface PlayProps {
  level: Level;
  seed: string; // new for every run, so no two runs are alike
  /** The run is over: the score (milliseconds or points) and, if the game has one, a line on how it went. */
  onEnd: (score: number, detail?: string) => void;
}

/** Milliseconds left of a timed run, updated ten times a second; `onDone` runs once when the time is up. */
export function useCountdown(totalMs: number, onDone: () => void): number {
  const [left, setLeft] = useState(totalMs);
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => {
      const rest = Math.max(0, totalMs - (performance.now() - start));
      setLeft(rest);
      if (rest === 0) {
        clearInterval(id);
        done();
      }
    }, 100);
    return () => clearInterval(id);
  }, [totalMs]);
  return left;
}

/** Milliseconds since the run started, updated ten times a second (for the games played against the clock). */
export function useStopwatch(): [number, () => number] {
  const [start] = useState(() => performance.now());
  const [now, setNow] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now() - start), 100);
    return () => clearInterval(id);
  }, [start]);
  return [now, () => performance.now() - start];
}

/** "87 %" in German, "87%" in English. */
export const percent = (n: number, locale: string) => (n / 100).toLocaleString(locale, { style: "percent" });

/** Runs before every frame while the game is on screen, with the milliseconds since it started. */
export function useFrames(onFrame: (ms: number) => void) {
  const frame = useEffectEvent(onFrame);
  useEffect(() => {
    const start = performance.now();
    let id = requestAnimationFrame(function next() {
      frame(performance.now() - start);
      id = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(id);
  }, []);
}

/** Keys while the game is on screen. `onKey` says whether the key was meant for the game – then it does not scroll the page.
 * Enter on a focused button or link stays with that one. */
export function useKeys(onKey: (key: string) => boolean) {
  const handle = useEffectEvent(onKey);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const elsewhere = e.ctrlKey || e.metaKey || e.altKey || (e.key === "Enter" && e.target instanceof Element && e.target.closest("button, a"));
      if (!elsewhere && handle(e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
}

export function TimeBar({ left, total, color }: { left: number; total: number; color: string }) {
  return (
    <div className="flex items-center gap-3" aria-hidden>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full" style={{ width: `${(left / total) * 100}%`, background: color, transition: "width .1s linear" }} />
      </div>
      <span className="tnum w-7 text-right text-sm font-semibold">{Math.ceil(left / 1000)}</span>
    </div>
  );
}

let lastDown: { el: EventTarget | null; at: number } = { el: null, at: -Infinity };
/**
 * Handlers for a game button: it reacts the moment the finger touches (the click comes only when it lifts, a tenth
 * of a second later – too slow for a reaction game) and still works with the keyboard and with screen readers, which
 * send only a click. The click that follows a touch is not counted twice – also when it lands on another button,
 * because the first tap has already changed what is under the finger (`detail` is 0 for a click without a pointer).
 */
export function tap(fn: () => void) {
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      lastDown = { el: e.currentTarget, at: e.timeStamp };
      fn();
    },
    onClick: (e: MouseEvent) => {
      if (e.timeStamp - lastDown.at < 1500 && (lastDown.el === e.currentTarget || e.detail > 0)) return;
      fn();
    },
  };
}

/** A result as it reads: "312 ms", "12,4 s", "7 Punkte", "1 Feld". */
export function scoreText(game: Game, score: number, t: (key: string, vars?: Record<string, string | number>) => string, locale: string) {
  return game.unit === "points" && game.count ? t(game.count[score === 1 ? 0 : 1], { n: score }) : formatScore(game, score, locale);
}
