// Minispiele (app/games): short games of speed, skill and memory, each over in under a minute. The rules live here as
// pure functions – rounds, scores, the game of the day, best results – so they are tested without a browser
// (tests/games.test.ts); the screens are in components/games. Results stay on this device (UserState.games).
import { dayNumber, turn } from "./rotation";
import { rng } from "./gamification";
import { freshFirst, lastSeen } from "./seen";
import type { AgeBand, UserState } from "./types";

export type GameId =
  | "blitzstart" | "zahlenjagd" | "farbfalle" | "gluehwuermchen" | "merkfeld" | "sortierblitz"
  | "sternenflug" | "irrgarten" | "ausreisser" | "pfeilwirbel" | "ballonpuste" | "zeitgefuehl" | "doppelgaenger" | "augenmass"
  | "flaggenparade" | "punktlandung" | "zeitreise" | "drehwurm" | "taktgefuehl" | "wortsalat";
/** 0 = 6–9 years, 1 = 10–12, 2 = from 13: bigger grids, shorter glow, harder rules. The same bands as lib/exercises.ts,
 * repeated here so that the games page does not load the exercise pools. */
export type Level = 0 | 1 | 2;
export const levelOf = (band: AgeBand | null): Level => (band === "6-9" ? 0 : band === "10-12" ? 1 : 2);

/** What it is mostly about; the overview (app/games) lists the games under these headings. */
export const GROUPS = [["fast", "Schnelle Finger"], ["feel", "Feines Gespür"], ["mind", "Kluger Kopf"], ["know", "Gut gewusst"]] as const;

export interface Game {
  id: GameId;
  group: (typeof GROUPS)[number][0];
  name: string; // German texts, shown through t()
  skill: string; // what it trains
  goal: string; // the rule in a sentence or two
  /** "ms" and "s": a time in milliseconds, lower is better ("s" is shown in seconds); "points": higher is better */
  unit: "ms" | "s" | "points";
  /** for points: how a result reads, singular and plural */
  count?: [string, string];
  color: string;
  from?: Level; // only from this level on
}

export const GAME_SECONDS = 30; // the timed games: Farbfalle, Glühwürmchen, Sortierblitz, Sternenflug, Ausreißer, Pfeilwirbel, Flaggenparade, Drehwurm

export const GAMES: Game[] = [
  { id: "blitzstart", group: "fast", name: "Blitzstart", skill: "Reaktion", goal: "Warte, bis das Feld „Jetzt!“ zeigt – dann tippe so schnell du kannst. Fünf Versuche.", unit: "ms", color: "var(--accent)" },
  { id: "zahlenjagd", group: "fast", name: "Zahlenjagd", skill: "Tempo", goal: "Tippe die Zahlen der Reihe nach an, von 1 bis zur letzten. Jeder falsche Tipp kostet eine Sekunde.", unit: "s", color: "var(--tech)" },
  { id: "farbfalle", group: "fast", name: "Farbfalle", skill: "Konzentration", goal: "Tippe die Farbe, in der das Wort geschrieben ist – nicht die, die dasteht. 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--art)" },
  { id: "gluehwuermchen", group: "fast", name: "Glühwürmchen", skill: "Geschick", goal: "Tippe die Glühwürmchen an, bevor ihr Licht ausgeht. 30 Sekunden.", unit: "points", count: ["{n} gefangen", "{n} gefangen"], color: "var(--earth)" },
  { id: "merkfeld", group: "mind", name: "Merkfeld", skill: "Gedächtnis", goal: "Merk dir, welche Felder kurz aufleuchten, und tippe sie danach an. Jede Runde kommt eins dazu.", unit: "points", count: ["{n} Feld", "{n} Felder"], color: "var(--space)" },
  { id: "sortierblitz", group: "fast", name: "Sortierblitz", skill: "Kopfrechnen", goal: "Passt die Zahl zur Regel? Ja oder Nein – so viele wie möglich in 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--math)" },
  { id: "sternenflug", group: "feel", name: "Sternenflug", skill: "Lenken", goal: "Zieh deine Rakete hin und her: Fang die Sterne und weich den Felsbrocken aus. 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--economy)" },
  { id: "irrgarten", group: "mind", name: "Irrgarten", skill: "Orientierung", goal: "Zieh eine Linie vom Punkt bis zur Flagge – durch drei Irrgärten, so schnell du kannst.", unit: "s", color: "var(--history)" },
  { id: "ausreisser", group: "mind", name: "Ausreißer", skill: "Genau hinsehen", goal: "Ein Feld ist anders als alle anderen: heller, kleiner oder gedreht. Finde es! 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--science)" },
  { id: "pfeilwirbel", group: "fast", name: "Pfeilwirbel", skill: "Umdenken", goal: "Wisch in die Richtung, in die der Pfeil zeigt. Steht „Andersrum!“ dabei, genau in die Gegenrichtung. 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--sport)" },
  { id: "ballonpuste", group: "feel", name: "Ballonpuste", skill: "Feingefühl", goal: "Halte gedrückt, bis der Ballon den Ring genau ausfüllt – dann lass los. Fünf Ballons.", unit: "points", count: ["{n} % genau", "{n} % genau"], color: "var(--music)" },
  { id: "zeitgefuehl", group: "feel", name: "Zeitgefühl", skill: "Innere Uhr", goal: "Stoppe die Uhr genau im richtigen Moment. Nach einer Sekunde verschwindet sie, dann zählt dein Gefühl. Drei Runden.", unit: "ms", color: "var(--language)" },
  { id: "doppelgaenger", group: "mind", name: "Doppelgänger", skill: "Bildgedächtnis", goal: "Unter den Karten steckt jedes Bild zweimal. Finde alle Paare, so schnell du kannst.", unit: "s", color: "var(--culture)" },
  { id: "augenmass", group: "feel", name: "Augenmaß", skill: "Schätzen", goal: "Wo auf der Linie liegt die Zahl? Tippe auf die richtige Stelle. Acht Zahlen.", unit: "points", count: ["{n} % genau", "{n} % genau"], color: "var(--animals)" },
  { id: "flaggenparade", group: "know", name: "Flaggenparade", skill: "Länderkunde", goal: "Welche Flagge gehört zum Land? Tippe so viele richtige an, wie du kannst. Jede falsche kostet einen Punkt. 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--business)" },
  { id: "punktlandung", group: "know", name: "Punktlandung", skill: "Erdkunde", goal: "Wo liegt das Land? Fahr mit dem Finger über die Karte und lass an der richtigen Stelle los. Acht Länder.", unit: "points", count: ["{n} % genau", "{n} % genau"], color: "var(--earth)" },
  { id: "zeitreise", group: "know", name: "Zeitreise", skill: "Geschichte", goal: "Was war zuerst? Tippe das frühere der beiden Ereignisse an. Zehn Paare, und sie liegen immer dichter beieinander.", unit: "points", count: ["{n} von 10", "{n} von 10"], color: "var(--history)", from: 1 },
  { id: "drehwurm", group: "mind", name: "Drehwurm", skill: "Vorstellungskraft", goal: "Ist die zweite Figur nur gedreht oder auch gespiegelt? Dreh sie im Kopf. 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--tech)" },
  { id: "taktgefuehl", group: "feel", name: "Taktgefühl", skill: "Rhythmus", goal: "Vier Schläge geben das Tempo vor, dann tippst du allein weiter, so gleichmäßig du kannst. Drei Tempos.", unit: "ms", color: "var(--music)" },
  { id: "wortsalat", group: "know", name: "Wortsalat", skill: "Wortschatz", goal: "Bring die Buchstaben in die richtige Reihenfolge, der Hinweis hilft dir. Fünf Wörter. Jeder falsche Buchstabe kostet eine Sekunde.", unit: "s", color: "var(--language)" },
];
/** The games for a level: all of them, but for the ones that ask for more than the youngest know. */
export const gamesFor = (level: Level): Game[] => GAMES.filter((g) => (g.from ?? 0) <= level);
export const gameById = (id: string | null | undefined) => GAMES.find((g) => g.id === id);
export const lowerIsBetter = (g: Game) => g.unit !== "points";
/** A time for display ("312 ms", "12,4 s"); points come back as the bare number – the screen adds the word. */
export function formatScore(g: Game, score: number, locale: string): string {
  if (g.unit === "ms") return `${Math.round(score)} ms`;
  if (g.unit === "s") return `${(score / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
  return String(score);
}

/** The same game for everyone (from ten years on) on a day; all of them take turns, none again within a few days (lib/rotation.ts `turn`). */
export const gameOfDay = (date: string, level: Level = 2): Game => turn(gamesFor(level), dayNumber(date), "minispiel");

/** Id of a game as a feed entry (lib/feed.ts) – and in the list of what was on screen (lib/seen.ts). */
export const gameEntryId = (g: Game) => `minispiel-${g.id}`;
/**
 * The games for one visit of the feed, each once: today's first, until it was on screen today; then as everywhere in the
 * feed – never seen (in a drawn order) before seen longest ago.
 */
export function feedGames(state: Pick<UserState, "seen"> & { ageBand?: AgeBand | null }, date: string, seed: string): Game[] {
  const level = levelOf(state.ageBand ?? null), daily = gameOfDay(date, level), at = lastSeen(state, gameEntryId(daily));
  const list = freshFirst(shuffle([...gamesFor(level)], rng(`spiele-${seed}`)), gameEntryId, state);
  const seenToday = at !== null && new Date(at * 1000).toLocaleDateString("sv") === date;
  return seenToday ? list : [daily, ...list.filter((g) => g !== daily)];
}

// ---------- results: best per game and level, today's best – on this device only ----------
export interface GameState {
  best: Record<string, number>; // per game and level, e.g. "zahlenjagd:2"
  plays: Record<string, number>; // finished runs per game
  day?: { date: string; best: Record<string, number> };
}
export const gameState = (s: { games?: GameState }): GameState => s.games ?? { best: {}, plays: {} };
export const resultKey = (id: GameId, level: Level) => `${id}:${level}`;
export const isBetter = (g: Game, score: number, than: number | undefined) => than === undefined || (lowerIsBetter(g) ? score < than : score > than);
/** Today's best of a game, if it was played today. */
export const todaysBest = (st: GameState, id: GameId, level: Level, date: string) => (st.day?.date === date ? st.day.best[resultKey(id, level)] : undefined);

/** A finished run: counts it and keeps the best overall and of the day. `record` = better than an earlier best. */
export function recordResult(st: GameState, g: Game, level: Level, score: number, date: string): { state: GameState; record: boolean; previous?: number } {
  const key = resultKey(g.id, level), previous = st.best[key];
  const day = st.day?.date === date ? st.day.best : {};
  return {
    state: {
      best: isBetter(g, score, previous) ? { ...st.best, [key]: score } : st.best,
      plays: { ...st.plays, [g.id]: (st.plays[g.id] ?? 0) + 1 },
      day: { date, best: isBetter(g, score, day[key]) ? { ...day, [key]: score } : day },
    },
    record: previous !== undefined && isBetter(g, score, previous),
    previous,
  };
}
/** Points of the timed games: one per right answer, minus one per wrong one, never below zero. */
export const tally = (right: number, wrong: number) => Math.max(0, right - wrong);

function shuffle<T>(a: T[], r: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- Blitzstart ----------
export const REACTION_ROUNDS = 5;
/** How long each try waits before "Jetzt!": 1.2 to 3.5 seconds at random, so the moment can't be guessed. */
export const reactionDelays = (seed: string, n: number) => {
  const r = rng(`blitz-${seed}`);
  return Array.from({ length: n }, () => Math.round(1200 + r() * 2300));
};
export const average = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length));

// ---------- Zahlenjagd ----------
export const huntSize = (level: Level) => [9, 16, 25][level];
export const HUNT_PENALTY = 1000; // a wrong tap adds one second
/** The numbers 1 to n, shuffled, for a grid of √n columns. */
export const huntGrid = (n: number, seed: string) => shuffle(Array.from({ length: n }, (_, i) => i + 1), rng(`jagd-${seed}`));

// ---------- Farbfalle ----------
/** The colours, bright enough to read on the dark panel the word is shown on. No red next to green: with red-green
 * colour blindness (about one man in twelve) those two look alike, and the game would be unfair. */
export const HUES = [
  { id: "rot", name: "Rot", color: "#f87171" },
  { id: "blau", name: "Blau", color: "#60a5fa" },
  { id: "gelb", name: "Gelb", color: "#facc15" },
  { id: "weiss", name: "Weiß", color: "#f5f5f4" },
] as const;
export type Hue = (typeof HUES)[number];
export const huesFor = (level: Level): Hue[] => HUES.slice(0, level === 0 ? 3 : 4);
export interface Trial {
  word: Hue["id"]; // what the word says
  ink: Hue["id"]; // the colour it is written in – the right answer
}
/** Colour words, mostly written in a different colour than they name (that's the trap), now and then in their own. */
export function colorTrials(level: Level, seed: string, n: number): Trial[] {
  const hues = huesFor(level), r = rng(`farbe-${seed}`), out: Trial[] = [];
  while (out.length < n) {
    const word = hues[Math.floor(r() * hues.length)].id;
    const others = hues.filter((h) => h.id !== word);
    const ink = r() < 0.25 ? word : others[Math.floor(r() * others.length)].id;
    const last = out[out.length - 1];
    if (last && last.word === word && last.ink === ink) continue; // never the same card twice in a row
    out.push({ word, ink });
  }
  return out;
}

// ---------- Glühwürmchen ----------
export interface Firefly {
  id: number;
  x: number; // position in percent of the field
  y: number;
  at: number; // lights up this many milliseconds after the start
}
/** How long a firefly glows. */
export const fireflyLife = (level: Level) => [1700, 1400, 1100][level];
/** When and where the fireflies light up: about every 0.9 / 0.75 / 0.6 seconds, away from the edge and from the one before. */
export function fireflies(level: Level, seed: string, ms = GAME_SECONDS * 1000): Firefly[] {
  const r = rng(`glueh-${seed}`), gap = [900, 750, 600][level], out: Firefly[] = [];
  for (let at = 400, id = 0; at < ms - 400; at += Math.round(gap * (0.7 + r() * 0.6)), id++) {
    let x = 0, y = 0;
    for (let k = 0; k < 10; k++) {
      x = 10 + r() * 80;
      y = 10 + r() * 80;
      const last = out[out.length - 1];
      if (!last || Math.hypot(last.x - x, last.y - y) > 25) break;
    }
    out.push({ id, x, y, at });
  }
  return out;
}

// ---------- Merkfeld ----------
export const memorySize = (level: Level) => (level === 0 ? 3 : 4); // 3 × 3 or 4 × 4 squares
export const memoryStart = (level: Level) => (level === 0 ? 2 : 3); // squares lit in the first round
export const memoryMax = (level: Level) => (level === 0 ? 8 : 12);
export const MEMORY_LIVES = 3;
/** How long the squares stay lit: a bit longer the more there are. */
export const memoryShowMs = (count: number) => 900 + count * 250;
/** The squares to remember: `count` different ones of the grid, as indices row by row. */
export const memoryCells = (size: number, count: number, seed: string) =>
  shuffle(Array.from({ length: size * size }, (_, i) => i), rng(`merk-${seed}`)).slice(0, count).sort((a, b) => a - b);

// ---------- Sortierblitz ----------
export interface Rule {
  id: string;
  text: string; // German, shown through t()
  min: number; // the numbers are drawn from min…max
  max: number;
  fits: (n: number) => boolean;
}
export const isPrime = (n: number) => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};
const by = (d: number) => (n: number) => n % d === 0;
export const RULES: Record<Level, Rule[]> = {
  0: [
    { id: "gerade", text: "Ist die Zahl gerade?", min: 1, max: 20, fits: by(2) },
    { id: "groesser10", text: "Ist die Zahl größer als 10?", min: 1, max: 20, fits: (n) => n > 10 },
    { id: "fuenferreihe", text: "Kommt die Zahl in der Fünferreihe vor?", min: 1, max: 50, fits: by(5) },
  ],
  1: [
    { id: "gerade", text: "Ist die Zahl gerade?", min: 1, max: 200, fits: by(2) },
    { id: "drei", text: "Ist die Zahl durch 3 teilbar?", min: 1, max: 60, fits: by(3) },
    { id: "vier", text: "Ist die Zahl durch 4 teilbar?", min: 1, max: 80, fits: by(4) },
    { id: "siebenerreihe", text: "Kommt die Zahl in der Siebenerreihe vor?", min: 1, max: 70, fits: by(7) },
  ],
  2: [
    { id: "prim", text: "Ist die Zahl eine Primzahl?", min: 2, max: 60, fits: isPrime },
    { id: "quadrat", text: "Ist die Zahl eine Quadratzahl?", min: 1, max: 150, fits: (n) => Number.isInteger(Math.sqrt(n)) },
    { id: "drei", text: "Ist die Zahl durch 3 teilbar?", min: 10, max: 300, fits: by(3) },
    { id: "neun", text: "Ist die Zahl durch 9 teilbar?", min: 10, max: 300, fits: by(9) },
  ],
};
export interface SortCard {
  n: number;
  fits: boolean;
}
/** One rule per run and the numbers for it: about half of them fit, never the same number twice in a row. */
export function sortRun(level: Level, seed: string, count: number): { rule: Rule; cards: SortCard[] } {
  const r = rng(`sort-${seed}`), rules = RULES[level], rule = rules[Math.floor(r() * rules.length)];
  const all = Array.from({ length: rule.max - rule.min + 1 }, (_, i) => rule.min + i);
  const pools = [all.filter((n) => !rule.fits(n)), all.filter(rule.fits)];
  const cards: SortCard[] = [];
  while (cards.length < count) {
    const fits = r() < 0.5, pool = pools[fits ? 1 : 0], n = pool[Math.floor(r() * pool.length)];
    if (cards.length && cards[cards.length - 1].n === n) continue;
    cards.push({ n, fits });
  }
  return { rule, cards };
}

// ---------- Sternenflug ----------
export interface FlightThing {
  id: number;
  kind: "star" | "rock";
  x: number; // in percent of the field
  at: number; // comes in at the top this many milliseconds after the start …
  fall: number; // … and takes this long to the bottom
}
export const SHIP_Y = 84; // how far down the rocket flies, in percent
/** What comes toward the rocket: denser and faster from level to level, and faster toward the end of a run. A star comes
 * first, neighbours keep apart (so a star is never stuck to a rock), and nothing starts that could not arrive in time. */
export function flightThings(level: Level, seed: string, ms = GAME_SECONDS * 1000): FlightThing[] {
  const r = rng(`flug-${seed}`), gap = [850, 680, 540][level], slow = [3200, 2700, 2300][level], rocks = [0.3, 0.42, 0.5][level], out: FlightThing[] = [];
  for (let at = 500, id = 0; ; id++) {
    const pace = 1 - 0.3 * (at / ms), fall = Math.round(slow * pace);
    if (at + fall * 0.9 > ms) return out;
    const free = Array.from({ length: 81 }, (_, i) => 10 + i).filter((x) => out.slice(-2).every((o) => Math.abs(o.x - x) > 18)), x = free[Math.floor(r() * free.length)];
    out.push({ id, kind: id > 0 && r() < rocks ? "rock" : "star", x, at, fall });
    at += Math.round(gap * pace * (0.75 + r() * 0.5));
  }
}
/** How far down a thing is, in percent: it comes in just above the field and leaves just below it. */
export const flightY = (o: FlightThing, ms: number) => ((ms - o.at) / o.fall) * 110 - 5;
/** Does the rocket at `ship` touch it now? Generous with the stars, a little lenient with the rocks. */
export const flightHits = (o: FlightThing, ms: number, ship: number) =>
  Math.abs(flightY(o, ms) - SHIP_Y) <= 6 && Math.abs(o.x - ship) <= (o.kind === "star" ? 11 : 8);

// ---------- Irrgarten ----------
export interface Maze {
  n: number; // n × n squares, counted row by row
  start: number;
  goal: number; // the corner across from the start
  open: number[]; // the open sides of a square: 1 = to the right, 2 = downwards
}
export const mazeSizes = (level: Level) => [[4, 5, 6], [6, 7, 8], [7, 9, 11]][level];
const around = (n: number, c: number) => [c % n < n - 1 ? c + 1 : -1, c + n < n * n ? c + n : -1, c % n > 0 ? c - 1 : -1, c - n].filter((x) => x >= 0);
/** Can one step from square a straight into its neighbour b? */
export function mazeOpen(m: Maze, a: number, b: number): boolean {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  if (lo < 0 || hi >= m.n * m.n) return false;
  if (hi - lo === m.n) return (m.open[lo] & 2) > 0;
  return hi - lo === 1 && hi % m.n > 0 && (m.open[lo] & 1) > 0;
}
/** The way from the start to the goal; there is exactly one, because the maze has no loops. */
export function mazeWay(m: Maze): number[] {
  const from = new Map([[m.start, -1]]), queue = [m.start], way: number[] = [];
  for (const c of queue) for (const d of around(m.n, c)) if (!from.has(d) && mazeOpen(m, c, d)) { from.set(d, c); queue.push(d); }
  for (let c = m.goal; c >= 0; c = from.get(c) ?? -1) way.unshift(c);
  return way;
}
/** A maze without loops, carved by a random walk that turns back at dead ends; the longer way of two draws.
 * `corner` says in which corner it starts (0–3, clockwise from the top left). */
export function makeMaze(n: number, seed: string, corner = 0): Maze {
  const corners = [0, n - 1, n * n - 1, n * (n - 1)], start = corners[corner % 4], goal = corners[(corner + 2) % 4];
  const [a, b] = ["a", "b"].map((k): Maze => {
    const r = rng(`irr-${seed}-${k}`), open = Array<number>(n * n).fill(0), seen = new Set([start]), stack = [start];
    while (stack.length) {
      const c = stack[stack.length - 1], next = around(n, c).filter((d) => !seen.has(d));
      if (!next.length) { stack.pop(); continue; }
      const d = next[Math.floor(r() * next.length)];
      open[Math.min(c, d)] |= Math.abs(c - d) === 1 ? 1 : 2;
      seen.add(d);
      stack.push(d);
    }
    return { n, start, goal, open };
  });
  return mazeWay(b).length > mazeWay(a).length ? b : a;
}
/** The line after the finger has moved to square `to`: back to there if the line already passes it, otherwise step by step
 * toward the finger as long as the way is open. Walls stop it, and at the goal it ends. */
export function mazeFollow(m: Maze, line: number[], to: number): number[] {
  const on = line.indexOf(to);
  if (on >= 0) return line.slice(0, on + 1);
  let out = [...line];
  while (out[out.length - 1] !== to && out[out.length - 1] !== m.goal) {
    const head = out[out.length - 1], dx = (to % m.n) - (head % m.n), dy = Math.floor(to / m.n) - Math.floor(head / m.n);
    const steps = [Math.sign(dx), Math.sign(dy) * m.n];
    if (Math.abs(dy) > Math.abs(dx)) steps.reverse();
    const step = steps.find((d) => d !== 0 && mazeOpen(m, head, head + d));
    if (step === undefined) break;
    const back = out.indexOf(head + step);
    out = back >= 0 ? out.slice(0, back + 1) : [...out, head + step];
  }
  return out;
}

// ---------- Ausreißer ----------
export interface OddBoard {
  n: number; // n × n fields
  odd: number; // the one that is different
  kind: "shade" | "size" | "tilt"; // lighter, smaller or turned – never another colour, so colour blindness does not matter
  by: number; // how plainly: from 1 down to 0
  hue: number;
}
export const oddMax = (level: Level) => [4, 5, 6][level];
/** Board after board: more fields and a smaller difference each time. */
export function oddBoards(level: Level, seed: string, count: number): OddBoard[] {
  const r = rng(`aus-${seed}`), kinds = ["shade", "size", "tilt"] as const;
  return Array.from({ length: count }, (_, i) => {
    const n = Math.min(oddMax(level), 2 + Math.floor((i + 1) / 2));
    return { n, odd: Math.floor(r() * n * n), kind: kinds[Math.floor(r() * 3)], by: Math.max([0.4, 0.2, 0][level], 1 - i * 0.07), hue: Math.floor(r() * 360) };
  });
}

// ---------- Pfeilwirbel ----------
export type Dir = "up" | "right" | "down" | "left";
const DIRS: Dir[] = ["up", "right", "down", "left"];
export interface ArrowCard {
  dir: Dir; // where the arrow points
  reverse: boolean; // "Andersrum!": the other way counts
}
/** The swipe a card asks for. */
export const arrowAnswer = (c: ArrowCard): Dir => (c.reverse ? DIRS[(DIRS.indexOf(c.dir) + 2) % 4] : c.dir);
/** Arrows in all directions, some of them reversed (more from level to level), never the same card twice in a row. */
export function arrowCards(level: Level, seed: string, count: number): ArrowCard[] {
  const r = rng(`pfeil-${seed}`), share = [0.2, 0.35, 0.45][level], out: ArrowCard[] = [];
  while (out.length < count) {
    const card = { dir: DIRS[Math.floor(r() * 4)], reverse: r() < share }, last = out[out.length - 1];
    if (last && last.dir === card.dir && last.reverse === card.reverse) continue;
    out.push(card);
  }
  return out;
}
/** The direction of a swipe, once it is long enough to tell. */
export function swipeDir(dx: number, dy: number, min = 26): Dir | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

// ---------- Ballonpuste ----------
export interface Balloon {
  ring: number; // the size to reach, in percent of the field
  ms: number; // how long one has to blow for it
  bend: number; // 1 = grows evenly, above = faster and faster, below = slower and slower
}
export const BALLOONS = 5;
export const BALLOON_START = 10; // the size before the first puff
export const BALLOON_BURST = 1.2; // a fifth bigger than the ring, and it bursts
/** Five balloons with rings of different sizes; from level to level they grow faster and less evenly. */
export function balloons(level: Level, seed: string): Balloon[] {
  const r = rng(`ballon-${seed}`), base = [2500, 2100, 1700][level], uneven = [0, 0.3, 0.6][level];
  return Array.from({ length: BALLOONS }, () => {
    const bend = 1 + r() * uneven;
    return { ring: Math.round(46 + r() * 34), ms: Math.round(base * (0.75 + r() * 0.6)), bend: r() < 0.5 ? bend : 1 / bend };
  });
}
export const balloonSize = (b: Balloon, ms: number) => BALLOON_START + (b.ring - BALLOON_START) * (ms / b.ms) ** b.bend;
/** How exactly it fills the ring: 100 for a perfect fit, five less for each percent too small or too big, 0 when it burst. */
export const balloonPoints = (b: Balloon, size: number) => Math.max(0, Math.round(100 - 500 * Math.abs(size / b.ring - 1)));

// ---------- Zeitgefühl ----------
export const CLOCK_ROUNDS = 3;
export const CLOCK_SHOWN_MS = 1000; // then the clock hides
/** When to stop the clock, in whole seconds: three different times per run. */
export const clockTargets = (level: Level, seed: string) => shuffle([[3, 4, 5], [4, 5, 6, 7], [5, 6, 7, 8, 9]][level], rng(`zeit-${seed}`)).slice(0, CLOCK_ROUNDS);

// ---------- Doppelgänger ----------
export const PICTURES = 18; // how many pictures there are (components/games/Pairs.tsx)
export const pairCount = (level: Level) => [6, 8, 10][level];
/** The picture under each card: every one twice, shuffled. */
export function pairCards(level: Level, seed: string): number[] {
  const r = rng(`paar-${seed}`), pictures = shuffle(Array.from({ length: PICTURES }, (_, i) => i), r).slice(0, pairCount(level));
  return shuffle([...pictures, ...pictures], r);
}

// ---------- Augenmaß ----------
export interface LineTask {
  from: number; // the ends of the line
  to: number;
  value: number; // the number to place on it
  form: "number" | "percent" | "fraction"; // how it is written
  den?: number; // for fractions: the lower number
}
export const LINE_ROUNDS = 8;
export const linePlace = (t: LineTask) => (t.value - t.from) / (t.to - t.from);
/** Eight numbers for eight lines: up to 20 for the youngest, up to 1,000 from ten, from 13 also fractions, decimals,
 * percentages and negative numbers. No two at (nearly) the same place. */
export function lineTasks(level: Level, seed: string): LineTask[] {
  const r = rng(`linie-${seed}`), int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const whole = (from: number, to: number, value: number): LineTask => ({ from, to, value, form: "number" });
  const kinds: (() => LineTask)[] = [
    [() => whole(0, 10, int(1, 9)), () => whole(0, 20, int(1, 19))],
    [() => whole(0, 100, int(3, 97)), () => whole(0, 1000, 10 * int(3, 97)), () => whole(0, 50, int(2, 48))],
    [
      () => { const den = [3, 4, 5, 6, 8][int(0, 4)]; return { from: 0, to: 1, value: int(1, den - 1) / den, form: "fraction", den }; },
      () => whole(0, 1000, int(20, 980)),
      () => whole(0, 1, int(3, 97) / 100),
      () => whole(-50, 50, int(-46, 46)),
      () => ({ from: 0, to: 1, value: int(3, 97) / 100, form: "percent" }),
    ],
  ][level] as (() => LineTask)[];
  const out: LineTask[] = [];
  while (out.length < LINE_ROUNDS) {
    const task = kinds[out.length % kinds.length]();
    if (out.every((o) => Math.abs(linePlace(o) - linePlace(task)) > 0.03)) out.push(task);
  }
  return out;
}
/** A number of the line as it is written: "3/8", "35 %", "0,35". */
export function lineText(value: number, t: LineTask, locale: string): string {
  if (t.form === "percent") return value.toLocaleString(locale, { style: "percent" });
  if (t.form === "fraction" && value > t.from && value < t.to) return `${Math.round(value * t.den!)}/${t.den}`;
  return value.toLocaleString(locale);
}
/** How exactly a place was hit: 100 at the very spot, four less for each percent of the line beside it. */
export const linePoints = (off: number) => Math.max(0, Math.round(100 - 400 * Math.abs(off)));

// ---------- Drehwurm ----------
export type Cell = [number, number];
const placed = (cells: Cell[]) => {
  const x0 = Math.min(...cells.map(([x]) => x)), y0 = Math.min(...cells.map(([, y]) => y));
  return cells.map(([x, y]) => `${x - x0},${y - y0}`).sort().join(" ");
};
export const mirrorCells = (cells: Cell[]): Cell[] => cells.map(([x, y]) => [-x, y]);
/** Whether a figure and its mirror image stay different however they are turned – only such a figure makes a fair question. */
export function oneSided(cells: Cell[]): boolean {
  let image = mirrorCells(cells);
  for (let i = 0; i < 4; i++) {
    if (placed(image) === placed(cells)) return false;
    image = image.map(([x, y]) => [-y, x]);
  }
  return true;
}
export interface TurnCard {
  cells: Cell[]; // the figure, as squares
  angle: number; // how far the second one is turned, in degrees
  mirrored: boolean; // and whether it is mirrored first
}
/** Figures of four to six squares; up to nine years turned by a quarter or half, later by any angle. The same answer never
 * comes more than three times in a row, the same figure never twice. */
export function turnCards(level: Level, seed: string, n: number): TurnCard[] {
  const r = rng(`dreh-${seed}`), out: TurnCard[] = [], sizes = [[4, 5], [5], [5, 6]][level];
  while (out.length < n) {
    const cells: Cell[] = [[0, 0]], size = sizes[Math.floor(r() * sizes.length)];
    while (cells.length < size) {
      const [x, y] = cells[Math.floor(r() * cells.length)], [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(r() * 4)];
      if (!cells.some(([a, b]) => a === x + dx && b === y + dy)) cells.push([x + dx, y + dy]);
    }
    const wide = Math.max(...cells.map(([x]) => x)) - Math.min(...cells.map(([x]) => x)), high = Math.max(...cells.map(([, y]) => y)) - Math.min(...cells.map(([, y]) => y));
    if (wide > 3 || high > 3 || !oneSided(cells) || (out.length && placed(out[out.length - 1].cells) === placed(cells))) continue;
    const angle = level === 0 ? 90 * (1 + Math.floor(r() * 3)) : level === 1 ? 45 * (1 + Math.floor(r() * 7)) : 45 + 15 * Math.floor(r() * 19);
    const last = out.slice(-3), same = last.length === 3 && last.every((c) => c.mirrored === last[0].mirrored);
    out.push({ cells, angle, mirrored: same ? !last[0].mirrored : r() < 0.5 });
  }
  return out;
}

// ---------- Taktgefühl ----------
export const BEATS_GIVEN = 4; // so many beats set the tempo …
export const BEAT_TAPS = 8; // … and so many taps follow
/** Milliseconds from beat to beat: a quick, a medium and a slow tempo, in a drawn order. */
export function beatTempos(level: Level, seed: string): number[] {
  const r = rng(`takt-${seed}`);
  return shuffle((level === 0 ? [560, 700, 860] : [430, 620, 840]).map((ms) => Math.round(ms + r() * 110)), r);
}
/** From the moments of the taps: how far their gaps were from the beat, on average, and whether they ran ahead (−) or behind (+). */
export function beatResult(taps: number[], beat: number): { off: number; drift: number } {
  const gaps = taps.slice(1).map((at, i) => at - taps[i]);
  return { off: average(gaps.map((g) => Math.abs(g - beat))), drift: Math.round(gaps.reduce((a, g) => a + g, 0) / Math.max(1, gaps.length) - beat) };
}
