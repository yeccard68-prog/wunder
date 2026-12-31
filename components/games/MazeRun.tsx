"use client";

// Irrgarten: draw a line from the dot to the flag, through three mazes, each bigger than the one before. The line
// follows the finger through the open ways and goes back when the finger does; the clock runs through all three.
import { useMemo, useRef, useState, type PointerEvent } from "react";
import { makeMaze, mazeFollow, mazeOpen, mazeSizes } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { useKeys, useStopwatch, type PlayProps } from "./common";

const EDGE = 0.15; // room around the maze for its outer wall, in squares

export default function MazeRun({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const mazes = useMemo(() => mazeSizes(level).map((n, i) => makeMaze(n, `${seed}-${i}`, i)), [level, seed]);
  const [at, setAt] = useState(0);
  const [line, setLine] = useState([mazes[0].start]);
  const path = useRef(line); // the same line, up to date also between two moves of the finger that come in one go
  const drawing = useRef(false);
  const laps = useRef<number[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const [now, elapsed] = useStopwatch();
  const m = mazes[at], n = m.n;
  const seconds = (ms: number) => (ms / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const show = (next: number[]) => {
    path.current = next;
    setLine(next);
  };
  const go = (to: number) => {
    show(mazeFollow(m, path.current, to));
    if (path.current[path.current.length - 1] !== m.goal) return;
    drawing.current = false; // the next maze starts with a new touch
    const ms = Math.round(elapsed());
    laps.current.push(ms - laps.current.reduce((a, b) => a + b, 0));
    if (at === mazes.length - 1) return onEnd(ms, `${laps.current.map(seconds).join(" · ")} s`);
    setAt(at + 1);
    show([mazes[at + 1].start]);
  };
  const follow = (e: PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const scale = (n + 2 * EDGE) / box.width, square = (px: number) => Math.min(n - 1, Math.max(0, Math.floor(px * scale - EDGE)));
    const between = e.nativeEvent.getCoalescedEvents?.() ?? []; // a quick finger: also the places between two frames
    for (const p of between.length ? between : [e.nativeEvent]) {
      if (!drawing.current) return;
      go(square(p.clientY - box.top) * n + square(p.clientX - box.left));
    }
  };
  useKeys((key) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[key];
    if (step === undefined) return false;
    const head = path.current[path.current.length - 1];
    if (mazeOpen(m, head, head + step)) go(head + step);
    return true;
  });

  const walls = m.open.map((o, c) => {
    const x = c % n, y = Math.floor(c / n);
    return (x < n - 1 && !(o & 1) ? `M${x + 1} ${y}v1` : "") + (y < n - 1 && !(o & 2) ? `M${x} ${y + 1}h1` : "");
  }).join("");
  const mid = (c: number) => ({ x: (c % n) + 0.5, y: Math.floor(c / n) + 0.5 });
  const start = mid(m.start), goal = mid(m.goal), head = mid(line[line.length - 1]);
  return (
    <div className="touch-none select-none space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-muted" data-testid="maze-status" aria-live="polite">{t("Irrgarten {n} von {m}", { n: at + 1, m: mazes.length })}</p>
        <p className="tnum text-sm font-semibold" aria-hidden>{seconds(now)} s</p>
      </div>
      <svg
        key={at}
        ref={svg}
        data-testid="maze"
        role="img"
        aria-label={t("Irrgarten: mit den Pfeiltasten geht es auch")}
        viewBox={`${-EDGE} ${-EDGE} ${n + 2 * EDGE} ${n + 2 * EDGE}`}
        className="rise mx-auto block aspect-square w-full max-w-[var(--game-w,100%)] cursor-pointer"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          follow(e);
        }}
        onPointerMove={follow}
        onPointerUp={() => { drawing.current = false; }}
        onPointerCancel={() => { drawing.current = false; }}
      >
        <rect x={0} y={0} width={n} height={n} rx={0.25} fill="var(--surface)" stroke="var(--ink)" strokeWidth={0.1} />
        <path d={walls} fill="none" stroke="var(--ink)" strokeWidth={0.1} strokeLinecap="round" />
        <circle cx={start.x} cy={start.y} r={0.2} fill="var(--muted)" />
        <g transform={`translate(${goal.x - 0.5} ${goal.y - 0.5})`}>
          <path d="M.33 .82V.18" stroke="var(--ink)" strokeWidth={0.08} strokeLinecap="round" />
          <path d="M.36 .18L.8 .34L.36 .52Z" fill="var(--accent)" />
        </g>
        <polyline
          points={line.map((c) => `${mid(c).x},${mid(c).y}`).join(" ")}
          fill="none" stroke="var(--history)" strokeWidth={0.3} strokeLinecap="round" strokeLinejoin="round"
        />
        <circle cx={head.x} cy={head.y} r={0.3} fill="var(--history)" stroke="var(--surface)" strokeWidth={0.08} />
      </svg>
      <p className="text-center text-sm text-muted">{t("Zieh die Linie mit dem Finger bis zur Flagge.")}</p>
    </div>
  );
}
