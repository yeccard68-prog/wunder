"use client";

// Ballonpuste: hold down to blow up the balloon, let go when it fills the ring. Five balloons; a fifth too big, and it
// bursts. The score is how exactly the rings were filled, on average.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { BALLOONS, BALLOON_BURST, BALLOON_START, average, balloonPoints, balloonSize, balloons } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { percent, useFrames, type PlayProps } from "./common";

type Step = "ready" | "blow" | "shown";
const HUES = [350, 205, 42, 150, 275];

export default function BalloonPuff({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const list = useMemo(() => balloons(level, seed), [level, seed]);
  const [i, setI] = useState(0);
  const [step, setStep] = useState<Step>("ready");
  const [size, setSize] = useState(BALLOON_START);
  const [points, setPoints] = useState<number[]>([]);
  const since = useRef(0);
  const b = list[i], burst = step === "shown" && size > b.ring * BALLOON_BURST, last = points[points.length - 1];

  const down = () => {
    if (step !== "ready") return;
    since.current = performance.now();
    setStep("blow");
  };
  const letGo = () => {
    if (step !== "blow") return;
    const now = balloonSize(b, performance.now() - since.current);
    setSize(now);
    setPoints([...points, balloonPoints(b, now)]);
    setStep("shown");
  };
  useFrames(() => {
    if (step !== "blow") return;
    const now = balloonSize(b, performance.now() - since.current);
    if (now > b.ring * BALLOON_BURST) letGo();
    else setSize(now);
  });
  const next = useEffectEvent(() => {
    if (i === BALLOONS - 1) return onEnd(average(points), points.map((p) => percent(p, locale)).join(" · "));
    setI(i + 1);
    setSize(BALLOON_START);
    setStep("ready");
  });
  useEffect(() => {
    if (step !== "shown") return;
    const id = setTimeout(() => next(), 1000);
    return () => clearTimeout(id);
  }, [step]);
  const key = (fn: () => void) => (e: KeyboardEvent) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (!e.repeat) fn();
  };

  const word = burst ? t("Geplatzt!") : last >= 95 ? t("Perfekt!") : last >= 80 ? t("Fast genau!") : size < b.ring ? t("Zu klein") : t("Zu groß");
  const hue = HUES[i % HUES.length], r = size / 2;
  return (
    <div className="space-y-3">
      <p className="text-center text-sm font-semibold text-muted" data-testid="balloon-status" aria-live="polite">
        {t("Ballon {n} von {m}", { n: i + 1, m: BALLOONS })}
      </p>
      <button
        data-testid="balloon-pad"
        data-step={step}
        className="mx-auto block aspect-square w-full max-w-[var(--game-w,100%)] cursor-pointer touch-none select-none rounded-3xl [-webkit-touch-callout:none]"
        style={{ background: "linear-gradient(#bfe3f7, #eaf6fc)" }}
        aria-label={t("Gedrückt halten und loslassen")}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          down();
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onKeyDown={key(down)}
        onKeyUp={key(letGo)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 100 100" className="pointer-events-none h-full w-full">
          <defs>
            <radialGradient id={`balloon-${i}`} cx="35%" cy="28%" r="75%">
              <stop offset="0" stopColor={`hsl(${hue} 95% 82%)`} />
              <stop offset="0.45" stopColor={`hsl(${hue} 80% 60%)`} />
              <stop offset="1" stopColor={`hsl(${hue} 70% 42%)`} />
            </radialGradient>
          </defs>
          <path d={`M50 ${46 + r}q3 ${(54 - r) / 3} 0 ${(54 - r) / 1.6}`} fill="none" stroke="#57534e" strokeWidth={0.6} />
          {burst ? (
            <g stroke={`hsl(${hue} 75% 50%)`} strokeWidth={2} strokeLinecap="round">
              {Array.from({ length: 10 }, (_, k) => {
                const a = (k * Math.PI) / 5, x = Math.cos(a), y = Math.sin(a);
                return <path key={k} d={`M${50 + x * 16} ${46 + y * 16}L${50 + x * (26 + (k % 3) * 5)} ${46 + y * (26 + (k % 3) * 5)}`} />;
              })}
            </g>
          ) : (
            <>
              <path d={`M50 ${45.4 + r}l-2 3h4z`} fill={`hsl(${hue} 70% 42%)`} />
              <circle cx={50} cy={46} r={r} fill={`url(#balloon-${i})`} />
              <ellipse cx={50 - r * 0.36} cy={46 - r * 0.42} rx={r * 0.17} ry={r * 0.25} fill="#fff" opacity={0.5} transform={`rotate(32 ${50 - r * 0.36} ${46 - r * 0.42})`} />
            </>
          )}
          <circle cx={50} cy={46} r={b.ring / 2} fill="none" stroke="#1c1917" strokeWidth={0.9} strokeDasharray="3 2.2" />
        </svg>
      </button>
      <p className="tnum min-h-6 text-center font-semibold" data-testid="balloon-word" aria-live="polite">
        {step === "shown" ? `${word} ${percent(last, locale)}` : <span className="text-sm text-muted">{step === "ready" ? t("Halte gedrückt …") : t("… und lass am Ring los!")}</span>}
      </p>
    </div>
  );
}
