"use client";

// Wortsalat: the letters of a word, out of order, and a clue. Tap them in the right order. Five words against the clock; a
// wrong letter adds a second. With a keyboard the letters can be typed.
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { SALAD_PENALTY, SALAD_WORDS, saladTasks } from "@/lib/games-words";
import { useStore, useT } from "@/lib/store";
import { tap, useKeys, useStopwatch, type PlayProps } from "./common";

export default function WordSalad({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const tasks = useMemo(() => saladTasks(level, seed, locale), [level, seed, locale]);
  const [i, setI] = useState(0);
  const [used, setUsed] = useState<number[]>([]); // the tiles tapped, in order
  const [wrong, setWrong] = useState(0);
  const [miss, setMiss] = useState<number | null>(null); // the tile tapped by mistake, to shake it
  const [now, elapsed] = useStopwatch();
  const { word, clue, tiles } = tasks[i];

  const pick = (k: number) => {
    if (used.includes(k)) return;
    if (tiles[k] !== word[used.length]) {
      setWrong(wrong + 1);
      return setMiss(k);
    }
    setMiss(null);
    if (used.length + 1 < word.length) return setUsed([...used, k]);
    if (i < SALAD_WORDS - 1) {
      setI(i + 1);
      return setUsed([]);
    }
    onEnd(Math.round(elapsed() + wrong * SALAD_PENALTY), wrong ? t(wrong === 1 ? "1 falscher Tipp (+1 s)" : "{n} falsche Tipps (+{n} s)", { n: wrong }) : t("Ohne falschen Tipp"));
  };
  useKeys((key) => {
    const k = tiles.findIndex((c, j) => c === key.toLocaleUpperCase(locale) && !used.includes(j));
    if (k < 0) return false;
    pick(k);
    return true;
  });
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between text-sm font-semibold">
        <p className="text-muted" data-testid="salad-status" aria-live="polite">{t("Wort {n} von {m}", { n: i + 1, m: SALAD_WORDS })}</p>
        <p className="tnum">
          {wrong > 0 && <span className="text-bad">(+{wrong} s) </span>}
          <span aria-hidden>{(now / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s</span>
        </p>
      </div>
      <div className="flex min-h-[calc(var(--game-h,45vh)-2.25rem)] flex-col items-center justify-evenly gap-3">
        <p className="flex min-h-12 items-center text-balance text-center text-lg font-semibold leading-snug" data-testid="salad-clue">{clue}</p>
        <p key={i} className="pop flex w-full justify-center gap-1" aria-label={t("Lösung: {w}", { w: word.slice(0, used.length) || "–" })} data-testid="salad-word">
          {[...word].map((c, k) => (
            <span key={k} aria-hidden className="flex h-11 min-w-0 max-w-9 flex-1 items-center justify-center border-b-[3px] font-display text-2xl font-semibold" style={{ borderColor: k < used.length ? "var(--language)" : "var(--line)" }}>
              {k < used.length ? c : ""}
            </span>
          ))}
        </p>
        <div className="flex max-w-80 flex-wrap justify-center gap-2">
          {tiles.map((c, k) => {
            const gone = used.includes(k);
            return (
              <button
                key={`${i}-${k}-${miss === k ? wrong : ""}`}
                {...tap(() => pick(k))}
                data-testid="salad-tile"
                disabled={gone}
                className={`card flex h-13 w-13 touch-manipulation select-none items-center justify-center font-display text-2xl font-semibold ${gone ? "opacity-25" : ""} ${miss === k ? "shake" : ""}`}
              >
                {c}
              </button>
            );
          })}
        </div>
      </div>
      <p className="flex min-h-5 items-center justify-center gap-1.5 text-sm font-semibold text-muted" data-testid="salad-last">
        {i > 0 && <><Check size={16} className="text-good" aria-hidden /> {tasks[i - 1].word}</>}
      </p>
    </div>
  );
}
