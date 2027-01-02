// The start of the app: the copy of the content on the device and the learner's state joined with the server's.  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { blank, fromServer, noChanges, restored } from "../lib/account-state";
import { inOrder, PAGE, sinceOf, syncContent, usable, type Source, type Stored, type StoredQuestion, type Table } from "../lib/content-sync";
import type { ServerState } from "../lib/supabase";
import type { AnswerRecord } from "../lib/types";

const minute = (n: number) => new Date(Date.UTC(2027, 0, 1, 0, n)).toISOString();
const row = (id: string, created: number, updated = created, question = "?") => ({ id, question, created_at: minute(created), updated_at: minute(updated) }) as unknown as StoredQuestion;
/** A made-up server that counts how many rows it has to send. */
function server(questions: StoredQuestion[], videos: StoredQuestion[] = []) {
  const tables = { questions, videos } as Record<Table, StoredQuestion[]>;
  const sent = { rows: 0, ids: 0, calls: 0 };
  const give = <T,>(rows: T[]) => { sent.calls++; sent.rows += rows.length; return Promise.resolve(rows); };
  const source: Source = {
    columns: "a, b",
    count: async (t) => tables[t].length,
    page: (t, from, size) => give(inOrder(tables[t]).slice(from, from + size)),
    changed: (t, since) => give(tables[t].filter((r) => r.updated_at > since)),
    ids: async (t) => { sent.ids++; return tables[t].map((r) => r.id); },
  };
  return { tables, sent, source };
}
const many = Array.from({ length: 2 * PAGE + 37 }, (_, i) => row(`q${i}`, i % 90));

test("the first start loads everything once, newest first and in the same order on every device", async () => {
  const s = server(many, [row("v1", 3)]);
  const { stored, changed } = await syncContent(s.source, null);
  assert.ok(changed && usable(stored, "a, b"));
  assert.equal(s.sent.rows, many.length + 1);
  assert.deepEqual(stored.questions.map((q) => q.id), inOrder([...many].reverse()).map((q) => q.id));
  assert.ok(stored.questions[0].created_at > stored.questions.at(-1)!.created_at);
});

test("a later start only loads what has changed: new, rewritten and withdrawn cards", async () => {
  const s = server(many, [row("v1", 3)]);
  const first = (await syncContent(s.source, null)).stored;
  s.sent.rows = 0;
  const same = await syncContent(s.source, first);
  assert.equal(same.changed, false);
  assert.ok(s.sent.rows < 200, `${s.sent.rows} rows, only those of the last minutes again`);
  assert.equal(s.sent.ids, 0);

  s.tables.questions = [...many.filter((q) => q.id !== "q5" && q.id !== "q900").map((q) => (q.id === "q7" ? row("q7", 7, 500, "neu") : q)), row("fresh", 501)];
  const { stored, changed } = await syncContent(s.source, first);
  assert.ok(changed);
  assert.deepEqual(stored.questions.map((q) => q.id), inOrder(s.tables.questions).map((q) => q.id)); // as if loaded afresh
  assert.equal(stored.questions[0].id, "fresh");
  assert.equal(stored.questions.find((q) => q.id === "q7")!.question, "neu");
  assert.equal(s.sent.ids, 1); // the list of ids only when the number of cards does not add up
  assert.equal(first.questions.length, many.length); // the copy itself was not touched
});

test("a copy with holes, with other columns or without cards is not used", async () => {
  const s = server(many);
  const good = (await syncContent(s.source, null)).stored;
  for (const copy of [{ ...good, questions: good.questions.filter((q) => q.id !== "q80") }, { ...good, columns: "a" }, { ...good, questions: [] }] as Stored[]) {
    const { stored, changed } = await syncContent(s.source, copy);
    assert.ok(changed);
    assert.equal(stored.questions.length, many.length);
  }
  assert.ok(sinceOf(good.questions) < minute(89)); // a little overlap, for changes that took a while to be saved
});

const answer = (at: string, correct = true): AnswerRecord => ({ correct, at, categoryId: "math", difficulty: 1, box: null, due: null, reviews: 0, correctIndex: 0, explanation: "" });
const reply = (): ServerState => ({
  profile: { display_name: "Server", interests: ["math"], onboarded: true, goal_minutes: 10, motivation: null, is_private: true, locale: "en", age_band: "16+" },
  stats: { xp: 100, week_xp: 20, week_start: "2027-01-01", streak_current: 3, streak_best: 9, streak_last_date: "2027-01-02", today: "2027-01-02", today_answered: 4, challenge_date: null, challenge_score: null },
  progress: [{ question_id: "a", last_correct: true, review_box: null, review_due: null, successful_reviews: 0, updated_at: "2027-01-01T00:00:00Z", category_id: "math", difficulty: 1, correct_index: 2, explanation: "e" }],
  question_reactions: [{ question_id: "a", liked: true, saved: false, hidden: false, reported: false }, { question_id: "b", liked: true, saved: true, hidden: false, reported: false }],
  video_progress: [{ video_id: "v", plays: 7, completions: 2, liked: false, saved: true, hidden: false, reported: false }],
});

test("the server's state replaces the copy on the device, preferences of the device stay", () => {
  const local = { ...blank(), username: "Gerät", xp: 5, answers: { old: answer("x") }, likes: ["old"], settings: { ...blank().settings, theme: "dark" as const } };
  const s = fromServer(local, reply());
  assert.deepEqual([s.username, s.xp, s.goalMinutes, s.settings.locale, s.settings.theme], ["Server", 100, 10, "en", "dark"]);
  assert.deepEqual([Object.keys(s.answers), s.likes, s.saves, s.clipStats], [["a"], ["a", "b"], ["b", "v"], { v: { plays: 7, completed: 2 } }]);
});

test("what the learner does while the server is being asked survives the answer", () => {
  const asked = 1000, mine = noChanges();
  mine.answers.set("new", 1200).set("earlier", 900);
  mine.marks.set("b", Infinity).set("v", 1100).set("a", 500); // b is still being saved
  mine.stats = 1200;
  const local = { ...blank(), xp: 110, daily: { date: "2027-01-02", count: 5 }, answers: { new: answer("n"), earlier: answer("e") }, likes: ["c"], saves: ["b"], clipStats: { v: { plays: 8, completed: 3 } } };
  mine.marks.set("c", 1500);
  const s = fromServer(local, reply(), asked, mine);
  assert.deepEqual(Object.keys(s.answers).sort(), ["a", "new"]); // "earlier" was known to the server: gone there, gone here
  assert.deepEqual([s.xp, s.daily.count], [110, 5]);
  assert.deepEqual(s.likes, ["a", "c"]); // b was unliked here a moment ago, c liked
  assert.deepEqual(s.saves, ["b"]); // v was taken out of the saved ones
  assert.deepEqual(s.clipStats.v, { plays: 8, completed: 3 });
  assert.equal(s.username, "Server"); // the profile was not changed here
  mine.profile = 1300;
  assert.equal(fromServer({ ...local, username: "Neu" }, reply(), asked, mine).username, "Neu");
});

test("an older copy is completed with what came into the app later", () => {
  const old = { xp: 7, settings: { theme: "dark" } } as unknown as Parameters<typeof restored>[0];
  const s = restored(old);
  assert.deepEqual([s.xp, s.settings.theme, s.settings.locale, s.likes], [7, "dark", "de", []]);
});
