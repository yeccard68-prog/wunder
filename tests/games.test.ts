// Minispiele (lib/games.ts): rounds, scores, the game of the day and the results kept on the device.  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  GAMES, GAME_SECONDS, HUES, RULES, average, colorTrials, feedGames, fireflies, fireflyLife, formatScore, gameById, gameEntryId, gameOfDay, gameState,
  huesFor, huntGrid, huntSize, isPrime, levelOf, lowerIsBetter, memoryCells, memoryMax, memoryShowMs, memorySize, memoryStart,
  reactionDelays, recordResult, resultKey, sortRun, tally, todaysBest, type Level,
} from "../lib/games";
import { minGap } from "../lib/rotation";

const LEVELS: Level[] = [0, 1, 2];
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

test("six games with distinct ids, a rule each and a word for the points", () => {
  assert.equal(GAMES.length, 6);
  assert.equal(new Set(GAMES.map((g) => g.id)).size, 6);
  for (const g of GAMES) {
    assert.ok(g.name && g.skill && g.goal.length > 20, g.id);
    assert.equal(gameById(g.id), g);
    if (g.unit === "points") assert.ok(g.count && g.count.every((c) => c.includes("{n}")), g.id);
  }
  assert.equal(gameById("gibtsnicht"), undefined);
  assert.equal(gameById(null), undefined);
});

test("the age band sets the level", () => {
  assert.equal(levelOf("6-9"), 0);
  assert.equal(levelOf("10-12"), 1);
  assert.equal(levelOf("13-15"), 2);
  assert.equal(levelOf("16+"), 2);
  assert.equal(levelOf(null), 2);
});

test("the game of the day is the same for everyone, all six take turns and none comes back within three days", () => {
  assert.equal(gameOfDay("2026-12-31").id, gameOfDay("2026-12-31").id);
  const days = Array.from({ length: 120 }, (_, i) => gameOfDay(addDays("2026-12-01", i)).id);
  assert.equal(new Set(days).size, 6);
  const gap = minGap(GAMES.length);
  assert.ok(gap >= 3);
  days.forEach((id, i) => {
    for (let k = 1; k < gap && i + k < days.length; k++) assert.notEqual(days[i + k], id, `day ${i} and ${i + k}`);
  });
});

test("the games for the feed: today's first until it was on screen today, then never seen before seen longest ago", () => {
  const date = "2026-12-31", daily = gameOfDay(date), others = GAMES.filter((g) => g !== daily);
  const at = (day: string, hour: number) => Math.round(new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).getTime() / 1000); // local time, as the app counts days
  const ids = (seen: Record<string, number> | undefined, seed: string) => feedGames({ seen }, date, seed).map((g) => g.id);
  // nothing seen yet: today's game, then the other five, each once – in an order drawn per visit
  assert.equal(ids(undefined, "a")[0], daily.id);
  assert.equal(new Set(ids(undefined, "a")).size, 6);
  assert.deepEqual(ids(undefined, "a"), ids(undefined, "a"));
  assert.ok(new Set(["a", "b", "c", "d", "e", "f"].map((s) => ids(undefined, s).join())).size > 1);
  // today's game was on screen yesterday: it is still first; seen today it goes behind the ones never seen
  assert.equal(ids({ [gameEntryId(daily)]: at("2026-12-30", 20) }, "a")[0], daily.id);
  assert.equal(ids({ [gameEntryId(daily)]: at(date, 9) }, "a").at(-1), daily.id);
  // all seen: longest ago first
  const seen = Object.fromEntries([daily, ...others].map((g, i) => [gameEntryId(g), at(date, 10) - i * 86_400]));
  assert.deepEqual(ids(seen, "a"), [...others].reverse().map((g) => g.id).concat(daily.id));
});

test("scores read as milliseconds, seconds with one decimal, or plain points", () => {
  assert.equal(formatScore(gameById("blitzstart")!, 312.4, "de"), "312 ms");
  assert.equal(formatScore(gameById("zahlenjagd")!, 12_430, "de"), "12,4 s");
  assert.equal(formatScore(gameById("zahlenjagd")!, 9_000, "en"), "9.0 s");
  assert.equal(formatScore(gameById("farbfalle")!, 17, "de"), "17");
  assert.ok(lowerIsBetter(gameById("blitzstart")!) && lowerIsBetter(gameById("zahlenjagd")!));
  assert.ok(!lowerIsBetter(gameById("merkfeld")!));
});

test("results: first best, a better and a worse run, a new day – for times lower is better", () => {
  const hunt = gameById("zahlenjagd")!, sort = gameById("sortierblitz")!;
  let st = gameState({});
  assert.deepEqual(st, { best: {}, plays: {} });
  let r = recordResult(st, hunt, 2, 20_000, "2026-12-30");
  assert.equal(r.record, false); // the first result is a best, but not a record
  assert.equal(r.previous, undefined);
  st = r.state;
  assert.equal(st.best[resultKey("zahlenjagd", 2)], 20_000);
  r = recordResult(st, hunt, 2, 18_500, "2026-12-30");
  assert.equal(r.record, true);
  assert.equal(r.previous, 20_000);
  st = r.state;
  r = recordResult(st, hunt, 2, 25_000, "2026-12-30");
  assert.equal(r.record, false);
  st = r.state;
  assert.equal(st.best["zahlenjagd:2"], 18_500);
  assert.equal(st.plays.zahlenjagd, 3);
  assert.equal(todaysBest(st, "zahlenjagd", 2, "2026-12-30"), 18_500);
  // the next day starts a new day's best, the overall best stays
  st = recordResult(st, hunt, 2, 30_000, "2026-12-31").state;
  assert.equal(todaysBest(st, "zahlenjagd", 2, "2026-12-31"), 30_000);
  assert.equal(todaysBest(st, "zahlenjagd", 2, "2026-12-30"), undefined);
  assert.equal(st.best["zahlenjagd:2"], 18_500);
  // points: higher is better, and each level keeps its own best
  st = recordResult(st, sort, 2, 12, "2026-12-31").state;
  r = recordResult(st, sort, 2, 15, "2026-12-31");
  assert.equal(r.record, true);
  st = recordResult(r.state, sort, 0, 3, "2026-12-31").state;
  assert.equal(st.best["sortierblitz:2"], 15);
  assert.equal(st.best["sortierblitz:0"], 3);
  assert.equal(recordResult(st, sort, 2, 15, "2026-12-31").record, false); // a tie is no record
});

test("timed games: one point per right answer, one off per wrong one, never below zero", () => {
  assert.equal(tally(12, 3), 9);
  assert.equal(tally(1, 4), 0);
  assert.equal(GAME_SECONDS, 30);
});

test("Blitzstart waits between 1.2 and 3.5 seconds, differently for every run", () => {
  const a = reactionDelays("x", 40), b = reactionDelays("y", 40);
  assert.deepEqual(a, reactionDelays("x", 40));
  assert.notDeepEqual(a, b);
  assert.ok(a.every((d) => d >= 1200 && d <= 3500));
  assert.ok(new Set(a).size > 30);
  assert.equal(average([300, 310, 290, 305, 295]), 300);
  assert.equal(average([]), 0);
});

test("Zahlenjagd shuffles 1 to 9, 16 or 25 into a square grid", () => {
  for (const level of LEVELS) {
    const n = huntSize(level), grid = huntGrid(n, `s-${level}`);
    assert.equal(Math.sqrt(n) % 1, 0);
    assert.deepEqual([...grid].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i + 1));
    assert.notDeepEqual(grid, Array.from({ length: n }, (_, i) => i + 1));
    assert.deepEqual(grid, huntGrid(n, `s-${level}`));
  }
  assert.deepEqual([0, 1, 2].map((l) => huntSize(l as Level)), [9, 16, 25]);
});

test("Farbfalle: colour words mostly in another colour, never the same card twice in a row", () => {
  assert.equal(huesFor(0).length, 3);
  assert.equal(huesFor(2).length, 4);
  assert.equal(new Set(HUES.map((h) => h.color)).size, HUES.length);
  for (const level of LEVELS) {
    const ids = huesFor(level).map((h) => h.id) as string[], trials = colorTrials(level, `c-${level}`, 400);
    assert.equal(trials.length, 400);
    trials.forEach((t, i) => {
      assert.ok(ids.includes(t.word) && ids.includes(t.ink));
      if (i) assert.ok(t.word !== trials[i - 1].word || t.ink !== trials[i - 1].ink, `card ${i}`);
    });
    const same = trials.filter((t) => t.word === t.ink).length / trials.length;
    assert.ok(same > 0.1 && same < 0.4, `level ${level}: ${same}`);
    for (const id of ids) assert.ok(trials.some((t) => t.ink === id), `${id} never asked`);
  }
});

test("Glühwürmchen: inside the field, one after another, faster and shorter from level to level", () => {
  const counts = LEVELS.map((level) => {
    const list = fireflies(level, `g-${level}`);
    list.forEach((f, i) => {
      assert.ok(f.x >= 10 && f.x <= 90 && f.y >= 10 && f.y <= 90);
      assert.equal(f.id, i);
      if (i) assert.ok(f.at > list[i - 1].at);
    });
    assert.ok(list[list.length - 1].at < GAME_SECONDS * 1000 - 400);
    const apart = list.filter((f, i) => i === 0 || Math.hypot(f.x - list[i - 1].x, f.y - list[i - 1].y) > 25).length;
    assert.ok(apart / list.length > 0.95);
    return list.length;
  });
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2], counts.join());
  assert.ok(counts[0] >= 25 && counts[2] <= 60, counts.join());
  assert.ok(fireflyLife(0) > fireflyLife(1) && fireflyLife(1) > fireflyLife(2));
  assert.deepEqual(fireflies(1, "same"), fireflies(1, "same"));
});

test("Merkfeld: distinct squares of the grid, one more each round, shown a little longer when there are more", () => {
  for (const level of LEVELS) {
    const size = memorySize(level);
    assert.ok(memoryStart(level) >= 2 && memoryMax(level) < size * size);
    for (let count = memoryStart(level); count <= memoryMax(level); count++) {
      const cells = memoryCells(size, count, `m-${level}-${count}`);
      assert.equal(new Set(cells).size, count);
      assert.ok(cells.every((c) => c >= 0 && c < size * size));
      assert.deepEqual(cells, [...cells].sort((a, b) => a - b));
    }
  }
  assert.ok(memoryShowMs(5) > memoryShowMs(3));
});

test("Sortierblitz: every rule has numbers that fit and numbers that don't; the cards follow the rule", () => {
  assert.deepEqual(Array.from({ length: 30 }, (_, i) => i).filter(isPrime), [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
  const fits = (level: Level, id: string, n: number) => RULES[level].find((r) => r.id === id)!.fits(n);
  assert.ok(fits(2, "quadrat", 144) && !fits(2, "quadrat", 50));
  assert.ok(fits(2, "neun", 81) && !fits(2, "neun", 84));
  assert.ok(fits(0, "groesser10", 11) && !fits(0, "groesser10", 10));
  assert.ok(fits(1, "siebenerreihe", 63) && !fits(1, "siebenerreihe", 64));
  for (const level of LEVELS) {
    for (const rule of RULES[level]) {
      const all = Array.from({ length: rule.max - rule.min + 1 }, (_, i) => rule.min + i);
      assert.ok(all.filter(rule.fits).length >= 8 && all.some((n) => !rule.fits(n)), rule.id);
      assert.ok(rule.text.endsWith("?"), rule.id);
    }
    const seen = new Set<string>();
    for (let k = 0; k < 40; k++) {
      const { rule, cards } = sortRun(level, `r-${level}-${k}`, 120);
      seen.add(rule.id);
      cards.forEach((c, i) => {
        assert.ok(c.n >= rule.min && c.n <= rule.max);
        assert.equal(c.fits, rule.fits(c.n));
        if (i) assert.notEqual(c.n, cards[i - 1].n);
      });
      const share = cards.filter((c) => c.fits).length / cards.length;
      assert.ok(share > 0.3 && share < 0.7, `${rule.id}: ${share}`);
    }
    assert.equal(seen.size, RULES[level].length); // every rule comes up
  }
});
