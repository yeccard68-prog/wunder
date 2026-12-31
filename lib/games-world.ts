// The two minigames about countries: Flaggenparade (which flag is it?) and Punktlandung (where on the map is it?). Their
// rules as pure functions, apart from lib/games.ts because of the country list, which only these games load. The list and
// the map (public/map/regions.json) come from scripts/build-game-map.mjs.
import rows from "./game-countries.json";
import { rng } from "./gamification";
import type { Level } from "./games";

export type ViewId = "E" | "F" | "A" | "S" | "N";
export interface Country {
  iso: string;
  de: string;
  en: string;
  flag: string; // the picture /img/gen/wd-flag-<flag>.webp, "" if there is none
  part: ViewId | "O"; // Europe, Africa, Asia, South, North America, Oceania
  known: number; // 1 = known to most, 2 = to many, 3 = to few
  view: ViewId | ""; // the section of the map it is asked on; "" = not asked (too small there, or its place is disputed)
}
export const COUNTRIES: Country[] = (rows as (string | number)[][]).map(([iso, de, en, flag, part, known, view]) => ({ iso, de, en, flag: flag || "", part, known, view: view || "" }) as Country);
export const countryName = (c: Country, locale: string) => (locale === "de" ? c.de : c.en);
export const countryOf = (iso: string) => COUNTRIES.find((c) => c.iso === iso);

function drawn<T>(list: T[], r: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- Flaggenparade ----------
export const flagUrl = (c: Country) => `/img/gen/wd-flag-${c.flag}.webp`;
/** Flags that can't be told apart fairly at this size (Indonesia and Monaco, Romania and Chad …): never shown together. */
export const ALIKE = [
  "ID MC PL", "RO TD MD AD", "NL LU PY", "SI SK", "AU NZ", "HN SV NI AR", "SN ML GN CM", "IE CI", "IN NE", "VE EC CO", "EG IQ YE", "QA BH", "AT LV", "HU TJ", "IT MX",
  "TR TN", "US LR", "CR TH", "LI HT",
].map((s) => s.split(" "));
export const alike = (a: Country, b: Country) => ALIKE.some((g) => g.includes(a.iso) && g.includes(b.iso));
/** All flags but Afghanistan's: which one is meant depends on who is asked. */
export const FLAGS = COUNTRIES.filter((c) => c.flag && c.iso !== "AF");

export interface FlagRound {
  answer: Country;
  options: Country[]; // four, the answer among them
}
/** Countries by how well they are known: the youngest only meet the well-known ones; from ten the others come later in
 * the run. Up to nine the wrong flags are drawn from everywhere, from ten they come from the same part of the world. */
export function flagRounds(level: Level, seed: string, n = 40): FlagRound[] {
  const r = rng(`flaggen-${seed}`), most = [1, 2, 3][level];
  const by = [1, 2, 3].map((k) => drawn(FLAGS.filter((c) => c.known === k), r));
  const order = level === 0 ? by[0] : [...by[0].slice(0, 6), ...drawn([...by[0].slice(6, 14), ...by[1].slice(0, 10)], r), ...drawn([...by[1].slice(10), ...(most === 3 ? by[2] : [])], r)];
  return order.slice(0, n).map((answer) => {
    const pool = FLAGS.filter((c) => c !== answer && !alike(c, answer) && c.known <= Math.max(answer.known, level === 0 ? 1 : 2));
    const near = level === 0 ? [] : drawn(pool.filter((c) => c.part === answer.part), r), rest = drawn(pool.filter((c) => !near.includes(c)), r);
    return { answer, options: drawn([answer, ...[...near, ...rest].slice(0, 3)], r) };
  });
}

// ---------- Punktlandung ----------
/** West, south, east, north of each section of the map – the same as in scripts/build-game-map.mjs. */
export const VIEWS: Record<ViewId, [number, number, number, number]> = { E: [-11, 34, 42, 71.2], F: [-19, -36, 53, 38], A: [27, -11, 146, 55], S: [-83, -56, -33, 13.5], N: [-118, 6, -59, 33] };
export const VIEW_NAME: Record<ViewId, string> = { E: "Europa", F: "Afrika", A: "Asien", S: "Südamerika", N: "Mittelamerika" };
const UNIT = 50; // the map file counts in 1/50 degree, x from 180° West, y from 90° North
const KM = 111.2; // one degree of latitude

export interface View {
  k: number; // east–west is squeezed by this much, as the meridians draw together away from the equator
  x: number; // the square of the section, x already squeezed
  y: number;
  size: number;
  km: number; // how many kilometres it is high
}
export function viewOf(id: ViewId): View {
  const [w, s, e, n] = VIEWS[id], mid = (s + n) / 2, k = Math.cos((mid * Math.PI) / 180);
  const size = Math.max((e - w) * UNIT * k, (n - s) * UNIT) * 1.02;
  return { k, x: ((w + e) / 2 + 180) * UNIT * k - size / 2, y: (90 - mid) * UNIT - size / 2, size, km: (size / UNIT) * KM };
}

export type Ring = [number, number][];
/** A path of the map file ("M9120 2210l3-2 5 1z…") as rings of points. */
export function ringsOf(path: string): Ring[] {
  return path.split("M").filter(Boolean).map((part) => {
    const n = part.match(/-?\d+/g)!.map(Number);
    let [x, y] = n;
    const ring: Ring = [[x, y]];
    for (let i = 2; i < n.length; i += 2) ring.push([(x += n[i]), (y += n[i + 1])]);
    return ring;
  });
}
/** Whether a place lies in a country. Counted over all its rings, so that a hole (Lesotho in South Africa) is outside. */
export function within(rings: Ring[], x: number, y: number): boolean {
  let hit = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], [bx, by] = r[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
    }
  return hit;
}
/** Kilometres from a place to the nearest edge of a country, 0 inside it. */
export function kmTo(rings: Ring[], x: number, y: number): number {
  if (within(rings, x, y)) return 0;
  const k = Math.cos(((90 - y / UNIT) * Math.PI) / 180);
  let best = Infinity, at: [number, number] = [x, y];
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j], dx = (r[i][0] - ax) * k, dy = r[i][1] - ay, px = (x - ax) * k, py = y - ay;
      const f = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy || 1))), d = (px - f * dx) ** 2 + (py - f * dy) ** 2;
      if (d < best) [best, at] = [d, [ax + (f * dx) / k, ay + f * dy]];
    }
  const rad = Math.PI / 180, lat1 = (90 - y / UNIT) * rad, lat2 = (90 - at[1] / UNIT) * rad, dLon = ((x - at[0]) / UNIT) * rad;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2));
}
/** Inside the country 100; beside it at most 80, less the further off, 0 from a third of the section's height. */
export const spotPoints = (km: number, view: View) => (km === 0 ? 100 : Math.max(0, Math.round(80 * (1 - km / (view.km / 3)))));
/** A distance as one would say it: 40, 350, 1,200. */
export const roundKm = (km: number) => (km < 100 ? Math.max(10, Math.round(km / 10) * 10) : km < 1000 ? Math.round(km / 50) * 50 : Math.round(km / 100) * 100);

export const SPOT_ROUNDS = 8;
export interface SpotTask {
  country: Country;
  view: ViewId;
}
/** Eight countries on four sections of the map, two each, the better known one first (up to nine years: all in Europe). */
export function spotTasks(level: Level, seed: string): SpotTask[] {
  const r = rng(`karte-${seed}`);
  const from = (view: ViewId, known: number[]) => drawn(COUNTRIES.filter((c) => c.view === view && known.includes(c.known)), r);
  if (level === 0) return from("E", [1]).slice(0, SPOT_ROUNDS).map((country) => ({ country, view: "E" }));
  const views: ViewId[] = drawn(["E", ...drawn<ViewId>(["F", "A", "S", "N"], r).slice(0, 3)], r), hard = level === 2 ? views.filter((v) => v !== "E")[Math.floor(r() * 3)] : null; // in Europe there is none that few people know
  return views.flatMap((view) => {
    const first = from(view, [1])[0], second = from(view, view === hard ? [3] : [2]).find((c) => c !== first)!;
    return [first, second].map((country) => ({ country, view }));
  });
}

export interface RegionMap {
  shapes: Record<string, string>; // ISO code → path
  land: string; // all other land, without a name
}
let map: Promise<RegionMap> | null = null;
/** The map file (~90 KB, half of it on the wire) is loaded once, when the first round of the game starts. */
export const loadRegions = () =>
  (map ??= fetch("/map/regions.json").then((res) => (res.ok ? (res.json() as Promise<RegionMap>) : Promise.reject(new Error(`map ${res.status}`)))).catch((e) => {
    map = null; // try again next time
    throw e;
  }));
