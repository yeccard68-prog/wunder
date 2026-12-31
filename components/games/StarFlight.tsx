"use client";

// Sternenflug: steer the rocket left and right – catch the stars, keep clear of the rocks. 30 seconds. Drawn on a
// canvas, because a dozen things move in every frame. The finger may rest anywhere on the game, also below the field.
import { useMemo, useRef, useState, type PointerEvent } from "react";
import { GAME_SECONDS, SHIP_Y, flightHits, flightThings, flightY, tally, type FlightThing } from "@/lib/games";
import { rng } from "@/lib/gamification";
import { useT } from "@/lib/store";
import { TimeBar, useCountdown, useFrames, useKeys, type PlayProps } from "./common";

interface Puff {
  x: number;
  y: number;
  at: number;
  star: boolean;
}
const inside = (x: number) => Math.min(94, Math.max(6, x));

export default function StarFlight({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const things = useMemo(() => flightThings(level, seed), [level, seed]);
  const sky = useMemo(() => {
    const r = rng(`himmel-${seed}`);
    return Array.from({ length: 45 }, () => ({ x: r() * 100, y: r() * 100, size: 0.3 + r() * 0.9 }));
  }, [seed]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const aim = useRef(50); // where the finger wants the rocket …
  const ship = useRef(50); // … and where it is, both in percent
  const last = useRef(0);
  const met = useRef(new Set<number>());
  const puffs = useRef<Puff[]>([]);
  const [stars, setStars] = useState(0);
  const [bumps, setBumps] = useState(0);
  const total = GAME_SECONDS * 1000;
  const left = useCountdown(total, () => onEnd(tally(stars, bumps), t("Sterne: {a} · Zusammenstöße: {b}", { a: stars, b: bumps })));

  const steer = (e: PointerEvent) => {
    const box = canvas.current?.getBoundingClientRect();
    if (box) aim.current = inside(((e.clientX - box.left) / box.width) * 100);
  };
  useKeys((key) => {
    if (key !== "ArrowLeft" && key !== "ArrowRight") return false;
    aim.current = inside(aim.current + (key === "ArrowLeft" ? -14 : 14));
    return true;
  });
  useFrames((ms) => {
    const c = canvas.current, g = c?.getContext("2d");
    if (!c || !g) return;
    const px = Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (c.width !== px) c.width = c.height = px;
    ship.current += (aim.current - ship.current) * (1 - Math.exp(-(ms - last.current) / 40)); // glides after the finger
    last.current = ms;
    for (const o of things) {
      if (met.current.has(o.id) || !flightHits(o, ms, ship.current)) continue;
      met.current.add(o.id);
      puffs.current.push({ x: o.x, y: flightY(o, ms), at: ms, star: o.kind === "star" });
      if (o.kind === "star") setStars((n) => n + 1);
      else setBumps((n) => n + 1);
    }
    g.setTransform(px / 100, 0, 0, px / 100, 0, 0); // from here on in percent of the field
    drawSky(g, sky, ms);
    for (const o of things) if (!met.current.has(o.id) && ms > o.at && ms < o.at + o.fall) drawThing(g, o, ms);
    drawRocket(g, ship.current, aim.current, ms, puffs.current.some((p) => !p.star && ms - p.at < 600));
    drawPuffs(g, puffs.current, ms);
  });

  return (
    <div className="touch-none select-none space-y-4" onPointerDown={steer} onPointerMove={steer}>
      <TimeBar left={left} total={total} color="var(--economy)" />
      <canvas
        ref={canvas}
        data-testid="flight-field"
        role="img"
        aria-label={t("Rakete zwischen Sternen und Felsbrocken")}
        className="mx-auto block aspect-square w-full max-w-[var(--game-w,100%)] rounded-3xl"
        style={{ background: "#0b1026" }}
      />
      <p className="tnum text-center text-sm font-semibold">{t("Sterne: {a} · Zusammenstöße: {b}", { a: stars, b: bumps })}</p>
    </div>
  );
}

type Pen = CanvasRenderingContext2D;
const dot = (g: Pen, x: number, y: number, r: number) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
const shape = (g: Pen, points: number[][]) => {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
};

function drawSky(g: Pen, sky: { x: number; y: number; size: number }[], ms: number) {
  const night = g.createLinearGradient(0, 0, 0, 100);
  night.addColorStop(0, "#0b1026");
  night.addColorStop(1, "#22306a");
  g.fillStyle = night;
  g.fillRect(0, 0, 100, 100);
  g.fillStyle = "#fff";
  for (const s of sky) {
    g.globalAlpha = 0.2 + s.size * 0.35;
    dot(g, s.x, (s.y + (ms / 1000) * 10 * s.size) % 100, s.size * 0.45); // the near ones pass faster: it looks like flying
  }
  g.globalAlpha = 1;
}

function drawThing(g: Pen, o: FlightThing, ms: number) {
  g.save();
  g.translate(o.x, flightY(o, ms));
  if (o.kind === "star") {
    g.fillStyle = "rgba(253, 224, 71, 0.2)";
    dot(g, 0, 0, 7.5);
    g.rotate(Math.sin(ms / 300 + o.id) * 0.3);
    g.fillStyle = "#fde047";
    shape(g, Array.from({ length: 10 }, (_, k) => {
      const a = (k * Math.PI) / 5 - Math.PI / 2, r = k % 2 ? 2.2 : 5;
      return [Math.cos(a) * r, Math.sin(a) * r];
    }));
  } else {
    g.rotate(ms / 900 + o.id);
    g.fillStyle = "#a8a29e";
    shape(g, Array.from({ length: 9 }, (_, k) => {
      const a = (k * Math.PI * 2) / 9, r = 4.6 + 1.3 * Math.abs(Math.sin(o.id * 7.3 + k * 2.1)); // every rock has its own shape
      return [Math.cos(a) * r, Math.sin(a) * r];
    }));
    g.fillStyle = "#78716c";
    dot(g, -1.4, -1.2, 1.3);
    dot(g, 1.8, 1, 0.9);
    dot(g, -0.6, 2.4, 0.7);
  }
  g.restore();
}

function drawRocket(g: Pen, x: number, aim: number, ms: number, bumped: boolean) {
  g.save();
  g.translate(x, SHIP_Y);
  g.rotate(Math.max(-0.4, Math.min(0.4, (aim - x) * 0.015))); // leans into the curve
  if (bumped) g.globalAlpha = 0.45 + 0.4 * Math.abs(Math.sin(ms / 45));
  g.fillStyle = "#fb923c";
  shape(g, [[-1.8, 5], [0, 11 + 2 * Math.sin(ms / 45)], [1.8, 5]]);
  g.fillStyle = "#f87171";
  shape(g, [[-2.4, 0.5], [-5.4, 6], [-2, 5]]);
  shape(g, [[2.4, 0.5], [5.4, 6], [2, 5]]);
  g.fillStyle = "#f5f5f4";
  g.beginPath();
  g.moveTo(0, -8);
  g.bezierCurveTo(4, -4, 3.4, 2, 2.3, 5.4);
  g.lineTo(-2.3, 5.4);
  g.bezierCurveTo(-3.4, 2, -4, -4, 0, -8);
  g.fill();
  g.fillStyle = "#38bdf8";
  dot(g, 0, -1.4, 1.5);
  g.restore();
}

function drawPuffs(g: Pen, puffs: Puff[], ms: number) {
  g.lineWidth = 1.3;
  for (const p of puffs) {
    const age = (ms - p.at) / 450;
    if (age > 1) continue;
    g.globalAlpha = 1 - age;
    g.strokeStyle = p.star ? "#fde047" : "#f87171";
    g.beginPath();
    g.arc(p.x, p.y, 4 + age * 9, 0, Math.PI * 2);
    g.stroke();
  }
  g.globalAlpha = 1;
}
