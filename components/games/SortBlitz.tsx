"use client";

// Sortierblitz: one rule per run ("Ist die Zahl eine Primzahl?") and one number after another – yes or no. 30 seconds.
import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { GAME_SECONDS, sortRun, tally } from "@/lib/games";
import { useT } from "@/lib/store";
import { TimeBar, tap, useCountdown, type PlayProps } from "./common";

export default function SortBlitz({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const { rule, cards } = useMemo(() => sortRun(level, seed, 200), [level, seed]);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [last, setLast] = useState<boolean | null>(null); // was the answer before right?
  const left = useCountdown(GAME_SECONDS * 1000, () => onEnd(tally(right, wrong), t("{a} richtig · {b} falsch", { a: right, b: wrong })));
  const card = cards[i % cards.length];

  const answer = (yes: boolean) => {
    if (left <= 0) return;
    const ok = yes === card.fits;
    if (ok) setRight(right + 1);
    else setWrong(wrong + 1);
    setLast(ok);
    setI(i + 1);
  };
  return (
    <div className="space-y-4">
      <TimeBar left={left} total={GAME_SECONDS * 1000} color="var(--math)" />
      <h2 className="text-center font-display text-xl font-semibold" data-testid="sort-rule">{t(rule.text)}</h2>
      <div
        key={i}
        className={`card flex h-[min(10rem,20dvh)] items-center justify-center ${last === false ? "shake" : ""}`}
      >
        <span className="tnum font-display text-6xl font-semibold" data-testid="sort-number">{card.n}</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button {...tap(() => answer(true))} data-testid="sort-yes" className="card flex h-16 touch-manipulation select-none items-center justify-center gap-2 text-lg font-semibold">
          <Check size={20} /> {t("Ja")}
        </button>
        <button {...tap(() => answer(false))} data-testid="sort-no" className="card flex h-16 touch-manipulation select-none items-center justify-center gap-2 text-lg font-semibold">
          <X size={20} /> {t("Nein")}
        </button>
      </div>
      <p className="tnum flex items-center justify-center gap-1.5 text-sm font-semibold">
        {last !== null && (last ? <Check size={16} className="text-good" aria-label={t("Richtig!")} /> : <X size={16} className="text-bad" aria-label={t("Falsch")} />)}
        {t("{a} richtig · {b} falsch", { a: right, b: wrong })}
      </p>
    </div>
  );
}
