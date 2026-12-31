"use client";

// Augenmaß: where on the line is the number? Touch the line, slide to the spot, let go. Then the right place shows,
// and how far off it was. Eight numbers; the score is how exactly they were placed, on average.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent } from "react";
import { LINE_ROUNDS, average, linePlace, linePoints, lineTasks, lineText } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { percent, useKeys, type PlayProps } from "./common";

export default function LineSense({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const tasks = useMemo(() => lineTasks(level, seed), [level, seed]);
  const [i, setI] = useState(0);
  const [mark, setMark] = useState<number | null>(null); // where the finger is, from 0 to 1
  const [shown, setShown] = useState(false); // let go: the right place is on the line
  const [points, setPoints] = useState<number[]>([]);
  const line = useRef<HTMLDivElement>(null);
  const sliding = useRef(false);
  const task = tasks[i], place = linePlace(task);

  const spot = (e: PointerEvent) => {
    const box = line.current?.getBoundingClientRect();
    return box ? Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) : 0;
  };
  const set = (at: number) => {
    if (shown) return;
    setMark(at);
    setPoints([...points, linePoints(at - place)]);
    setShown(true);
  };
  useKeys((key) => {
    if (shown) return false;
    if (key === "Enter" && mark !== null) set(mark);
    else if (key === "ArrowLeft" || key === "ArrowRight") setMark(Math.min(1, Math.max(0, (mark ?? 0.5) + (key === "ArrowLeft" ? -0.01 : 0.01))));
    else return false;
    return true;
  });
  const next = useEffectEvent(() => {
    if (i === LINE_ROUNDS - 1) return onEnd(average(points), points.map((p) => percent(p, locale)).join(" · "));
    setI(i + 1);
    setMark(null);
    setShown(false);
  });
  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => next(), 1300);
    return () => clearTimeout(id);
  }, [shown]);

  const last = points[points.length - 1];
  return (
    <div className="space-y-3">
      <p className="text-center text-sm font-semibold text-muted" data-testid="line-status" aria-live="polite">{t("Zahl {n} von {m}", { n: i + 1, m: LINE_ROUNDS })}</p>
      <div
        data-testid="line-pad"
        className="card flex min-h-[var(--game-h,45vh)] cursor-pointer touch-none select-none flex-col items-center justify-evenly px-7 py-4"
        onPointerDown={(e) => {
          if (shown) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          sliding.current = true;
          setMark(spot(e));
        }}
        onPointerMove={(e) => { if (sliding.current) setMark(spot(e)); }}
        onPointerUp={(e) => {
          if (sliding.current) set(spot(e));
          sliding.current = false;
        }}
        onPointerCancel={() => { sliding.current = false; }}
      >
        <p key={i} className="pop tnum font-display text-6xl font-semibold" data-testid="line-number">{lineText(task.value, task, locale)}</p>
        <div className="w-full">
          <div ref={line} className="relative h-20">
            <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink" />
            <span className="absolute left-0 top-1/2 h-7 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" />
            <span className="absolute right-0 top-1/2 h-7 w-1 -translate-y-1/2 translate-x-1/2 rounded-full bg-ink" />
            {mark !== null && (
              <span className="absolute top-0 h-20 w-0" style={{ left: `${mark * 100}%` }} data-testid="line-mark">
                <span className="absolute left-0 top-1 h-[4.5rem] w-1 -translate-x-1/2 rounded-full" style={{ background: "var(--accent)" }} />
                <span className="absolute left-0 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-surface" style={{ background: "var(--accent)" }} />
              </span>
            )}
            {shown && (
              <span className="pop absolute top-1/2 h-0 w-0" style={{ left: `${place * 100}%` }}>
                <span className="absolute left-0 top-0 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[4px] border-[3px] border-surface" style={{ background: "var(--good)" }} />
              </span>
            )}
          </div>
          <div className="tnum flex justify-between font-semibold" data-testid="line-ends">
            <span className="w-0 whitespace-nowrap"><span className="inline-block -translate-x-1/2">{lineText(task.from, task, locale)}</span></span>
            <span className="w-0 whitespace-nowrap"><span className="inline-block -translate-x-1/2">{lineText(task.to, task, locale)}</span></span>
          </div>
        </div>
        <p className="tnum min-h-6 text-center font-semibold" data-testid="line-word" aria-live="polite">
          {shown ? `${last >= 95 ? t("Perfekt!") : last >= 80 ? t("Fast genau!") : last >= 40 ? t("Knapp daneben") : t("Weit daneben")} ${percent(last, locale)}` : <span className="text-sm text-muted">{t("Tippe auf die Linie, schieb, lass los.")}</span>}
        </p>
      </div>
    </div>
  );
}
