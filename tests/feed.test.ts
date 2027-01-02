import assert from "node:assert/strict";
import test from "node:test";
import { animationsFor } from "../lib/animations";
import { forAudience } from "../lib/content";
import { demoContent } from "../lib/demo-content";
import { entryId, mixFeed } from "../lib/feed";
import type { UserState } from "../lib/types";

const { items, clips } = forAudience(demoContent(), "de", "16+");
const animations = animationsFor("de", "16+");
const ranked = items.map((item) => ({ item, reason: "Neu" }));
const state = (patch: Partial<UserState> = {}) => ({ hidden: [], clipStats: {}, answers: {}, ...patch }) as unknown as UserState;

test("combined feed: every card, clip and animation appears exactly once", () => {
  const feed = mixFeed(ranked, clips, animations, state());
  const ids = feed.map(entryId);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(feed.filter((e) => e.kind === "clip").length, clips.length);
  assert.equal(feed.filter((e) => e.kind === "animation").length, animations.length);
  // the check question of an animation is shown with the animation, not again as its own card
  assert.equal(feed.filter((e) => e.kind === "item").length, items.length - animations.length);
});

test("combined feed: watched clips and finished animations move to the back, hidden clips disappear", () => {
  const first = mixFeed(ranked, clips, animations, state(), [], [], [], [], [], [], "watched");
  const clip = first.find((e) => e.kind === "clip")!;
  const anim = first.find((e) => e.kind === "animation")!;
  if (clip.kind !== "clip" || anim.kind !== "animation") throw new Error("unexpected");
  const later = mixFeed(ranked, clips, animations, state({ clipStats: { [clip.clip.id]: { plays: 1, completed: 1 } }, answers: { [anim.animation.quizId!]: { correct: true } } } as unknown as Partial<UserState>), [], [], [], [], [], [], "watched");
  // at the back – the last, or just before the few of one topic that the topic rule (never three of one topic in a row) held back
  const tail = (kind: string) => later.filter((e) => e.kind === kind).slice(-3).map(entryId);
  assert.ok(tail("clip").includes(clip.clip.id), String(tail("clip")));
  assert.ok(tail("animation").includes(anim.animation.id), String(tail("animation")));
  const hidden = mixFeed(ranked, clips, animations, state({ hidden: [clip.clip.id] }));
  assert.ok(!hidden.some((e) => entryId(e) === clip.clip.id));
});

test("interactive graphics: a new order per visit, and one just seen rests for two weeks (hint #41)", async () => {
  const { visualsFor } = await import("../lib/visuals");
  const visuals = visualsFor("de", "16+"), now = Math.round(Date.now() / 1000);
  const shown = (s: UserState, seed: string) => mixFeed(ranked, clips, animations, s, [], visuals, [], [], [], [], seed).flatMap((e) => (e.kind === "visual" ? [e.visual.id] : []));
  const firsts = new Set(Array.from({ length: 20 }, (_, i) => shown(state(), `visit-${i}`)[0]));
  assert.ok(firsts.size >= 6, [...firsts].join());
  const id = visuals[0].id;
  assert.ok(!shown({ ...state(), seen: { [id]: now - 86400 } }, "a").includes(id));
  assert.ok(shown({ ...state(), seen: { [id]: now - 15 * 86400 } }, "a").includes(id));
});

test("combined feed: every interactive visualisation is in it; tried ones move to the back", async () => {
  const { visualsFor } = await import("../lib/visuals");
  const visuals = visualsFor("de", "16+");
  const feed = mixFeed(ranked, clips, animations, state(), [], visuals);
  assert.equal(feed.filter((e) => e.kind === "visual").length, visuals.length);
  // the rule against three entries of one topic in a row may pull a tried one forward among visuals of other topics,
  // so the order is checked among visuals of one topic, where that rule never reorders
  const same = visuals.filter((v) => v.categoryId === visuals[0].categoryId);
  assert.ok(same.length >= 2);
  const tried = mixFeed(ranked, clips, animations, { ...state(), visuals: [same[0].id] }, [], same, [], [], [], [], "feed-test");
  const order = tried.filter((e) => e.kind === "visual").map((e) => (e as { visual: { id: string } }).visual.id);
  assert.equal(order.at(-1), same[0].id);
});
