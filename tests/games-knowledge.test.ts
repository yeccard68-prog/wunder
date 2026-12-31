// The minigames about countries, events and words (lib/games-world.ts, -time.ts, -words.ts), and the two on imagination and
// rhythm (lib/games.ts).  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { BEAT_TAPS, GAMES, beatResult, beatTempos, feedGames, gameOfDay, gamesFor, mirrorCells, oneSided, turnCards, type Cell, type Level } from "../lib/games";
import { EVENTS, TIME_GAPS, TIME_PAIRS, earlier, timePairs, yearText } from "../lib/games-time";
import { SALAD_WORDS, WORDS, saladTasks, scramble } from "../lib/games-words";
import { rng } from "../lib/gamification";
import {
  COUNTRIES, FLAGS, SPOT_ROUNDS, VIEWS, alike, countryOf, flagRounds, flagUrl, kmTo, ringsOf, roundKm, spotPoints, spotTasks, viewOf, within, type RegionMap, type ViewId,
} from "../lib/games-world";

const LEVELS: Level[] = [0, 1, 2];
const seeds = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);
const map = JSON.parse(readFileSync("public/map/regions.json", "utf8")) as RegionMap;
const at = (lon: number, lat: number): [number, number] => [(lon + 180) * 50, (90 - lat) * 50];

test("the youngest get no game that asks for more than they know: not in the overview, the feed or as game of the day", () => {
  assert.equal(gamesFor(2).length, GAMES.length);
  assert.equal(gamesFor(1).length, GAMES.length);
  assert.deepEqual(GAMES.filter((g) => !gamesFor(0).includes(g)).map((g) => g.id), ["zeitreise"]);
  const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
  assert.ok(days.some((d) => gameOfDay(d).id === "zeitreise"));
  assert.ok(days.every((d) => gameOfDay(d, 0).id !== "zeitreise"));
  assert.ok(!feedGames({ ageBand: "6-9" }, days[0], "a").some((g) => g.id === "zeitreise"));
  assert.ok(feedGames({ ageBand: "16+" }, days[0], "a").some((g) => g.id === "zeitreise"));
});

// ---------- Flaggenparade ----------
test("every flag has its picture, and every country a name in both languages", () => {
  assert.ok(FLAGS.length > 180);
  for (const c of FLAGS) assert.ok(existsSync(`public${flagUrl(c)}`), c.iso);
  assert.equal(new Set(COUNTRIES.map((c) => c.iso)).size, COUNTRIES.length);
  for (const c of COUNTRIES) assert.ok(c.de && c.en && [1, 2, 3].includes(c.known) && "EFASNO".includes(c.part), c.iso);
});

test("Flaggenparade: four different flags, the answer once among them, no country asked twice, none that look alike", () => {
  for (const level of LEVELS)
    for (const seed of seeds(60)) {
      const rounds = flagRounds(level, seed);
      assert.equal(rounds.length, 40);
      assert.equal(new Set(rounds.map((r) => r.answer.iso)).size, 40);
      for (const { answer, options } of rounds) {
        assert.equal(new Set(options).size, 4);
        assert.ok(options.includes(answer));
        for (const o of options) assert.ok(o === answer || !alike(o, answer), `${o.iso} ${answer.iso}`);
        if (level === 0) assert.ok(options.every((o) => o.known === 1));
      }
      assert.ok(rounds.slice(0, 6).every((r) => r.answer.known === 1)); // the well-known ones first
    }
  // the answer is anywhere, not always in the same corner
  const places = seeds(50).flatMap((s) => flagRounds(2, s).map((r) => r.options.indexOf(r.answer)));
  for (const k of [0, 1, 2, 3]) assert.ok(places.filter((p) => p === k).length > places.length / 5);
});

// ---------- Punktlandung ----------
test("the map knows whose land it is", () => {
  const inside = (iso: string, lon: number, lat: number) => within(ringsOf(map.shapes[iso]), ...at(lon, lat));
  for (const [iso, lon, lat] of [["DE", 10, 51], ["FR", 2.5, 47], ["DK", 9.3, 56], ["UA", 31, 49], ["UA", 34.3, 45.3], ["BR", -50, -10], ["ZA", 24, -30], ["LS", 28.2, -29.5], ["JP", 138.5, 36.3], ["MX", -102, 23], ["CY", 33.2, 35.1]] as const)
    assert.ok(inside(iso, lon, lat), `${iso} ${lon} ${lat}`);
  assert.ok(!inside("RU", 34.3, 45.3)); // Crimea belongs to Ukraine
  assert.ok(!inside("ZA", 28.2, -29.5)); // Lesotho is a hole in South Africa
  assert.ok(!inside("DE", 2.5, 47));
});

test("Punktlandung: every country asked is on its section of the map, big enough, and undisputed", () => {
  for (const c of COUNTRIES.filter((c) => c.view)) {
    const v = viewOf(c.view as ViewId), rings = ringsOf(map.shapes[c.iso]);
    const main = rings.reduce((a, b) => (span(b) > span(a) ? b : a)), xs = main.map(([x]) => x * v.k), ys = main.map(([, y]) => y);
    // the biggest part of it lies (nearly) all inside the square that is shown
    const share = (lo: number, hi: number, from: number) => (Math.min(hi, from + v.size) - Math.max(lo, from)) / (hi - lo);
    assert.ok(share(Math.min(...xs), Math.max(...xs), v.x) > 0.8 && share(Math.min(...ys), Math.max(...ys), v.y) > 0.8, c.iso);
  }
  for (const iso of ["XK", "TW", "IL", "PS", "EH"]) assert.ok(!countryOf(iso)?.view, iso);
  assert.ok(COUNTRIES.filter((c) => c.view).length > 120);
  for (const v of Object.keys(VIEWS) as ViewId[]) for (const k of [1, 2, 3]) assert.ok(COUNTRIES.filter((c) => c.view === v && c.known === k).length >= (v === "E" && k === 3 ? 0 : 2), `${v} ${k}`);
});
const span = (r: [number, number][]) => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0));

test("Punktlandung: eight countries, two in a row on the same section", () => {
  for (const level of LEVELS)
    for (const seed of seeds(300)) {
      const tasks = spotTasks(level, seed);
      assert.equal(tasks.length, SPOT_ROUNDS);
      assert.equal(new Set(tasks.map((t) => t.country.iso)).size, SPOT_ROUNDS);
      for (const t of tasks) assert.equal(t.country.view, t.view);
      if (level === 0) assert.ok(tasks.every((t) => t.view === "E" && t.country.known === 1));
      else for (let i = 0; i < SPOT_ROUNDS; i += 2) assert.equal(tasks[i].view, tasks[i + 1].view);
    }
});

test("Punktlandung: 0 km inside, the way to the nearest border outside, and points that fall with it", () => {
  const de = ringsOf(map.shapes.DE), v = viewOf("E");
  assert.equal(kmTo(de, ...at(10, 51)), 0);
  const paris = kmTo(de, ...at(2.35, 48.86)), rome = kmTo(de, ...at(12.5, 41.9)); // about 290 and 620 km as the crow flies
  assert.ok(paris > 250 && paris < 330, String(paris));
  assert.ok(rome > 580 && rome < 660, String(rome));
  assert.equal(spotPoints(0, v), 100);
  assert.ok(spotPoints(5, v) <= 80 && spotPoints(5, v) >= 78);
  assert.ok(spotPoints(paris, v) > spotPoints(rome, v));
  assert.equal(spotPoints(5000, v), 0);
  assert.deepEqual([3, 44, 96, 274, 1234].map(roundKm), [10, 40, 100, 250, 1200]);
});

// ---------- Zeitreise ----------
test("Zeitreise: ten pairs of different events with a clear gap that narrows, the earlier one on either side", () => {
  assert.ok(EVENTS.length > 90);
  for (const e of EVENTS) assert.ok(e.de.length > 20 && e.en.length > 20 && Number.isInteger(e.year) && e.year !== 0 && e.year < 2020, e.de);
  for (const level of [1, 2] as const) {
    const sides: number[] = [];
    for (const seed of seeds(300)) {
      const pairs = timePairs(level, seed);
      assert.equal(pairs.length, TIME_PAIRS);
      assert.equal(new Set(pairs.flat()).size, 2 * TIME_PAIRS);
      pairs.forEach(([a, b], i) => assert.ok(Math.abs(a.year - b.year) >= TIME_GAPS[level][i], `${a.year} ${b.year}`));
      sides.push(...pairs.map(earlier));
    }
    const share = sides.reduce((a, b) => a + b, 0) / sides.length;
    assert.ok(share > 0.45 && share < 0.55, String(share));
  }
});

test("years read as one would write them, before Christ and roughly too", () => {
  assert.equal(yearText({ year: 1969, de: "", en: "" }, "de"), "1969");
  assert.equal(yearText({ year: 1450, about: true, de: "", en: "" }, "de"), "um 1450");
  assert.equal(yearText({ year: -600, about: true, de: "", en: "" }, "de"), "um 600 v. Chr.");
  assert.equal(yearText({ year: -600, about: true, de: "", en: "" }, "en"), "around 600 BC");
});

// ---------- Drehwurm ----------
test("Drehwurm: only figures that differ from their mirror image, and no long run of the same answer", () => {
  const L: Cell[] = [[0, 0], [0, 1], [0, 2], [1, 2]], T: Cell[] = [[0, 0], [1, 0], [2, 0], [1, 1]];
  assert.ok(oneSided(L) && !oneSided(T));
  assert.deepEqual(mirrorCells(L)[3], [-1, 2]);
  for (const level of LEVELS)
    for (const seed of seeds(40)) {
      const cards = turnCards(level, seed, 60);
      cards.forEach((c, i) => {
        assert.ok(oneSided(c.cells) && new Set(c.cells.map(String)).size === c.cells.length);
        assert.ok(c.angle >= 45 && c.angle <= 315 && (level > 0 || c.angle % 90 === 0));
        if (i >= 3) assert.ok(new Set(cards.slice(i - 3, i + 1).map((x) => x.mirrored)).size === 2);
      });
      const share = cards.filter((c) => c.mirrored).length / cards.length;
      assert.ok(share > 0.25 && share < 0.75);
    }
});

// ---------- Taktgefühl ----------
test("Taktgefühl: three clearly different tempos; the score is the distance from the beat, whichever way", () => {
  for (const level of LEVELS)
    for (const seed of seeds(100)) {
      const tempos = beatTempos(level, seed), sorted = [...tempos].sort((a, b) => a - b);
      assert.equal(tempos.length, 3);
      assert.ok(sorted[0] >= 430 && sorted[2] <= 970 && sorted[1] - sorted[0] >= 30 && sorted[2] - sorted[1] >= 30);
    }
  const even = Array.from({ length: BEAT_TAPS }, (_, i) => 1000 + i * 500);
  assert.deepEqual(beatResult(even, 500), { off: 0, drift: 0 });
  assert.deepEqual(beatResult(even, 520), { off: 20, drift: -20 }); // every gap 20 ms short: too fast
  assert.deepEqual(beatResult([0, 480, 1000, 1480, 2000], 500), { off: 20, drift: 0 }); // uneven, but on average in tempo
  assert.deepEqual(beatResult([], 500), { off: 0, drift: -500 }); // before the first tap: never shown
});

// ---------- Wortsalat ----------
test("Wortsalat: the word lists are clean – length by level, plain capitals, no word twice, no clue that gives it away", () => {
  const size = [[4, 6], [6, 8], [8, 10]];
  for (const lang of ["de", "en"] as const)
    for (const level of LEVELS) {
      const list = WORDS[lang][level];
      assert.ok(list.length >= 20, `${lang} ${level}`);
      assert.equal(new Set(list.map(([w]) => w)).size, list.length);
      for (const [word, clue] of list) {
        assert.match(word, lang === "de" ? /^[A-ZÄÖÜ]+$/ : /^[A-Z]+$/);
        assert.ok(word.length >= size[level][0] && word.length <= size[level][1], word);
        assert.ok(clue.length <= 60 && /[.?!”“]$/.test(clue), clue);
        assert.ok(!clue.toUpperCase().includes(word.slice(0, 5)), `${word}: ${clue}`);
      }
    }
});

test("Wortsalat: the shuffled letters never spell an ugly word", () => {
  const r = rng("ugly"), seen = (word: string, bad: RegExp) => Array.from({ length: 20_000 }, () => scramble(word, r).join("")).some((s) => bad.test(s));
  assert.ok(!seen("LIGHTHOUSE", /SHIT|SLUT/) && !seen("ASTRONAUT", /ANUS/) && !seen("FALLSCHIRM", /ARSCH/));
  assert.ok(seen("ASTRONAUT", /TAU/)); // harmless ones may come
});

test("Wortsalat: five words, all letters there and out of order", () => {
  for (const lang of ["de", "en"])
    for (const level of LEVELS)
      for (const seed of seeds(100)) {
        const tasks = saladTasks(level, seed, lang);
        assert.equal(new Set(tasks.map((t) => t.word)).size, SALAD_WORDS);
        for (const { word, tiles } of tasks) {
          assert.deepEqual([...tiles].sort(), [...word].sort());
          assert.ok(tiles.filter((c, i) => c !== word[i]).length > word.length / 2, `${tiles.join("")} ${word}`);
        }
      }
});
