import type { Item, UserState } from "./types";
import { categoryById, withSubtopics } from "./categories";
import { ACTIVITIES, personById } from "./people";
import { hash, rng, today } from "./gamification";
import { recentAccuracy, topicEngagement, unexplored } from "./engagement";
import { lastSeen, reviewDue } from "./seen";

// Deterministic, explainable "For You" ranking. No ML, no LLM calls.
// Every card carries the main reason it was picked.
const W = {
  interest: 4, // chosen during onboarding
  noInterest: -3,
  affinity: 3, // likes/saves in the category (normalised)
  gap: 3, // wrong answers in the category → more practice
  difficultyFit: 2,
  freshness: 3,
  popularity: 1, // secondary signal only
  engaged: 3, // lingers on the topic in the feed (from −1 to +1, see engagement.ts)
  home: 2, // about the learner's own country (from the device language, e.g. de-AT → AT; never stored)
};

/** Questions due for repetition: on average one card in REVIEW_EVERY is one of them, at random places. */
export const REVIEW_EVERY = 3;

export interface Ranked {
  item: Item;
  reason: string; // German text = translation key, may contain {placeholders}
  vars?: Record<string, string>;
}

/**
 * The difficulty that keeps learning in the "flow" zone (roughly 70–80 % right): overall accuracy sets the
 * level, the last few answers nudge it – a run of mistakes makes the next cards easier, a streak harder.
 */
export function targetDifficulty(state: UserState): number {
  const all = Object.values(state.answers);
  if (all.length < 5) return 1;
  const acc = all.filter((a) => a.correct).length / all.length;
  const base = acc > 0.8 ? 3 : acc > 0.55 ? 2 : 1;
  const recent = recentAccuracy(state);
  const nudge = recent === null ? 0 : recent >= 0.9 ? 1 : recent <= 0.5 ? -1 : 0;
  return Math.max(1, Math.min(3, base + nudge));
}

export function rankForYou(items: Item[], state: UserState, opts: { region?: string | null; seed?: string } = {}): Ranked[] {
  const r = rng(opts.seed ?? today());
  const byId = new Map(items.map((i) => [i.id, i]));
  const liked: Record<string, number> = {};
  const gaps: Record<string, number> = {};
  const bump = (m: Record<string, number>, cat: string | undefined, v: number) => cat && (m[cat] = (m[cat] ?? 0) + v);
  for (const id of state.likes) bump(liked, byId.get(id)?.categoryId, 1);
  for (const id of state.saves) bump(liked, byId.get(id)?.categoryId, 1.5);
  for (const id of state.hidden) bump(liked, byId.get(id)?.categoryId, -2);
  for (const a of Object.values(state.answers)) if (!a.correct) bump(gaps, a.categoryId, 1);

  const norm = (m: Record<string, number>) => Math.max(1, ...Object.values(m).map(Math.abs));
  const maxLiked = norm(liked);
  const maxGap = norm(gaps);
  const maxPop = Math.max(1, ...items.map((i) => i.popularity));
  const target = targetDifficulty(state);
  const hidden = new Set(state.hidden);
  const day = today();
  const now = Date.now();
  const chosen = new Set(withSubtopics(state.interests));

  const scored = items
    .filter((i) => !hidden.has(i.id))
    .map((item) => {
      const cat = categoryById(item.categoryId);
      const ageDays = (Date.now() - Date.parse(item.createdAt)) / 86_400_000;
      const parts: [number, string, Record<string, string>?][] = [
        [chosen.has(item.categoryId) ? W.interest : W.noInterest, "Passt zu deinen Themen"],
        [(W.affinity * (liked[item.categoryId] ?? 0)) / maxLiked, "Weil dir Ähnliches gefallen hat"],
        [(W.gap * (gaps[item.categoryId] ?? 0)) / maxGap, "Zum Üben: {topic}", { topic: cat.name }],
        [W.freshness * Math.exp(-ageDays / 10), "Neu"],
        [(W.popularity * item.popularity) / maxPop, "Gerade beliebt"],
        [W.engaged * topicEngagement(state, item.categoryId), "Weil dir Ähnliches gefallen hat"],
        [opts.region && item.countries?.includes(opts.region) ? W.home : 0, "Aus deiner Gegend"],
      ];
      const score =
        parts.reduce((n, [v]) => n + v, 0) +
        (item.kind === "question" ? W.difficultyFit * (1 - Math.abs(item.difficulty - target) / 2) : 1) +
        (hash(item.id + day) % 100) / 100; // small daily shuffle
      const [, reason, vars] = [...parts].sort((a, b) => b[0] - a[0])[0];
      return { item, reason, vars, score, rec: state.answers[item.id], at: lastSeen(state, item.id) };
    });
  const strip = ({ item, reason, vars }: Ranked): Ranked => ({ item, reason, vars });

  // 1. never seen, best first; questions due for repetition mixed in (soonest due first)
  const fresh = scored.filter((r) => !r.rec && r.at === null).sort((a, b) => b.score - a.score).map(strip);
  const reviews = scored
    .filter((r) => reviewDue(r.rec, now))
    .sort((a, b) => Date.parse(a.rec!.due!) - Date.parse(b.rec!.due!))
    .map((r): Ranked => ({ item: r.item, reason: "Zum Wiederholen: Hier lagst du daneben" }));
  const head = mixAtRandom(withDiscoveries(fresh, state, r), reviews, 1 / REVIEW_EVERY, r);
  // 2. seen but not answered – seen longest ago first
  const seen = scored.filter((r) => !r.rec && r.at !== null).sort((a, b) => a.at! - b.at!).map(strip);
  // answered questions stay out of the feed: known ones for good, wrong ones until their repetition is due
  // (they come back above as "Zum Wiederholen" and ask again – see KnowledgeCard)
  return [...head, ...seen];
}

/** Weaves `extra` into `main` at random places: each place takes the next of `extra` with probability `share`. */
function mixAtRandom(main: Ranked[], extra: Ranked[], share: number, r: () => number): Ranked[] {
  const out: Ranked[] = [];
  let a = 0, b = 0;
  while (a < main.length || b < extra.length) out.push(b < extra.length && (a >= main.length || r() < share) ? extra[b++] : main[a++]);
  return out;
}

/** On average one card in DISCOVER_EVERY comes from a topic the learner neither chose nor has seen much – so new interests can show. */
export const DISCOVER_EVERY = 7;
function withDiscoveries(ranked: Ranked[], state: UserState, r: () => number): Ranked[] {
  const chosen = new Set(withSubtopics(state.interests));
  const isNew = (x: Ranked) => !chosen.has(x.item.categoryId) && unexplored(state, x.item.categoryId) && !state.answers[x.item.id];
  const rest = ranked.filter((x) => !isNew(x));
  // one topic at a time: first the best card of every new topic, then the others in their order
  const offered = new Set<string>();
  const first: Ranked[] = [], later: Ranked[] = [];
  for (const x of ranked.filter(isNew)) {
    (offered.has(x.item.categoryId) ? later : first).push(x);
    offered.add(x.item.categoryId);
  }
  const order = [...first, ...later].map((x): Ranked => ({ ...x, reason: "Etwas Neues für dich", vars: undefined }));
  // the first few places belong to the learner's own topics
  return [...rest.slice(0, 3), ...mixAtRandom(rest.slice(3), order, 1 / DISCOVER_EVERY, r)];
}

/** Following feed: cards that people you follow have liked, newest activity first. */
export function rankFollowing(items: Item[], state: UserState): Ranked[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const seen = new Set<string>(state.hidden);
  const out: Ranked[] = [];
  for (const a of [...ACTIVITIES].sort((x, y) => x.hoursAgo - y.hoursAgo)) {
    const item = a.itemId && byId.get(a.itemId);
    if (a.type !== "like" || !item || seen.has(item.id) || !state.following.includes(a.userId)) continue;
    seen.add(item.id);
    out.push({ item, reason: "{name} gefällt das", vars: { name: personById(a.userId)!.name.split(" ")[0] } });
  }
  return out;
}
