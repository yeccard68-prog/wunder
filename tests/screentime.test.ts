import { strict as assert } from "node:assert";
import { test } from "node:test";
import { durationText, extended, freshTime, isOver, LIMITS, minutesLeft, noticeOf, onDay, QUARTER, ringsAt, told, week, withLimit, type ScreenTime } from "../lib/screentime";

const day = "2027-01-02";
const used = (minutes: number, more: Partial<ScreenTime> = {}): ScreenTime => ({ ...freshTime(day), seconds: minutes * 60, ...more });
/** Uses the app for so many minutes in steps of five seconds and writes down what it says, and when. */
function use(s: ScreenTime, minutes: number) {
  const said: string[] = [];
  for (let i = 0; i < minutes * 12; i++) {
    s = { ...s, seconds: s.seconds + 5 };
    const n = noticeOf(s);
    if (!n) continue;
    said.push(`${n.kind} ${s.seconds / 60}`);
    if (n.kind === "soon") s = { ...s, soon: true };
    else if (n.kind === "quarter") s = told(s);
    else break; // the limit: nothing goes on before someone decides
  }
  return { s, said };
}

test("a note every 15 minutes, without a timer as well", () => {
  assert.deepEqual(use(freshTime(day), 50).said, ["quarter 15", "quarter 30", "quarter 45"]);
  assert.equal(minutesLeft(freshTime(day)), null);
  // whoever was away from the screen for the note gets one, not two
  assert.deepEqual(use(used(31), 10).said.length, 1);
});

test("the timer: a note before, the end, and not the quarter at the same moment", () => {
  const { s, said } = use(withLimit(freshTime(day), 30), 60);
  assert.deepEqual(said, ["quarter 15", "soon 25", "limit 30"]);
  assert.equal(minutesLeft(s), 0);
  assert.ok(isOver(s));
  // five more minutes: no second warning, then the end once more – and the quarter at 30 is not announced afterwards
  assert.deepEqual(use(extended(s, 5), 20).said, ["limit 35"]);
  assert.equal(minutesLeft(extended(s, 15)), 15);
  // "today without a timer": only the notes go on
  assert.deepEqual(use({ ...told(s), free: true }, 20).said, ["quarter 45"]);
});

test("every limit can be reached, the shortest without a superfluous warning", () => {
  for (const n of LIMITS.filter(Boolean)) assert.equal(use(withLimit(freshTime(day), n), n + 5).said.at(-1), `limit ${n}`);
  assert.deepEqual(use(withLimit(freshTime(day), 15), 20).said, ["soon 10", "limit 15"]);
  assert.equal(ringsAt(withLimit(freshTime(day), 0)), Infinity);
});

test("a new limit counts at once, and replaces an extension", () => {
  const s = withLimit(extended(withLimit(used(40), 30), 15), 45);
  assert.equal(minutesLeft(s), 5);
  assert.ok(isOver(withLimit(used(40), 30)), "a limit below the time already used rings straight away");
  assert.equal(noticeOf(withLimit(used(40), 0))?.kind, "quarter"); // switched off: the note is still due
});

test("a new day starts from zero and keeps the limit and the last days", () => {
  let s = { ...withLimit(used(61), 60), free: true };
  s = onDay(s, "2027-01-03");
  assert.deepEqual([s.seconds, s.told, s.free, s.limit, s.until, s.soon], [0, 0, false, 60, 0, false]);
  assert.deepEqual(s.days, { [day]: 61 });
  assert.equal(onDay(s, "2027-01-03"), s);
  for (let d = 4; d < 20; d++) s = { ...onDay(s, `2027-01-${String(d).padStart(2, "0")}`), seconds: d * 60 };
  assert.equal(Object.keys(s.days).length, 6);
  assert.deepEqual(week(s).map((d) => d.minutes), [13, 14, 15, 16, 17, 18, 19]);
  assert.equal(week(s).at(-1)!.date, "2027-01-19");
  // over the turn of a month, and with days on which the app was not opened
  assert.deepEqual(week({ ...used(3), days: { "2026-12-30": 7 } }).map((d) => `${d.date.slice(5)}:${d.minutes}`), ["12-27:0", "12-28:0", "12-29:0", "12-30:7", "12-31:0", "01-01:0", "01-02:3"]);
});

test("durations in words", () => {
  const t = (k: string, v: Record<string, string | number> = {}) => k.replace(/\{(\w+)\}/g, (_, n: string) => String(v[n]));
  assert.deepEqual([0, 1, 15, 60, 61, 90, 120].map((n) => durationText(n, t)), ["0 Minuten", "1 Minute", "15 Minuten", "1 Stunde", "1 Stunde 1 Minute", "1 Stunde 30 Minuten", "2 Stunden"]);
  assert.equal(QUARTER, 900);
});
