// Minispiele (lib/games.ts): rounds, scores, the game of the day and the results kept on the device.  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  BALLOONS, BALLOON_BURST, BALLOON_START, CLOCK_ROUNDS, CLOCK_SHOWN_MS, GAMES, GROUPS, GAME_SECONDS, HUES, LINE_ROUNDS, PICTURES, RULES, SHIP_Y,
  arrowAnswer, arrowCards, average, balloonPoints, balloonSize, balloons, clockTargets, colorTrials, feedGames, fireflies, fireflyLife, flightHits,
  flightThings, flightY, formatScore, gameById, gameEntryId, gameOfDay, gameState, huesFor, huntGrid, huntSize, isPrime, levelOf, linePlace, linePoints,
  lineTasks, lineText, lowerIsBetter, makeMaze, mazeFollow, mazeOpen, mazeSizes, mazeWay, memoryCells, memoryMax, memoryShowMs, memorySize, memoryStart,
  oddBoards, oddMax, pairCards, pairCount, reactionDelays, recordResult, resultKey, sortRun, swipeDir, tally, todaysBest, type Level,
} from "../lib/games";
import { VIEW_NAME } from "../lib/games-world";
import { minGap } from "../lib/rotation";
import en from "../lib/locales/en.json";
import { readFileSync, readdirSync } from "node:fs";

const LEVELS: Level[] = [0, 1, 2];
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

test("twenty games with distinct ids and names, a rule each and a word for the points; neighbours differ in colour", () => {
  assert.equal(GAMES.length, 20);
  GAMES.forEach((g, i) => { for (const next of GAMES.slice(i + 1, i + 3)) assert.notEqual(g.color, next.color, `${g.id} and ${next.id}`); });
  for (const key of ["id", "name", "skill", "goal"] as const) assert.equal(new Set(GAMES.map((g) => g[key])).size, GAMES.length, key);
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

test("the game of the day is the same for everyone, all take turns and none comes back within a few days", () => {
  assert.equal(gameOfDay("2026-12-31").id, gameOfDay("2026-12-31").id);
  const days = Array.from({ length: 120 }, (_, i) => gameOfDay(addDays("2026-12-01", i)).id);
  assert.equal(new Set(days).size, GAMES.length);
  const gap = minGap(GAMES.length);
  assert.ok(gap >= 5);
  days.forEach((id, i) => {
    for (let k = 1; k < gap && i + k < days.length; k++) assert.notEqual(days[i + k], id, `day ${i} and ${i + k}`);
  });
});

test("the games for the feed: today's first until it was on screen today, then never seen before seen longest ago", () => {
  const date = "2026-12-31", daily = gameOfDay(date), others = GAMES.filter((g) => g !== daily);
  const at = (day: string, hour: number) => Math.round(new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).getTime() / 1000); // local time, as the app counts days
  const ids = (seen: Record<string, number> | undefined, seed: string) => feedGames({ seen }, date, seed).map((g) => g.id);
  // nothing seen yet: today's game, then the others, each once – in an order drawn per visit
  assert.equal(ids(undefined, "a")[0], daily.id);
  assert.equal(new Set(ids(undefined, "a")).size, GAMES.length);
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

test("Sternenflug: a star first, neighbours apart, everything reaches the rocket in time, denser from level to level", () => {
  const counts = LEVELS.map((level) => {
    for (let k = 0; k < 20; k++) {
      const list = flightThings(level, `f-${level}-${k}`);
      assert.equal(list[0].kind, "star");
      list.forEach((o, i) => {
        assert.equal(o.id, i);
        assert.ok(o.x >= 10 && o.x <= 90);
        if (i) {
          assert.ok(o.at > list[i - 1].at);
          assert.ok(o.fall <= list[i - 1].fall); // it gets faster
          for (const p of list.slice(Math.max(0, i - 2), i)) assert.ok(Math.abs(o.x - p.x) > 18, `${o.id} next to ${p.id}`);
        }
        const there = o.at + (o.fall * (SHIP_Y + 5)) / 110;
        assert.ok(there < GAME_SECONDS * 1000, "arrives after the end");
        assert.ok(Math.abs(flightY(o, there) - SHIP_Y) < 0.01);
        assert.ok(flightHits(o, there, o.x) && !flightHits(o, there, o.x + 15) && !flightHits(o, o.at, o.x)); // met on the spot, not beside it, not at the top
      });
      const stars = list.filter((o) => o.kind === "star").length / list.length;
      assert.ok(stars > 0.25 && stars < 0.95, `${stars} stars`);
    }
    return flightThings(level, "n").length;
  });
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2], counts.join());
  assert.deepEqual(flightThings(1, "same"), flightThings(1, "same"));
});

test("Irrgarten: every square can be reached, one way leads to the flag, and the line follows only open ways", () => {
  for (const level of LEVELS) {
    mazeSizes(level).forEach((n, i) => {
      for (let k = 0; k < 6; k++) {
        const m = makeMaze(n, `m-${level}-${i}-${k}`, i), way = mazeWay(m);
        // no loops and nothing cut off: n² squares joined by exactly n² − 1 openings, and all of them within reach
        assert.equal(m.open.reduce((sum, o) => sum + (o & 1) + ((o & 2) >> 1), 0), n * n - 1);
        const seen = new Set([m.start]);
        for (const c of seen) for (const d of [c - n, c - 1, c + 1, c + n]) if (mazeOpen(m, c, d)) seen.add(d);
        assert.equal(seen.size, n * n);
        assert.equal(way[0], m.start);
        assert.equal(way[way.length - 1], m.goal);
        assert.ok(way.length >= 2 * n - 1); // from corner to corner
        way.forEach((c, j) => j && assert.ok(mazeOpen(m, way[j - 1], c) && mazeOpen(m, c, way[j - 1])));
        // the finger walks the way square by square: the line ends at the flag
        let line = [m.start];
        for (const c of way) line = mazeFollow(m, line, c);
        assert.deepEqual(line, way);
        // back to a square on the line: what lies behind it is gone
        assert.deepEqual(mazeFollow(m, line, way[2]), way.slice(0, 3));
        // straight for the flag: walls hold, whatever the finger does
        for (let to = 0; to < n * n; to++) {
          const jump = mazeFollow(m, [m.start], to);
          assert.equal(new Set(jump).size, jump.length);
          jump.forEach((c, j) => j && assert.ok(mazeOpen(m, jump[j - 1], c)));
        }
      }
    });
  }
  // squares at the right and left edge are no neighbours, although their numbers follow each other
  const m = makeMaze(5, "edge");
  assert.ok(!mazeOpen(m, 4, 5) && !mazeOpen(m, 0, -1) && !mazeOpen(m, 24, 25) && !mazeOpen(m, 0, 6));
  assert.deepEqual([0, 1, 2, 3].map((c) => makeMaze(4, "c", c).start), [0, 3, 15, 12]);
});

test("Ausreißer: more fields and a smaller difference each time, all three kinds, the odd one inside the board", () => {
  for (const level of LEVELS) {
    const boards = oddBoards(level, `o-${level}`, 90);
    boards.forEach((b, i) => {
      assert.ok(b.odd >= 0 && b.odd < b.n * b.n);
      assert.ok(b.n >= 2 && b.n <= oddMax(level));
      if (i) assert.ok(b.n >= boards[i - 1].n && b.by <= boards[i - 1].by);
    });
    assert.equal(boards[0].n, 2);
    assert.equal(boards[89].n, oddMax(level));
    assert.equal(boards[0].by, 1);
    assert.equal(new Set(boards.map((b) => b.kind)).size, 3);
  }
  assert.ok(oddBoards(0, "x", 90)[89].by > oddBoards(1, "x", 90)[89].by && oddBoards(1, "x", 90)[89].by > oddBoards(2, "x", 90)[89].by);
});

test("Pfeilwirbel: all directions, more reversed arrows from level to level, and what a swipe means", () => {
  const share = LEVELS.map((level) => {
    const cards = arrowCards(level, `p-${level}`, 400);
    assert.equal(new Set(cards.map((c) => c.dir)).size, 4);
    cards.forEach((c, i) => i && assert.ok(c.dir !== cards[i - 1].dir || c.reverse !== cards[i - 1].reverse, `card ${i}`));
    return cards.filter((c) => c.reverse).length / cards.length;
  });
  assert.ok(share[0] > 0.1 && share[0] < share[1] && share[1] < share[2] && share[2] < 0.6, share.join());
  assert.equal(arrowAnswer({ dir: "up", reverse: false }), "up");
  assert.deepEqual((["up", "right", "down", "left"] as const).map((dir) => arrowAnswer({ dir, reverse: true })), ["down", "left", "up", "right"]);
  assert.equal(swipeDir(40, 10), "right");
  assert.equal(swipeDir(-40, 10), "left");
  assert.equal(swipeDir(10, 40), "down");
  assert.equal(swipeDir(-5, -40), "up");
  assert.equal(swipeDir(12, -15), null); // too short to tell
});

test("Ballonpuste: the balloon reaches the ring in its time, a perfect fit is 100 %, a fifth too big bursts", () => {
  for (const level of LEVELS) {
    for (let k = 0; k < 20; k++) {
      const list = balloons(level, `b-${level}-${k}`);
      assert.equal(list.length, BALLOONS);
      for (const b of list) {
        assert.ok(b.ring >= 46 && b.ring <= 80 && b.ring * BALLOON_BURST <= 96.1); // even the biggest bursts inside the field
        assert.ok(b.ms >= 1000 && b.ms <= 3500);
        assert.equal(balloonSize(b, 0), BALLOON_START);
        assert.ok(Math.abs(balloonSize(b, b.ms) - b.ring) < 1e-9);
        assert.ok(balloonSize(b, b.ms * 0.5) < b.ring && balloonSize(b, b.ms * 1.2) > b.ring);
      }
      if (level === 0) assert.ok(list.every((b) => b.bend === 1)); // for the youngest it grows evenly
    }
  }
  const b = { ring: 60, ms: 2000, bend: 1 };
  assert.equal(balloonPoints(b, 60), 100);
  assert.equal(balloonPoints(b, 57), 75);
  assert.equal(balloonPoints(b, 63), 75);
  assert.equal(balloonPoints(b, 60 * BALLOON_BURST), 0);
  assert.equal(balloonPoints(b, 10), 0);
});

test("Zeitgefühl: three different whole seconds, longer for older players, always after the clock has hidden", () => {
  for (const level of LEVELS) {
    for (let k = 0; k < 20; k++) {
      const list = clockTargets(level, `z-${level}-${k}`);
      assert.equal(list.length, CLOCK_ROUNDS);
      assert.equal(new Set(list).size, CLOCK_ROUNDS);
      assert.ok(list.every((n) => Number.isInteger(n) && n * 1000 >= CLOCK_SHOWN_MS * 3 && n <= 9));
    }
  }
  assert.equal(Math.max(...clockTargets(0, "a")), 5);
});

test("Doppelgänger: every picture exactly twice, more pairs from level to level", () => {
  for (const level of LEVELS) {
    const cards = pairCards(level, `d-${level}`), count = new Map<number, number>();
    for (const c of cards) count.set(c, (count.get(c) ?? 0) + 1);
    assert.equal(cards.length, pairCount(level) * 2);
    assert.equal(count.size, pairCount(level));
    assert.ok([...count.values()].every((n) => n === 2));
    assert.ok(cards.every((c) => c >= 0 && c < PICTURES));
    assert.notDeepEqual(cards, pairCards(level, "other"));
  }
  assert.deepEqual(LEVELS.map(pairCount), [6, 8, 10]);
});

test("Augenmaß: eight numbers, each on its line, none twice, written the way they are meant", () => {
  for (const level of LEVELS) {
    for (let k = 0; k < 30; k++) {
      const tasks = lineTasks(level, `l-${level}-${k}`);
      assert.equal(tasks.length, LINE_ROUNDS);
      tasks.forEach((t, i) => {
        assert.ok(linePlace(t) > 0 && linePlace(t) < 1);
        tasks.slice(0, i).forEach((o) => assert.ok(Math.abs(linePlace(o) - linePlace(t)) > 0.03));
        assert.match(lineText(t.value, t, "de"), t.form === "fraction" ? /^\d\/\d$/ : t.form === "percent" ? /^\d+\s%$/ : /^-?[\d.,]+$/);
      });
      if (level < 2) assert.ok(tasks.every((t) => t.form === "number" && Number.isInteger(t.value) && t.from === 0));
      if (level === 0) assert.ok(tasks.every((t) => t.to <= 20));
    }
  }
  const half = { from: 0, to: 1, value: 0.35 } as const;
  assert.equal(lineText(0.35, { ...half, form: "number" }, "de"), "0,35");
  assert.equal(lineText(0.35, { ...half, form: "percent" }, "de").replace(/\s/, " "), "35 %");
  assert.equal(lineText(0.375, { from: 0, to: 1, value: 0.375, form: "fraction", den: 8 }, "de"), "3/8");
  assert.equal(lineText(1, { from: 0, to: 1, value: 0.375, form: "fraction", den: 8 }, "de"), "1"); // the end of the line, not "8/8"
  assert.equal(linePoints(0), 100);
  assert.equal(linePoints(-0.05), 80);
  assert.equal(linePoints(0.4), 0);
});

test("the overview has four groups, none of them (nearly) empty", () => {
  for (const [id, name] of GROUPS) assert.ok(GAMES.filter((g) => g.group === id).length >= 4, name);
});

test("every text of the minigames has an English version", () => {
  for (const g of GAMES) for (const text of [g.name, g.skill, g.goal, ...(g.count ?? [])]) assert.ok(text in en, text);
  for (const text of [...GROUPS.map(([, name]) => name), ...Object.values(VIEW_NAME)]) assert.ok(text in en, text);
  // … and so has every text in the components: t("…") with a fixed string, and the names of the pictures and arrows
  const dir = new URL("../components/games/", import.meta.url);
  for (const file of readdirSync(dir)) {
    const code = readFileSync(new URL(file, dir), "utf8");
    for (const [, text] of code.matchAll(/\bt\((?:[^()"]*\? )?"([^"]+)"/g)) assert.ok(text in en, `${file}: ${text}`);
    for (const [, a, b] of code.matchAll(/\bt\([^()"]*\? "([^"]+)" : "([^"]+)"/g)) assert.ok(a in en && b in en, `${file}: ${a} / ${b}`);
    for (const [, text] of code.matchAll(/\[[A-Z]\w+, "([^"]+)", "#|: "(Pfeil [^"]+)"/g)) if (text) assert.ok(text in en, `${file}: ${text}`);
  }
});
