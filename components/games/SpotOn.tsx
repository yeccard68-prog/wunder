"use client";

// Punktlandung: where is the country? Slide over the map – the country under the finger lights up, and a lens shows what
// the finger hides – and let go. Then the right place shows, and how far off it was; the next country comes by itself, or
// with a tap. Eight countries on four sections of the map; the score is how exactly they were hit, on average.
import { memo, useEffect, useEffectEvent, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { average } from "@/lib/games";
import {
  SPOT_ROUNDS, VIEW_NAME, countryName, countryOf, kmTo, loadRegions, ringsOf, roundKm, spotPoints, spotTasks, viewOf, within, type RegionMap, type Ring, type View,
} from "@/lib/games-world";
import { useStore, useT } from "@/lib/store";
import { percent, useKeys, type PlayProps } from "./common";
import { Waiting, useLoaded } from "./later";

const SEA = "color-mix(in oklab, var(--economy) 20%, var(--surface))";
const LAND = "color-mix(in oklab, var(--earth) 26%, var(--surface))";
const LENS = 116; // pixels across
const ZOOM = 2.4;
type Shape = { iso: string; path: string; rings: Ring[]; box: [number, number, number, number] };

export default function SpotOn(props: PlayProps) {
  const { got, failed, retry } = useLoaded(loadRegions);
  return got ? <Landing {...props} map={got} /> : <Waiting failed={failed} onRetry={retry} />;
}

/** The section of the map that is shown; drawn once per section, however often the finger moves. */
const Section = memo(function Section({ id, shapes, land, k }: { id: string; shapes: Shape[]; land: string; k: number }) {
  return (
    <g id={id} transform={`scale(${k} 1)`} strokeWidth={0.8} strokeLinejoin="round" style={{ stroke: "var(--surface)" }}>
      <path d={land} vectorEffect="non-scaling-stroke" style={{ fill: "var(--line)" }} />
      {shapes.map((s) => <path key={s.iso} d={s.path} vectorEffect="non-scaling-stroke" style={{ fill: LAND }} />)}
    </g>
  );
});
const square = (v: View) => `${v.x} ${v.y} ${v.size} ${v.size}`;

function Landing({ level, seed, onEnd, map }: PlayProps & { map: RegionMap }) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const id = useId();
  const tasks = useMemo(() => spotTasks(level, seed), [level, seed]);
  const all = useMemo<Shape[]>(() => Object.entries(map.shapes).map(([iso, path]) => {
    const rings = ringsOf(path), xs = rings.flatMap((r) => r.map(([x]) => x)), ys = rings.flatMap((r) => r.map(([, y]) => y));
    return { iso, path, rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  }), [map]);
  const [i, setI] = useState(0);
  const [at, setAt] = useState<[number, number] | null>(null); // where the finger is, from 0 to 1 across the map
  const [touch, setTouch] = useState(false); // a finger is on it: it hides the spot, so the lens shows it
  const [shown, setShown] = useState(false); // let go: the right place is on the map
  const [points, setPoints] = useState<number[]>([]);
  const pad = useRef<HTMLDivElement>(null);
  const pressed = useRef(false); // finger or button went down on the map in this round
  const landed = useRef(0); // when it was let go
  const task = tasks[i], v = useMemo(() => viewOf(task.view), [task.view]);
  const shapes = useMemo(() => all.filter(({ box: [x0, y0, x1, y1] }) => x1 * v.k > v.x && x0 * v.k < v.x + v.size && y1 > v.y && y0 < v.y + v.size), [all, v]);
  const target = all.find((s) => s.iso === task.country.iso)!;
  const place = (p: [number, number]): [number, number] => [(v.x + p[0] * v.size) / v.k, v.y + p[1] * v.size]; // in the units of the map file
  const over = at ? shapes.find((s) => within(s.rings, ...place(at))) : undefined;
  const km = at && shown ? kmTo(target.rings, ...place(at)) : 0;

  const spot = (e: PointerEvent): [number, number] => {
    const box = pad.current!.getBoundingClientRect(), inside = (n: number) => Math.min(1, Math.max(0, n));
    return [inside((e.clientX - box.left) / box.width), inside((e.clientY - box.top) / box.height)];
  };
  const land = (p: [number, number]) => {
    if (shown) return;
    landed.current = performance.now();
    setAt(p);
    setTouch(false);
    setPoints([...points, spotPoints(kmTo(target.rings, ...place(p)), v)]);
    setShown(true);
  };
  const advance = () => {
    if (i === SPOT_ROUNDS - 1) return onEnd(average(points), points.map((p) => percent(p, locale)).join(" · "));
    setI(i + 1);
    setAt(null);
    setShown(false);
  };
  const skip = () => { if (performance.now() - landed.current > 400) advance(); }; // not with the tap that landed
  useKeys((key) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key] ?? [0, 0];
    if (key === "Enter" && shown) return skip(), true;
    if (shown || (!dx && !dy && !(key === "Enter" && at))) return false;
    if (key === "Enter") land(at!);
    else setAt([Math.min(1, Math.max(0, (at?.[0] ?? 0.5) + dx * 0.02)), Math.min(1, Math.max(0, (at?.[1] ?? 0.5) + dy * 0.02))]);
    return true;
  });
  const next = useEffectEvent(advance);
  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => next(), km === 0 ? 1500 : 2600);
    return () => clearTimeout(id);
  }, [shown, km]);

  const name = countryName(task.country, locale), last = points[points.length - 1], other = shown && km > 0 && over && countryOf(over.iso);
  // what the map says: how to do it before the first landing, then how far off it was – at the end away from the right country
  const word = !shown ? (i === 0 && !at ? t("Fahr über die Karte und lass los.") : "")
    : km === 0 ? t("Punktlandung!")
    : `${other ? `${t("Das ist {land}.", { land: countryName(other, locale) })} ` : ""}${t("Rund {n} km daneben", { n: roundKm(km).toLocaleString(locale) })} · ${percent(last, locale)}`;
  const low = (target.box[1] + target.box[3]) / 2 > v.y + v.size / 2;
  const lens = touch && at && !shown ? [v.x + at[0] * v.size, v.y + at[1] * v.size] : null, reach = pad.current ? (v.size * LENS) / 2 / ZOOM / pad.current.clientWidth : 0;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between text-sm font-semibold text-muted">
        <p data-testid="spot-status">{t("Land {n} von {m}", { n: i + 1, m: SPOT_ROUNDS })}</p>
        <p>{t(VIEW_NAME[task.view])}</p>
      </div>
      <h2 key={i} className={`pop flex h-8 items-center justify-center whitespace-nowrap font-display font-semibold ${name.length > 22 ? "text-lg" : "text-2xl"}`} data-testid="spot-country" aria-live="polite">{name}</h2>
      <p className="sr-only" aria-live="polite">{shown ? word : ""}</p>
      {/* the name above it takes room as well: that much smaller than the other square fields */}
      <div ref={pad} className="relative mx-auto aspect-square w-full max-w-[calc(var(--game-w,100%)-2.75rem)]">
        <div
          data-testid="spot-map"
          className="h-full w-full cursor-crosshair touch-none select-none overflow-hidden rounded-3xl [-webkit-touch-callout:none]"
          style={{ background: SEA }}
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            if (shown) return skip();
            pressed.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            setTouch(e.pointerType !== "mouse");
            setAt(spot(e));
          }}
          onPointerMove={(e) => { if (!shown && (e.pointerType === "mouse" || touch)) setAt(spot(e)); }}
          onPointerUp={(e) => {
            if (!pressed.current || (e.pointerType === "mouse" && e.button !== 0)) return;
            pressed.current = false;
            land(spot(e));
          }}
          onPointerCancel={() => {
            pressed.current = false;
            setTouch(false);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <svg viewBox={square(v)} className="block h-full w-full" aria-hidden>
            <Section id={id} shapes={shapes} land={map.land} k={v.k} />
            <g transform={`scale(${v.k} 1)`}>
              {over && <path d={over.path} style={{ fill: shown && km > 0 ? "color-mix(in oklab, var(--bad) 55%, var(--surface))" : shown ? "var(--good)" : "var(--accent)" }} data-testid="spot-over" data-iso={over.iso} />}
              {shown && km > 0 && <path d={target.path} style={{ fill: "var(--good)" }} />}
            </g>
            {shown && at && <circle cx={v.x + at[0] * v.size} cy={v.y + at[1] * v.size} r={v.size * 0.016} strokeWidth={v.size * 0.008} style={{ fill: "var(--ink)", stroke: "var(--surface)" }} />}
          </svg>
        </div>
        {lens && at && (
          <div
            className="pointer-events-none absolute overflow-hidden rounded-full border-4 border-surface shadow-lg"
            style={{ width: LENS, height: LENS, background: SEA, left: `clamp(0px, calc(${at[0] * 100}% - ${LENS / 2}px), calc(100% - ${LENS}px))`, top: `calc(${at[1] * 100}% ${at[1] > 0.42 ? `- ${LENS + 44}px` : "+ 44px"})` }}
            data-testid="spot-lens"
          >
            <svg viewBox={`${lens[0] - reach} ${lens[1] - reach} ${2 * reach} ${2 * reach}`} className="h-full w-full" aria-hidden>
              <use href={`#${id}`} />
              {over && <g transform={`scale(${v.k} 1)`}><path d={over.path} style={{ fill: "var(--accent)" }} /></g>}
              <circle cx={lens[0]} cy={lens[1]} r={reach * 0.07} strokeWidth={reach * 0.05} style={{ fill: "none", stroke: "var(--ink)" }} />
            </svg>
          </div>
        )}
        <div className={`pointer-events-none absolute inset-x-3 flex justify-center ${shown && low ? "top-3" : "bottom-3"}`}>
          <p className={`tnum text-balance text-center text-sm font-semibold leading-tight ${word ? "pop rounded-2xl bg-surface/95 px-3.5 py-2 shadow-md" : ""}`} key={`${i}-${shown}`} data-testid="spot-word">{word}</p>
        </div>
      </div>
    </div>
  );
}
