"use client";

// Farbfalle: a colour word written in a colour – tap the colour of the writing, not the word. 30 seconds.
import { useMemo, useState } from "react";
import { GAME_SECONDS, HUES, colorTrials, huesFor, tally } from "@/lib/games";
import { useT } from "@/lib/store";
import { TimeBar, tap, useCountdown, type PlayProps } from "./common";

const hue = (id: string) => HUES.find((h) => h.id === id)!;

export default function ColorTrap({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const hues = huesFor(level);
  const trials = useMemo(() => colorTrials(level, seed, 300), [level, seed]);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [missAt, setMissAt] = useState(-1); // the card answered wrong, to shake it
  const left = useCountdown(GAME_SECONDS * 1000, () => onEnd(tally(right, wrong), t("{a} richtig · {b} falsch", { a: right, b: wrong })));
  const card = trials[i % trials.length];

  const answer = (id: string) => {
    if (left <= 0) return;
    if (id === card.ink) setRight(right + 1);
    else {
      setWrong(wrong + 1);
      setMissAt(i + 1);
    }
    setI(i + 1);
  };
  return (
    <div className="space-y-4">
      <TimeBar left={left} total={GAME_SECONDS * 1000} color="var(--art)" />
      <div
        key={missAt === i ? `miss-${i}` : "card"}
        className={`flex h-[min(11rem,17dvh)] items-center justify-center rounded-3xl ${missAt === i ? "shake" : ""}`}
        style={{ background: "#1a1714" }}
      >
        <span data-testid="color-word" data-ink={card.ink} className="font-display text-6xl font-semibold" style={{ color: hue(card.ink).color }}>
          {t(hue(card.word).name)}
        </span>
      </div>
      <p className="text-center text-sm text-muted">{t("In welcher Farbe ist das Wort geschrieben?")}</p>
      <div className={`grid gap-2.5 ${hues.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {hues.map((h) => (
          <button key={h.id} {...tap(() => answer(h.id))} data-testid={`color-${h.id}`} className="card h-[min(4rem,8.5dvh)] touch-manipulation select-none text-lg font-semibold">
            {t(h.name)}
          </button>
        ))}
      </div>
      <p className="tnum text-center text-sm font-semibold">
        {t("{a} richtig · {b} falsch", { a: right, b: wrong })}
      </p>
    </div>
  );
}
