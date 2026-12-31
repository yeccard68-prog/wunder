"use client";

// Pfeilwirbel: swipe the way the arrow points – unless it says "Andersrum!", then the opposite way. 30 seconds. The
// reversed arrows also look different (outlined, on orange), so neither colour nor reading alone decides.
import { useMemo, useRef, useState } from "react";
import { ArrowBigUp, Check, X } from "lucide-react";
import { GAME_SECONDS, arrowAnswer, arrowCards, swipeDir, tally, type Dir } from "@/lib/games";
import { useT } from "@/lib/store";
import { TimeBar, useCountdown, useKeys, type PlayProps } from "./common";

const TURN: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };
const NAME: Record<Dir, string> = { up: "Pfeil nach oben", right: "Pfeil nach rechts", down: "Pfeil nach unten", left: "Pfeil nach links" };
const KEYS: Record<string, Dir> = { ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", ArrowLeft: "left" };

export default function ArrowSwipe({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const cards = useMemo(() => arrowCards(level, seed, 300), [level, seed]);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [last, setLast] = useState<{ dir: Dir; ok: boolean } | null>(null); // the swipe before: the arrow flies off that way
  const from = useRef<{ x: number; y: number } | null>(null); // where the finger touched down
  const left = useCountdown(GAME_SECONDS * 1000, () => onEnd(tally(right, wrong), t("{a} richtig · {b} falsch", { a: right, b: wrong })));
  const card = cards[i % cards.length], before = cards[(i + cards.length - 1) % cards.length];

  const answer = (dir: Dir) => {
    if (left <= 0) return;
    const ok = dir === arrowAnswer(card);
    if (ok) setRight(right + 1);
    else setWrong(wrong + 1);
    setLast({ dir, ok });
    setI(i + 1);
  };
  useKeys((key) => {
    if (!KEYS[key]) return false;
    answer(KEYS[key]);
    return true;
  });
  return (
    <div className="space-y-4">
      <TimeBar left={left} total={GAME_SECONDS * 1000} color="var(--sport)" />
      <div
        data-testid="arrow-pad"
        role="img"
        aria-label={card.reverse ? `${t(NAME[card.dir])} – ${t("Andersrum!")}` : t(NAME[card.dir])}
        className="relative flex min-h-[var(--game-h,50vh)] w-full cursor-grab touch-none select-none items-center justify-center overflow-hidden rounded-3xl text-white"
        style={{ background: card.reverse ? "#c2410c" : "#1e3a5f" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const dir = from.current && swipeDir(e.clientX - from.current.x, e.clientY - from.current.y);
          if (!dir) return;
          from.current = null; // one swipe, one answer: the finger has to lift before the next
          answer(dir);
        }}
        onPointerUp={() => { from.current = null; }}
        onPointerCancel={() => { from.current = null; }}
      >
        {last && (
          <span key={`gone-${i}`} className="fly pointer-events-none absolute" style={{ rotate: `${TURN[last.dir]}deg` }} aria-hidden>
            <ArrowBigUp size={120} strokeWidth={1.25} fill={before.reverse ? "none" : "currentColor"} />
          </span>
        )}
        <span key={i} className="pop flex flex-col items-center gap-3">
          <ArrowBigUp size={150} strokeWidth={card.reverse ? 1.5 : 1} fill={card.reverse ? "none" : "currentColor"} style={{ rotate: `${TURN[card.dir]}deg` }} />
        </span>
        {card.reverse && <span key={`label-${i}`} className="pop absolute top-4 font-display text-2xl font-semibold">{t("Andersrum!")}</span>}
      </div>
      <p className="tnum flex items-center justify-center gap-1.5 text-sm font-semibold">
        {last && (last.ok ? <Check size={16} className="text-good" aria-label={t("Richtig!")} /> : <X size={16} className="text-bad" aria-label={t("Falsch")} />)}
        {t("{a} richtig · {b} falsch", { a: right, b: wrong })}
      </p>
    </div>
  );
}
