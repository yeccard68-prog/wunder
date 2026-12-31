// Minispiele (app/games): short games of speed, skill and memory, each over in under a minute. The rules live here as
// pure functions – rounds, scores, the game of the day, best results – so they are tested without a browser
// (tests/games.test.ts); the screens are in components/games. Results stay on this device (UserState.games).
import { dayNumber, turn } from "./rotation";
import { rng } from "./gamification";
import { freshFirst, lastSeen } from "./seen";
import type { AgeBand, UserState } from "./types";

export type GameId = "blitzstart" | "zahlenjagd" | "farbfalle" | "gluehwuermchen" | "merkfeld" | "sortierblitz";
/** 0 = 6–9 years, 1 = 10–12, 2 = from 13: bigger grids, shorter glow, harder rules. The same bands as lib/exercises.ts,
 * repeated here so that the games page does not load the exercise pools. */
export type Level = 0 | 1 | 2;
export const levelOf = (band: AgeBand | null): Level => (band === "6-9" ? 0 : band === "10-12" ? 1 : 2);

export interface Game {
  id: GameId;
  name: string; // German texts, shown through t()
  skill: string; // what it trains
  goal: string; // the rule in a sentence or two
  /** "ms" and "s": a time in milliseconds, lower is better ("s" is shown in seconds); "points": higher is better */
  unit: "ms" | "s" | "points";
  /** for points: how a result reads, singular and plural */
  count?: [string, string];
  color: string;
}

export const GAME_SECONDS = 30; // the timed games: Farbfalle, Glühwürmchen, Sortierblitz

export const GAMES: Game[] = [
  { id: "blitzstart", name: "Blitzstart", skill: "Reaktion", goal: "Warte, bis das Feld „Jetzt!“ zeigt – dann tippe so schnell du kannst. Fünf Versuche.", unit: "ms", color: "var(--accent)" },
  { id: "zahlenjagd", name: "Zahlenjagd", skill: "Tempo", goal: "Tippe die Zahlen der Reihe nach an, von 1 bis zur letzten. Jeder falsche Tipp kostet eine Sekunde.", unit: "s", color: "var(--tech)" },
  { id: "farbfalle", name: "Farbfalle", skill: "Konzentration", goal: "Tippe die Farbe, in der das Wort geschrieben ist – nicht die, die dasteht. 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--art)" },
  { id: "gluehwuermchen", name: "Glühwürmchen", skill: "Geschick", goal: "Tippe die Glühwürmchen an, bevor ihr Licht ausgeht. 30 Sekunden.", unit: "points", count: ["{n} gefangen", "{n} gefangen"], color: "var(--earth)" },
  { id: "merkfeld", name: "Merkfeld", skill: "Gedächtnis", goal: "Merk dir, welche Felder kurz aufleuchten, und tippe sie danach an. Jede Runde kommt eins dazu.", unit: "points", count: ["{n} Feld", "{n} Felder"], color: "var(--space)" },
  { id: "sortierblitz", name: "Sortierblitz", skill: "Kopfrechnen", goal: "Passt die Zahl zur Regel? Ja oder Nein – so viele wie möglich in 30 Sekunden.", unit: "points", count: ["{n} Punkt", "{n} Punkte"], color: "var(--math)" },
];
export const gameById = (id: string | null | undefined) => GAMES.find((g) => g.id === id);
export const lowerIsBetter = (g: Game) => g.unit !== "points";
/** A time for display ("312 ms", "12,4 s"); points come back as the bare number – the screen adds the word. */
export function formatScore(g: Game, score: number, locale: string): string {
  if (g.unit === "ms") return `${Math.round(score)} ms`;
  if (g.unit === "s") return `${(score / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
  return String(score);
}

/** The same game for everyone on a day; all six take turns, none again after a day or two (lib/daily.ts `turn`). */
export const gameOfDay = (date: string): Game => turn(GAMES, dayNumber(date), "minispiel");

/** Id of a game as a feed entry (lib/feed.ts) – and in the list of what was on screen (lib/seen.ts). */
export const gameEntryId = (g: Game) => `minispiel-${g.id}`;
/**
 * The games for one visit of the feed, each once: today's first, until it was on screen today; then as everywhere in the
 * feed – never seen (in a drawn order) before seen longest ago.
 */
export function feedGames(state: Pick<UserState, "seen">, date: string, seed: string): Game[] {
  const daily = gameOfDay(date), at = lastSeen(state, gameEntryId(daily));
  const list = freshFirst(shuffle([...GAMES], rng(`spiele-${seed}`)), gameEntryId, state);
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
