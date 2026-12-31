"use client";

// Drehwurm: two figures of squares. Is the second one the first, only turned – or was it mirrored as well? 30 seconds.
import { useMemo, useState } from "react";
import { ArrowRight, Check, FlipHorizontal2, RotateCw, X } from "lucide-react";
import { GAME_SECONDS, mirrorCells, tally, turnCards, type Cell } from "@/lib/games";
import { useT } from "@/lib/store";
import { TimeBar, tap, useCountdown, useKeys, type PlayProps } from "./common";

/** The figure, turned about its middle; the frame is as big as it gets when it turns, so both figures are drawn alike. */
function Figure({ cells, angle = 0, name }: { cells: Cell[]; angle?: number; name: string }) {
  const xs = cells.map(([x]) => x), ys = cells.map(([, y]) => y);
  const cx = (Math.min(...xs) + Math.max(...xs) + 1) / 2, cy = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
  const reach = Math.max(...cells.flatMap(([x, y]) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([a, b]) => Math.hypot(a - cx, b - cy)))) + 0.15;
  return (
    <svg viewBox={`${-reach} ${-reach} ${2 * reach} ${2 * reach}`} role="img" aria-label={name} className="h-full w-full">
      <g transform={`rotate(${angle}) translate(${-cx} ${-cy})`}>
        {cells.map(([x, y]) => <rect key={`${x},${y}`} x={x + 0.03} y={y + 0.03} width={0.94} height={0.94} rx={0.14} fill="var(--tech)" />)}
      </g>
    </svg>
  );
}

export default function MirrorTurn({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const cards = useMemo(() => turnCards(level, seed, 60), [level, seed]);
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [last, setLast] = useState<boolean | null>(null); // was the answer before right?
  const left = useCountdown(GAME_SECONDS * 1000, () => onEnd(tally(right, wrong), t("{a} richtig · {b} falsch", { a: right, b: wrong })));
  const i = right + wrong, card = cards[i % cards.length];

  const answer = (mirrored: boolean) => {
    if (left <= 0) return;
    const ok = mirrored === card.mirrored;
    if (ok) setRight(right + 1);
    else setWrong(wrong + 1);
    setLast(ok);
  };
  useKeys((key) => {
    if (key !== "ArrowLeft" && key !== "ArrowRight") return false;
    answer(key === "ArrowRight");
    return true;
  });
  const choice = "card flex h-[min(4rem,10dvh)] touch-manipulation select-none items-center justify-center gap-2 px-2 font-semibold";
  return (
    <div className="space-y-4">
      <TimeBar left={left} total={GAME_SECONDS * 1000} color="var(--tech)" />
      <div key={i} className={`card grid grid-cols-[1fr_auto_1fr] items-center gap-1 p-3 ${last === false ? "shake" : ""}`} data-testid="turn-card">
        <span className="aspect-square max-h-[var(--game-h,14rem)] w-full"><Figure cells={card.cells} name={t("Erste Figur")} /></span>
        <ArrowRight size={20} className="text-muted" aria-hidden />
        <span className="pop aspect-square max-h-[var(--game-h,14rem)] w-full"><Figure cells={card.mirrored ? mirrorCells(card.cells) : card.cells} angle={card.angle} name={t("Zweite Figur")} /></span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button {...tap(() => answer(false))} data-testid="turn-turned" className={choice}>
          <RotateCw size={20} aria-hidden /> {t("Nur gedreht")}
        </button>
        <button {...tap(() => answer(true))} data-testid="turn-mirrored" className={choice}>
          <FlipHorizontal2 size={20} aria-hidden /> {t("Gespiegelt")}
        </button>
      </div>
      <p className="tnum flex items-center justify-center gap-1.5 text-sm font-semibold">
        {last !== null && (last ? <Check size={16} className="text-good" aria-label={t("Richtig!")} /> : <X size={16} className="text-bad" aria-label={t("Falsch")} />)}
        {t("{a} richtig · {b} falsch", { a: right, b: wrong })}
      </p>
    </div>
  );
}
