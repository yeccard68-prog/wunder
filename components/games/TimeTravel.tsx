"use client";

// Zeitreise: two events – which one came first? Then both show their year. Ten pairs, closer together each time. The next
// pair comes by itself, or with a tap.
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { TIME_PAIRS, earlier, timePairs, yearText } from "@/lib/games-time";
import { useStore, useT } from "@/lib/store";
import { tap, type PlayProps } from "./common";

export default function TimeTravel({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const pairs = useMemo(() => timePairs(level, seed), [level, seed]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [gaps, setGaps] = useState<number[]>([]); // how far apart the pairs were that you got right
  const at = useRef(0); // when the answer came
  const pair = pairs[i], first = earlier(pair);

  const advance = () => {
    if (i === TIME_PAIRS - 1) return onEnd(gaps.length, gaps.length ? t("Kleinster erkannter Abstand: {n} Jahre", { n: Math.min(...gaps) }) : undefined);
    setI(i + 1);
    setPicked(null);
  };
  const pick = (k: number) => {
    if (picked !== null) return performance.now() - at.current > 400 ? advance() : undefined; // a double tap is one answer
    at.current = performance.now();
    setPicked(k);
    if (k === first) setGaps([...gaps, Math.abs(pair[0].year - pair[1].year)]);
  };
  const next = useEffectEvent(advance);
  useEffect(() => {
    if (picked === null) return;
    const id = setTimeout(() => next(), picked === first ? 1700 : 3000);
    return () => clearTimeout(id);
  }, [picked, first]);

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between text-sm font-semibold">
        <p className="text-muted" data-testid="time-pair">{t("Paar {n} von {m}", { n: i + 1, m: TIME_PAIRS })}</p>
        <p className="tnum" data-testid="time-right">{t("{n} richtig", { n: gaps.length })}</p>
      </div>
      <p className="text-center font-display text-xl font-semibold">{t("Was war zuerst?")}</p>
      <div className="grid min-h-[min(17rem,var(--game-h,17rem))] grid-rows-2 gap-2.5">
        {pair.map((e, k) => {
          const shown = picked !== null, good = k === first;
          return (
            <button
              key={`${i}-${k}`}
              {...tap(() => pick(k))}
              data-testid="time-event"
              className={`card flex touch-manipulation select-none flex-col items-center justify-center gap-1.5 px-4 py-3 text-center ${shown && picked === k && !good ? "shake" : ""}`}
              style={shown ? { borderColor: good ? "var(--good)" : picked === k ? "var(--bad)" : undefined } : undefined}
            >
              <span className="text-balance text-[15px] font-medium leading-snug">{locale === "de" ? e.de : e.en}</span>
              <span className={`tnum flex h-6 items-center gap-1.5 font-semibold ${shown ? "pop" : "invisible"}`} data-testid="time-year">
                {shown && (good ? <Check size={17} className="text-good" aria-label={t("Früher")} /> : picked === k ? <X size={17} className="text-bad" aria-label={t("Falsch")} /> : null)}
                {shown ? yearText(e, locale) : "0"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
