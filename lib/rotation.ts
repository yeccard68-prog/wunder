// Fair rotation through a pool by calendar day: the puzzles of the day (lib/daily.ts) and the game of the day
// (lib/games.ts). On its own so that a page which only needs the rotation does not load the puzzle generators.
import { rng } from "./gamification";

/** The day as a running number (days since 1 January 1970, by the calendar date). */
export const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
/** How many days at least lie between two turns of the same entry of a pool of n (see `turn`). */
export const minGap = (n: number) => Math.min(Math.floor(n / 3) + 1, n - 2 * Math.floor(n / 3) + 1);
/**
 * Which entry of a pool is on for a day. The pool is gone through in rounds: every entry once per round, each round
 * in a new order (drawn from `salt` and the round). What closed the round before does not open the next one: those
 * entries move back within the first two thirds of the round, so nothing comes again after a day or two.
 */
export function turn<T>(pool: T[], day: number, salt: string): T {
  const n = pool.length, round = Math.floor(day / n), m = Math.floor(n / 3);
  const drawn = (k: number) => {
    const a = [...pool], r = rng(`${salt}-${k}`);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const now = drawn(round);
  // the last third of a round is never moved, so each round depends only on the one before it
  const tail = drawn(round - 1).slice(n - m), head = now.slice(0, n - m);
  const order = [...head.filter((x) => !tail.includes(x)), ...head.filter((x) => tail.includes(x)), ...now.slice(n - m)];
  return order[((day % n) + n) % n];
}
