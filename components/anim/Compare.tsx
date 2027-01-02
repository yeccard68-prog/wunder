// Size comparisons (lib/compare.ts), rebuilt 2.1.2027 (hints #38, #39, #42): first a guess with everything drawn equally
// large, then each thing takes its true size, the smallest first, and at the end they meet: countries lie on top of each
// other, the lowest mountain is stacked up against the tallest, the smallest planet lines up across the largest.
// labels: 0–3 names, 4–7 values as text, 8 how many times the smallest goes into the largest ("11,5 ×").
// Step 0 asks, steps 1–4 reveal one thing each (smallest first), step 5 is the finale.
import { useEffect, useId, useState, type ReactNode } from "react";

export interface CompareData { shape: "square" | "peak" | "disc"; values: number[]; isos?: string[] }
interface Props { step: number; p: number; t: number; labels: string[]; compare?: CompareData }

const COLORS = ["#5b9bf5", "#f0604f", "#4fc28b", "#c58cf2"], DARK = ["#2f62ad", "#a83528", "#27805a", "#8350b3"];
const INK = "#f4f1ea", DIM = "#8c8780", LINE = "#3a3733", YELLOW = "#ffd24a", BG = "#11100e";
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (p: number) => p * p * (3 - 2 * p);
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

const Label = ({ x, y, children, size = 12, color = INK, bold, anchor = "middle", opacity }: { x: number; y: number; children: ReactNode; size?: number; color?: string; bold?: boolean; anchor?: "start" | "middle" | "end"; opacity?: number }) => (
  <text x={x} y={y} textAnchor={anchor} fill={color} fontSize={size} fontWeight={bold ? 700 : 500} fontFamily="inherit" opacity={opacity}>{children}</text>
);
/** A name in at most two lines of about `width` characters. */
function lines(name: string, width: number): string[] {
  const out: string[] = [];
  for (const w of name.split(" ")) {
    if (out.length && (out[out.length - 1] + " " + w).length <= width) out[out.length - 1] += " " + w;
    else out.push(w);
  }
  return out.length > 2 ? [out[0], out.slice(1).join(" ").slice(0, width - 1) + "…"] : out;
}

/** A name on one line: long ones get smaller letters instead of being cut off. */
const small = (name: string, size: number, chars: number) => Math.max(8, Math.min(size, (size * chars) / name.length));

/** Outlines in kilometres (scripts/build-outlines.mjs); a = the area as drawn. */
type Outlines = Record<string, { w: number; h: number; a: number; d: string }>;
let cache: Promise<Outlines | null> | null = null;
const loadOutlines = () => (cache ??= fetch("/map/outlines.json").then((r) => (r.ok ? r.json() : null)).catch(() => null).then((o) => { if (!o) cache = null; return o; }));

/** Which place in the order of reveal each thing has: the smallest comes first. */
const ranks = (values: number[]) => values.map((v, i) => values.filter((x, j) => x < v || (x === v && j < i)).length);

export default function Compare(props: Props) {
  if (!props.compare) return null;
  return props.compare.shape === "peak" ? <Peaks {...props} compare={props.compare} /> : <Sizes {...props} compare={props.compare} />;
}

// ---------- countries and planets
function Sizes({ step, p, labels, compare }: Props & { compare: CompareData }) {
  const id = useId().replace(/:/g, "");
  const { shape, values, isos } = compare;
  const wants = shape === "square" && !!isos;
  const [outlines, setOutlines] = useState<Outlines | null | undefined>(wants ? undefined : null);
  useEffect(() => {
    if (!wants) return;
    let live = true;
    loadOutlines().then((o) => live && setOutlines(o));
    return () => {
      live = false;
    };
  }, [wants]);
  const n = values.length, rank = ranks(values);
  const top = rank.indexOf(n - 1), low = rank.indexOf(0), end = step >= n + 1;
  // outlines only when all four have one – a square next to a real outline would be misleading
  const real = wants && outlines && isos.every((c) => outlines[c]) ? isos.map((c) => outlines[c]) : null;
  const size = values.map((v, i) => {
    if (real) { const f = Math.sqrt(v / real[i].a); return { w: real[i].w * f, h: real[i].h * f }; }
    const s = shape === "square" ? Math.sqrt(v) : v;
    return { w: s, h: s };
  });
  const fit = (w: number, h: number, list = size) => Math.min(...list.map((s) => Math.min(w / s.w, h / s.h)));
  const unit = values.map((v) => (shape === "disc" ? v : Math.sqrt(v))); // what has to be equal for the guess: area or diameter
  const same = Math.min(...size.map((s, i) => Math.min((132 * unit[i]) / s.w, (112 * unit[i]) / s.h)));
  const scale = fit(150, 124), finale = fit(320, 288);
  const grow = (i: number) => (step > rank[i] + 1 ? 1 : step === rank[i] + 1 ? ease(clamp(p * 1.6)) : 0);
  const meet = end ? ease(clamp(p * 2)) : 0;
  const order = values.map((_, i) => i).sort((a, b) => rank[b] - rank[a]); // the largest at the back
  const k = Math.max(...values) / Math.min(...values);

  /** Thing i around (cx, cy), `s` pixels per unit. */
  const draw = (i: number, cx: number, cy: number, s: number, opacity: number, key?: number) => {
    const w = size[i].w * s, h = size[i].h * s, edge = end && i === top ? YELLOW : BG;
    if (shape === "disc") return (
      <g key={key} opacity={opacity}>
        <circle cx={cx} cy={cy} r={w / 2} fill={`url(#${id}-${i})`} />
      </g>
    );
    return real
      ? <path key={key} d={real[i].d} transform={`translate(${(cx - w / 2).toFixed(2)} ${(cy - h / 2).toFixed(2)}) scale(${(w / real[i].w).toFixed(5)})`} fill={COLORS[i]} fillRule="evenodd" stroke={edge} strokeWidth={end ? 1.5 : 1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" opacity={opacity} />
      : <rect key={key} x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={2} fill={COLORS[i]} stroke={edge} strokeWidth={1} opacity={opacity} />;
  };
  if (wants && outlines === undefined) return null; // the outlines are on their way
  const across = Math.ceil(k - 1e-9); // the last one is cut off at the edge: 2.6 times shows as two and a bit
  return (
    <>
      <defs>
        {COLORS.map((c, i) => <radialGradient key={c} id={`${id}-${i}`} cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#fff" stopOpacity="0.95" /><stop offset="0.25" stopColor={c} /><stop offset="1" stopColor={DARK[i]} /></radialGradient>)}
      </defs>
      {order.map((i) => {
        const cx = i % 2 ? 268 : 92, cy = 78 + Math.floor(i / 2) * 194, g = grow(i);
        const equal = same / unit[i];
        const s = lerp(lerp(equal, scale, g), finale, meet);
        const gone = shape === "disc" && end && i !== top; // planets do not overlap: only the largest stays, the smallest lines up across it
        return draw(i, lerp(cx, 180, meet), lerp(cy, 160, meet), s, gone ? 1 - meet : g > 0 ? 1 : 0.42, i);
      })}
      {/* before the finale: a name under each thing, the value as soon as it has its true size */}
      {!end && values.map((_, i) => {
        const cx = i % 2 ? 268 : 92, y = 160 + Math.floor(i / 2) * 194, g = grow(i);
        return (
          <g key={i}>
            <Label x={cx} y={y} size={small(labels[i], 13, 22)} bold>{labels[i]}</Label>
            {g > 0.6 ? <Label x={cx} y={y + 17} size={12} color={COLORS[i]} bold>{labels[n + i]}</Label> : <Label x={cx} y={y + 18} size={15} bold color={DIM}>?</Label>}
          </g>
        );
      })}
      {end && real && <path d={real[top].d} transform={`translate(${(180 - (size[top].w * finale) / 2).toFixed(2)} ${(160 - (size[top].h * finale) / 2).toFixed(2)}) scale(${((size[top].w * finale) / real[top].w).toFixed(5)})`} fill="none" stroke={YELLOW} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" opacity={ease(clamp((p - 0.5) * 5))} />}
      <clipPath id={`${id}-edge`}><rect x={0} y={0} width={180 + (size[top].w * finale) / 2} height={400} /></clipPath>
      {end && shape === "disc" && <g clipPath={`url(#${id}-edge)`}>{Array.from({ length: across }, (_, j) => {
        const d = size[low].w * finale, on = ease(clamp((p - 0.45) * (across + 2) * 1.9 - j * 0.9));
        return on > 0 ? draw(low, 180 - (size[top].w * finale) / 2 + d * (j + 0.5), 160, finale * on, 1, 10 + j) : null;
      })}</g>}
      {end && (
        <g opacity={ease(clamp((p - 0.35) * 4))}>
          <rect x={268} y={8} width={84} height={30} rx={15} fill={YELLOW} />
          <Label x={310} y={29} size={16} bold color={BG}>{labels[2 * n]}</Label>
          {values.map((_, i) => {
            const x = i % 2 ? 190 : 14, y = 334 + Math.floor(i / 2) * 36;
            return (
              <g key={i}>
                <rect x={x} y={y - 10} width={11} height={11} rx={2.5} fill={COLORS[i]} />
                <Label x={x + 17} y={y} anchor="start" size={small(labels[i], 12, 21)} bold color={i === top ? YELLOW : INK}>{labels[i]}</Label>
                <Label x={x + 17} y={y + 15} anchor="start" size={11} color={INK}>{labels[n + i]}</Label>
              </g>
            );
          })}
        </g>
      )}
    </>
  );
}

// ---------- mountains: ridges as points (−1 … 1 across, 0 … 1 up), so the four do not look alike
const RIDGES: [number, number][][] = [
  [[-1, 0], [-0.78, 0.17], [-0.62, 0.26], [-0.47, 0.5], [-0.34, 0.55], [-0.16, 0.84], [-0.08, 0.86], [0, 1], [0.1, 0.87], [0.2, 0.8], [0.33, 0.55], [0.48, 0.47], [0.66, 0.22], [1, 0]],
  [[-1, 0], [-0.7, 0.24], [-0.52, 0.32], [-0.36, 0.6], [-0.22, 0.72], [-0.1, 0.94], [0, 1], [0.08, 0.9], [0.24, 0.66], [0.38, 0.62], [0.55, 0.36], [0.76, 0.2], [1, 0]],
  [[-1, 0], [-0.8, 0.12], [-0.58, 0.38], [-0.44, 0.42], [-0.25, 0.7], [-0.12, 0.82], [0, 1], [0.13, 0.9], [0.28, 0.72], [0.42, 0.45], [0.6, 0.38], [0.78, 0.14], [1, 0]],
  [[-1, 0], [-0.74, 0.2], [-0.55, 0.45], [-0.4, 0.5], [-0.2, 0.78], [0, 1], [0.06, 0.95], [0.2, 0.74], [0.34, 0.66], [0.5, 0.4], [0.7, 0.27], [1, 0]],
];
const BASE = 326, HIGH = 262, HALF = 47;
const ridge = (i: number, cx: number, h: number, half = HALF, base = BASE) => "M" + RIDGES[i % 4].map(([x, y]) => `${(cx + x * half).toFixed(1)},${(base - y * h).toFixed(1)}`).join("L") + "Z";
/** The side in shadow, right of a crooked line from the summit down. */
const shade = (i: number, cx: number, h: number) => {
  const right = RIDGES[i % 4].filter(([x]) => x >= 0).map(([x, y]) => [cx + x * HALF, BASE - y * h]);
  const down = [[0.08, 0], [-0.04, 0.22], [0.1, 0.42], [0.02, 0.62], [0.07, 0.8]].map(([x, y]) => [cx + x * HALF, BASE - y * h]);
  return "M" + [...right, ...down].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L") + "Z";
};

function Peaks({ step, p, t, labels, compare }: Props & { compare: CompareData }) {
  const id = useId().replace(/:/g, "");
  const { values } = compare;
  const n = values.length, rank = ranks(values), max = Math.max(...values);
  const top = rank.indexOf(n - 1), low = rank.indexOf(0), end = step >= n + 1;
  const grow = (i: number) => (step > rank[i] + 1 ? 1 : step === rank[i] + 1 ? ease(clamp(p * 1.5)) : 0);
  const X = (i: number) => 78 + i * 78, H = (v: number) => (v / max) * HIGH;
  const every = max > 5000 ? 2000 : max > 2400 ? 1000 : max > 1000 ? 500 : 200;
  const grid = Array.from({ length: Math.floor(max / every) }, (_, i) => (i + 1) * every);
  const k = max / values[low], stack = Math.ceil(k - 1e-9); // the last one is cut off at the height of the summit
  const order = values.map((_, i) => i).sort((a, b) => rank[b] - rank[a]);
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d2a3d" /><stop offset="1" stopColor={BG} /></linearGradient>
        {COLORS.map((c, i) => <linearGradient key={c} id={`${id}-${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c} /><stop offset="1" stopColor={DARK[i]} /></linearGradient>)}
      </defs>
      <rect x={0} y={0} width={360} height={BASE} fill={`url(#${id}-sky)`} />
      {grid.map((m) => (
        <g key={m} opacity={0.9}>
          <line x1={34} y1={BASE - H(m)} x2={356} y2={BASE - H(m)} stroke={LINE} strokeWidth={1} strokeDasharray="3 5" />
          <Label x={30} y={BASE - H(m) + 3.5} size={9.5} color={DIM} anchor="end">{m}</Label>
        </g>
      ))}
      {[[60, 76, 30], [250, 48, 38], [170, 112, 26]].map(([x, y, r], i) => <ellipse key={i} cx={((x + t * (3 + i) + 60) % 480) - 60} cy={y} rx={r} ry={r / 4.5} fill="#fff" opacity={0.08} />)}
      {/* not revealed yet: the same hazy outline for everyone */}
      {values.map((_, i) => { const g = grow(i); return g < 1 ? <g key={i} opacity={1 - g}><path d={ridge(i, X(i), 96)} fill={LINE} /><Label x={X(i)} y={BASE - 30} size={24} bold color={DIM}>?</Label></g> : null; })}
      {order.map((i) => {
        const h = H(values[i]) * grow(i);
        if (h < 1) return null;
        const faint = end && i !== top && i !== low ? 0.4 : 1;
        const tip = BASE - h;
        return (
          <g key={i} opacity={faint}>
            <path d={ridge(i, X(i), h)} fill={`url(#${id}-${i})`} stroke={end && i === top ? YELLOW : BG} strokeWidth={end && i === top ? 2 : 1} strokeLinejoin="round" />
            <path d={shade(i, X(i), h)} fill="#000" opacity={0.22} />
            {grow(i) > 0.6 && <Label x={X(i)} y={tip - 9} size={12.5} bold color={end && i === top ? YELLOW : INK}>{labels[n + i]}</Label>}
          </g>
        );
      })}
      {/* the finale: the lowest mountain again and again on top of itself, up the side of the tallest */}
      <clipPath id={`${id}-summit`}><rect x={0} y={BASE - HIGH} width={360} height={HIGH} /></clipPath>
      {end && <g clipPath={`url(#${id}-summit)`}>{Array.from({ length: stack }, (_, j) => {
        const on = ease(clamp((p - 0.15) * (stack + 1) * 1.7 - j)), h = H(values[low]);
        return on > 0 ? <path key={j} d={ridge(low, X(top), h * on, HALF * 0.55, BASE - j * h)} fill={COLORS[low]} fillOpacity={0.85} stroke="#fff" strokeWidth={1.2} strokeLinejoin="round" /> : null;
      })}</g>}
      <line x1={10} y1={BASE} x2={356} y2={BASE} stroke={DIM} strokeWidth={2} />
      {values.map((_, i) => lines(labels[i], 13).map((l, j) => <Label key={`${i}-${j}`} x={X(i)} y={BASE + 20 + j * 14} size={11} bold color={end && i === top ? YELLOW : COLORS[i]}>{l}</Label>))}
      {end && (
        <g opacity={ease(clamp((p - 0.35) * 4))}>
          <rect x={138} y={368} width={84} height={28} rx={14} fill={YELLOW} />
          <Label x={180} y={387} size={15} bold color={BG}>{labels[2 * n]}</Label>
        </g>
      )}
    </>
  );
}
