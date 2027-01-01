// "Sprachreise" (lib/languages.ts, content/languages/*.json): the texts, the questions of a lesson, typed answers, the
// repetition of words and joining two devices.  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTENT } from "../lib/languages-data";
import { pickVoice } from "../lib/speech";
import { mixFeed } from "../lib/feed";
import { BOX_MS, rng } from "../lib/gamification";
import type { UserState } from "../lib/types";
import en from "../lib/locales/en.json";
import {
  answerWord, askBuild, askGap, askMeaning, askWord, backIn, bare, biteSteps, BITES, builtRight, checkTyped, cleanLanguages, coursesFor, courseState, dueWords, exampleFor, EXTRA_NAME, EXTRAS, extraItems, extraSteps, finishLesson, gapOf, hasExtras, LANG_NAME,
  languageBites, LEARNED, LESSONS, lessonKey, lessonOpen, lessonsDone, lessonSentences, lessonSteps, lessonWords, mergeLanguages, nextDue, nextLesson, pairWords, placeOf, REVIEW_MAX, reviewStep, reviewSteps, sentenceText, skipStop, sourceOf, stepWord, STOPS,
  stopOpen, testSteps, tokens, withCourse, wrongWords,
  type Course, type CourseState, type Lang, type Step,
} from "../lib/languages";

const LANGS: Lang[] = ["de", "en", "es", "fr"];
const COURSES: Course[] = (["de", "en"] as Lang[]).flatMap((from) => coursesFor(from).map((lang) => ({ content: CONTENT, lang, from, voice: true })));
const { words, sentences, stops, friends, idioms } = CONTENT;
const NOW = Date.UTC(2027, 0, 5, 12), DAY = 86_400_000;
const empty: CourseState = { done: {}, words: {} };
const name = (c: Course) => `${c.from}→${c.lang}`;

test("ten stops with four lessons of six words and two sentences, in all four languages", () => {
  assert.equal(words.length, 240);
  assert.equal(sentences.length, 80);
  assert.equal(new Set(words.map((w) => w.id)).size, 240);
  assert.equal(new Set(sentences.map((s) => s.id)).size, 80);
  for (let stop = 1; stop <= STOPS; stop++) for (let lesson = 1; lesson <= LESSONS; lesson++) {
    assert.equal(lessonWords(CONTENT, stop, lesson).length, 6, `${stop}.${lesson}`);
    assert.equal(lessonSentences(CONTENT, stop, lesson).length, 2, `${stop}.${lesson}`);
  }
  for (const x of [...words, ...sentences]) for (const l of LANGS) {
    assert.ok(x[l].length >= 1, `${x.id} ${l}`);
    for (const f of x[l]) assert.ok(f.trim() === f && f.length > 0 && !/ {2}|"/.test(f), `${x.id} ${l}: ${f}`);
    assert.equal(new Set(x[l]).size, x[l].length, `${x.id} ${l}: a form twice`);
  }
});

test("nouns come with their article, English verbs with “to”, and every picture can be shown", () => {
  const article = { de: /^(der|die|das) /, es: /^(el|la|los|las) /, fr: /^(le |la |les |l’)/ };
  const drawings = [...readFileSync("components/languages/Picture.tsx", "utf8").matchAll(/^ {2}(\w+): (?:<Tag|\()/gm)].map((m) => m[1]);
  assert.deepEqual(drawings.sort(), ["cheap", "dear", "table", "window"]);
  for (const w of words) {
    if (w.pos === "n" && !w.pic.startsWith("svg:day")) for (const l of ["de", "es", "fr"] as const) for (const f of w[l]) assert.match(f, article[l], `${w.id} ${l}: ${f}`);
    if (w.pos === "v") for (const f of w.en) assert.match(f, /^to /, `${w.id}: ${f}`);
    const svg = w.pic.match(/^svg:(?:day([1-7])|(\w+))$/);
    if (w.pic.startsWith("svg:")) assert.ok(svg && (svg[1] || drawings.includes(svg[2])), w.pic);
    else if (w.pic.startsWith("num:")) assert.equal(w.pos, "num", w.id);
    else assert.match(w.pic, /\p{Extended_Pictographic}/u, w.id);
  }
});

test("a gap is the word of its lesson, in every language, and every variant of a sentence can be built", () => {
  const byId = new Map(words.map((w) => [w.id, w]));
  for (const s of sentences) {
    const gaps = LANGS.map((l) => gapOf(s, l));
    if (!s.gap) assert.deepEqual(gaps, [null, null, null, null], s.id);
    else {
      const w = byId.get(s.gap);
      assert.ok(w && w.stop === s.stop && w.lesson === s.lesson, `${s.id}: ${s.gap}`);
      // hunger: "I am hungry" has no gap in English
      for (const l of LANGS) if (gapOf(s, l)) assert.ok(w[l].some((f) => [f, bare(f, l)].some((x) => x.toLowerCase() === gapOf(s, l)!.word.toLowerCase())), `${s.id} ${l}: ${gapOf(s, l)!.word}`);
      assert.ok(gaps.filter(Boolean).length >= 3, s.id);
    }
    for (const l of LANGS) for (const v of s[l]) assert.ok(builtRight(s, l, tokens(v, l)), `${s.id} ${l}: ${v}`);
  }
});

test("every stop has a town with a fact in the language of its learners, and every text an English name", () => {
  assert.deepEqual(stops.map((s) => s.n), Array.from({ length: STOPS }, (_, i) => i + 1));
  for (const c of COURSES) for (const s of stops) {
    const p = placeOf(s, c.lang, c.from);
    assert.ok(p.city && p.fact.length > 40 && p.fact.length <= 165 && p.source, `${name(c)} ${s.n}`);
    assert.match(p.fact, /[.!?]$/);
  }
  for (const s of stops) assert.ok(s.name && s.nameEn && s.about && s.aboutEn && s.lessons.length === LESSONS && s.lessons.every((l) => l.length === 2 && l.every(Boolean)), String(s.n));
  for (const c of COURSES) assert.equal(new Set(stops.map((s) => placeOf(s, c.lang, c.from).city)).size, STOPS, name(c));
  for (const key of [...Object.values(LANG_NAME), ...Object.values(EXTRA_NAME)]) assert.ok(key in en, key);
});

test("false friends and idioms: four lessons of six each, only for English learned from German", () => {
  assert.equal(friends.length, 24);
  assert.equal(idioms.length, 24);
  for (const key of [...EXTRAS.friends, ...EXTRAS.idioms]) assert.equal(extraItems(CONTENT, key).length, 6, key);
  for (const f of friends) assert.ok(f.means.length && f.right.length && f.trap && !f.means.includes(f.trap) && !f.right.includes(f.en) && f.example.en.toLowerCase().includes(f.en.replace(/^(a|an|the|to) /, "").slice(0, 4).toLowerCase()), f.id);
  for (const i of idioms) assert.ok(/\[.+\]/.test(i.en) && i.wrong.length === 3 && i.gaps.length === 3 && !i.wrong.includes(i.means) && !i.gaps.includes(i.en.match(/\[(.+)\]/)![1]), i.id);
  assert.deepEqual(COURSES.filter((c) => hasExtras(c.lang, c.from)).map(name), ["de→en"]);
  const ids = [...words, ...friends, ...idioms].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, "an id must not stand for two things");
});

const options = (s: Step) => (s.kind === "choice" ? s.options : s.kind === "hear" ? s.options.map((w) => w.id) : []);
/** One question: four different answers of which only one is right. */
function checkChoice(s: Step | null, c: Course, where: string) {
  assert.ok(s && s.kind === "choice", where);
  assert.equal(s.options.length, 4, where);
  assert.equal(new Set(s.options.map((o) => o.toLowerCase())).size, 4, `${where}: ${s.options}`);
  const word = words.find((w) => w.id === s.id);
  if (!word || s.ask === "gap") return;
  // no other answer may be another way to say the same thing
  const to = s.ask === "from" ? c.from : c.lang, asked = s.ask === "from" ? c.lang : c.from;
  const fits = words.filter((w) => w[asked].some((f) => f.toLowerCase() === s.prompt.toLowerCase())).flatMap((w) => w[to].map((f) => f.toLowerCase()));
  s.options.forEach((o, i) => assert.equal(fits.includes(o.toLowerCase()), i === s.right, `${where}: ${s.prompt} → ${o}`));
}

test("every word can be asked in both directions, in every course, with exactly one right answer", () => {
  for (const c of COURSES) for (const w of words) for (const seed of ["a", "b", "c"]) {
    const r = rng(`${seed}-${w.id}`);
    checkChoice(askMeaning(w, c, r), c, `${name(c)} ${w.id} from`);
    checkChoice(askWord(w, c, r), c, `${name(c)} ${w.id} to`);
  }
});

test("gaps: four words of the same shape, and none of them another word for the right one", () => {
  for (const c of COURSES) for (const s of sentences) for (const seed of ["a", "b"]) {
    const step = askGap(s, c, rng(`${seed}-${s.id}`));
    assert.equal(!!step, !!gapOf(s, c.lang) && !!s.gap, s.id);
    if (!step || step.kind !== "choice") continue;
    checkChoice(step, c, `${name(c)} ${s.id}`);
    assert.equal(step.options[step.right], gapOf(s, c.lang)!.word);
    const withArticle = (o: string) => o.toLowerCase().replace(/’/g, "'") !== bare(o.toLowerCase(), c.lang).replace(/’/g, "'");
    step.options.forEach((o, i) => i !== step.right && withArticle(step.options[step.right]) === false && assert.equal(withArticle(o), false, `${name(c)} ${s.id}: ${step.options}`));
  }
});

test("sentences: the words needed are there, the spare ones fit no variant, the wrong order does not count", () => {
  for (const c of COURSES) for (const s of sentences) {
    const step = askBuild(s, c, rng(s.id));
    assert.ok(step.kind === "build");
    const need = tokens(s[c.lang][0], c.lang), left = [...step.tiles];
    for (const w of need) { const i = left.indexOf(w); assert.ok(i >= 0, `${name(c)} ${s.id}: ${w}`); left.splice(i, 1); }
    assert.ok(left.length >= 2 && left.length <= 3, `${name(c)} ${s.id}: ${left}`);
    const all = new Set(s[c.lang].flatMap((v) => tokens(v, c.lang).map((x) => x.toLowerCase())));
    for (const w of left) assert.ok(!all.has(w.toLowerCase()), `${name(c)} ${s.id}: ${w}`);
    assert.ok(builtRight(s, c.lang, need));
    assert.ok(!builtRight(s, c.lang, need.slice(1)) && !builtRight(s, c.lang, [...need, left[0]]));
    if (need.length > 1 && !s[c.lang].some((v) => tokens(v, c.lang).join(" ").toLowerCase() === [...need].reverse().join(" ").toLowerCase())) assert.ok(!builtRight(s, c.lang, [...need].reverse()), s.id);
  }
});

test("typed answers: capitals, punctuation, accents, articles and one slip are forgiven, a wrong article or word is not", () => {
  const word = (id: string) => words.find((w) => w.id === id)!;
  const others = (id: string, l: Lang) => words.filter((w) => w.id !== id).flatMap((w) => w[l]);
  const say = (input: string, id: string, l: Lang) => { const r = checkTyped(input, word(id)[l], l, others(id, l)); return r.ok ? (r.note ?? "ok") : (r.note ?? "no"); };
  assert.equal(say("el mercado", "market", "es"), "ok");
  assert.equal(say("  El Mercado. ", "market", "es"), "ok");
  assert.equal(say("mercado", "market", "es"), "article");
  assert.equal(say("la mercado", "market", "es"), "wrong-article");
  assert.equal(say("el mercdo", "market", "es"), "typo");
  assert.equal(say("el merca", "market", "es"), "no");
  assert.equal(say("el cafe", "coffee", "es"), "accent");
  assert.equal(say("cafe", "coffee", "es"), "article");
  assert.equal(say("l'hôtel", "hotel", "fr"), "ok");
  assert.equal(say("l’hotel", "hotel", "fr"), "accent");
  assert.equal(say("la soeur", "sister", "fr"), "accent");
  assert.equal(say("là bas", "there", "fr"), "ok");
  assert.equal(say("la bas", "there", "fr"), "accent");
  assert.equal(say("die Tuer", "door", "de"), "accent");
  assert.equal(say("die tur", "door", "de"), "accent");
  assert.equal(say("das Tür", "door", "de"), "wrong-article");
  assert.equal(say("eat", "eat", "en"), "ok");
  assert.equal(say("to eat", "eat", "en"), "ok");
  assert.equal(say("the door", "door", "en"), "ok");
  assert.equal(say("dor", "door", "en"), "no", "too short for a slip");
  assert.equal(say("", "door", "en"), "no");
  assert.equal(say("la casa", "door", "es"), "no");
  // one letter away, but a different word of the course: not a slip
  assert.equal(checkTyped("zehn", ["sehen"], "de", ["zehn"]).ok, false);
  assert.equal(checkTyped("la pera", ["la perla"], "es", ["la pera"]).ok, false);
  for (const c of COURSES) for (const w of words) for (const f of w[c.lang]) assert.equal(checkTyped(f, w[c.lang], c.lang, others(w.id, c.lang)).ok, true, `${name(c)} ${w.id}: ${f}`);
});

test("pairs: no two words on the board that would fit the same partner", () => {
  for (const c of COURSES) for (let stop = 1; stop <= STOPS; stop++) for (let lesson = 1; lesson <= LESSONS; lesson++) {
    const six = lessonWords(CONTENT, stop, lesson), list = pairWords(six, c);
    assert.ok(list.length >= 4, `${name(c)} ${stop}.${lesson}: ${list.length}`);
    for (const a of list) for (const b of list) if (a !== b) for (const l of [c.lang, c.from]) assert.ok(!a[l].some((f) => b[l].some((g) => bare(f, l).toLowerCase() === bare(g, l).toLowerCase())), `${name(c)} ${a.id} / ${b.id}`);
  }
});

test("a lesson shows each new word before it asks for it, asks for every one and ends with sentences and typing", () => {
  for (const c of [...COURSES, { ...COURSES[0], voice: false }]) for (let stop = 1; stop <= STOPS; stop++) for (let lesson = 1; lesson <= LESSONS; lesson++) {
    const where = `${name(c)} ${stop}.${lesson}`, six = lessonWords(CONTENT, stop, lesson).map((w) => w.id);
    const steps = lessonSteps(c, stop, lesson, { done: {}, words: { hello: [1, 0], bread: [0, 0], dog: [2, 0] } }, "x");
    assert.ok(steps.length >= 17 && steps.length <= 21, `${where}: ${steps.length}`);
    const shown = new Set<string>(), asked = new Set<string>();
    for (const s of steps) {
      if (s.kind === "new") shown.add(s.word.id);
      const id = stepWord(s);
      if (id && six.includes(id)) { assert.ok(shown.has(id), `${where}: ${id} is asked before it is shown`); asked.add(id); }
      if (s.kind === "choice" || s.kind === "hear") assert.equal(new Set(options(s)).size, 4, where);
    }
    assert.deepEqual([...shown].sort(), [...six].sort(), where);
    assert.deepEqual([...asked].sort(), [...six].sort(), where);
    assert.equal(steps.filter((s) => s.kind === "pairs").length, 1);
    assert.equal(steps.filter((s) => s.kind === "build" || (s.kind === "choice" && s.ask === "gap")).length, 2, where);
    assert.ok(steps.some((s) => s.kind === "type"), where);
    assert.equal(steps.some((s) => s.kind === "hear"), c.voice, where);
    assert.deepEqual(steps, lessonSteps(c, stop, lesson, { done: {}, words: { hello: [1, 0], bread: [0, 0], dog: [2, 0] } }, "x"), "the same seed gives the same lesson");
  }
});

test("extras: each false friend and idiom is shown, asked and asked the other way round", () => {
  for (const key of [...EXTRAS.friends, ...EXTRAS.idioms]) {
    const steps = extraSteps(CONTENT, key, "s");
    assert.equal(steps.length, 18, key);
    for (const x of extraItems(CONTENT, key)) assert.equal(steps.filter((s) => stepWord(s) === x.id).length, 2, x.id);
    for (const s of steps) if (s.kind === "choice") {
      assert.ok(s.options.length === 4 && new Set(s.options).size === 4, `${key} ${s.id}: ${s.options}`);
      const f = friends.find((y) => y.id === s.id);
      if (f) s.options.forEach((o, i) => assert.equal((s.ask === "means" ? f.means : f.right).includes(o), i === s.right, `${f.id}: ${o}`));
    }
  }
});

test("an example sentence contains the word it is shown with", () => {
  for (const c of COURSES) {
    let n = 0;
    for (const w of words) {
      const s = exampleFor(w, c);
      if (!s) continue;
      n++;
      if (s.gap !== w.id) assert.ok(w[c.lang].some((f) => sentenceText(s, c.lang).toLowerCase().includes(bare(f, c.lang).toLowerCase())), `${name(c)} ${w.id}: ${sentenceText(s, c.lang)}`);
    }
    assert.ok(n >= 90, `${name(c)}: ${n}`);
  }
});

test("repetition: ten minutes, one, three, seven and 21 days, then learned; a mistake starts over", () => {
  let c = finishLesson(empty, "1.1", ["hello", "thanks"], ["thanks"], "2027-01-05", NOW);
  assert.deepEqual(c.done, { "1.1": "2027-01-05" });
  assert.deepEqual(dueWords(c, NOW), []);
  assert.equal(nextDue(c, NOW), NOW + BOX_MS[0]);
  let now = NOW + BOX_MS[0];
  assert.deepEqual(dueWords(c, now).sort(), ["hello", "thanks"]);
  const days = [1, 3, 7, 21];
  for (let i = 0; i < 4; i++) {
    c = answerWord(c, "hello", true, now);
    assert.equal(c.words.hello[0], i + 1);
    assert.equal(backIn(c.words.hello), days[i]);
    assert.equal(answerWord(c, "hello", true, now + 1000), c, "answered again before it is due: nothing changes");
    now += days[i] * DAY;
    assert.ok(dueWords(c, now).includes("hello"), String(i));
  }
  c = answerWord(c, "hello", true, now);
  assert.equal(c.words.hello[0], LEARNED);
  assert.equal(backIn(c.words.hello), null);
  assert.ok(!dueWords(c, now + 999 * DAY).includes("hello"));
  c = answerWord(c, "thanks", false, now);
  assert.equal(c.words.thanks[0], 0);
  assert.equal(backIn(c.words.thanks), 0);
  assert.equal(answerWord(c, "dog", true, now), c, "a word not met yet is not scheduled");
  // the lesson once more, later: known words count as answered, the first day stays
  const again = finishLesson(c, "1.1", ["hello", "thanks"], [], "2027-02-20", now + DAY);
  assert.equal(again.done["1.1"], "2027-01-05");
  assert.equal(again.words.thanks[0], 1);
});

test("the way: one lesson opens the next, four open the next stop, a test opens everything up to its stop", () => {
  let c = empty;
  assert.deepEqual(nextLesson(c), { stop: 1, lesson: 1 });
  assert.ok(stopOpen(c, 1) && !stopOpen(c, 2) && lessonOpen(c, 1, 1) && !lessonOpen(c, 1, 2));
  for (let l = 1; l <= LESSONS; l++) {
    assert.ok(lessonOpen(c, 1, l));
    c = finishLesson(c, lessonKey(1, l), lessonWords(CONTENT, 1, l).map((w) => w.id), [], "2027-01-05", NOW);
  }
  assert.ok(stopOpen(c, 2) && lessonOpen(c, 2, 1) && !lessonOpen(c, 2, 2) && !stopOpen(c, 3));
  assert.deepEqual(nextLesson(c), { stop: 2, lesson: 1 });
  const ids = lessonWords(CONTENT, 4).map((w) => w.id), t = skipStop(c, 4, ids, ["bus"], "2027-01-06", NOW);
  for (let n = 1; n <= 4; n++) assert.equal(lessonsDone(t, n), LESSONS);
  assert.deepEqual(nextLesson(t), { stop: 5, lesson: 1 });
  assert.equal(backIn(t.words.bus), 0);
  assert.equal(backIn(t.words.train), 7);
  assert.equal(t.done["1.1"], "2027-01-05");
  let all = empty;
  for (let n = 1; n <= STOPS; n++) all = skipStop(all, n, [], [], "2027-01-06", NOW);
  assert.equal(nextLesson(all), null);
});

test("a round of repetition: the longest overdue first, twelve at most, and the test of a stop has twelve questions", () => {
  const c = COURSES[0], met = words.slice(0, 30), state: CourseState = { done: { "1.1": "2027-01-01" }, words: Object.fromEntries(met.map((w, i) => [w.id, [i % 5, Math.round(NOW / 60_000) - 100 + i]])) };
  const steps = reviewSteps(c, state, "s", NOW);
  assert.deepEqual(steps.slice(0, REVIEW_MAX).map(stepWord), met.slice(0, REVIEW_MAX).map((w) => w.id));
  assert.equal(steps.length, REVIEW_MAX + 1);
  assert.equal(steps.at(-1)!.kind, "build");
  assert.deepEqual(reviewSteps(c, empty, "s", NOW), []);
  for (const course of COURSES) for (let n = 1; n <= STOPS; n++) {
    const t = testSteps(course, n, "s");
    assert.equal(t.length, 12, `${name(course)} ${n}`);
    assert.equal(new Set(t.map((s) => stepWord(s) ?? (s.kind === "build" ? s.sentence.id : ""))).size, 12);
    assert.ok(t.filter((s) => s.kind === "type").length >= 2);
  }
  for (const course of COURSES.filter((x) => hasExtras(x.lang, x.from))) for (const x of [...friends, ...idioms]) for (const box of [0, 1, 2, 3, 4]) assert.equal(stepWord(reviewStep(course, x.id, box, rng("s"))!), x.id);
  assert.equal(reviewStep(c, "gibtsnicht", 0, rng("s")), null);
});

test("two devices: every finished lesson counts, for a word the later answer, the own settings win", () => {
  const phone = withCourse({ active: "es", quiet: true, courses: {} }, "es", finishLesson(empty, "1.1", ["hello", "thanks"], [], "2027-01-05", NOW));
  const answered = answerWord(courseState(phone, "es"), "hello", true, NOW + DAY);
  const tablet = withCourse(withCourse({ active: "fr", feed: false, courses: {} }, "es", { done: { "1.1": "2027-01-04", "1.2": "2027-01-06" }, words: { ...answered.words, yes: [0, 5] } }), "fr", finishLesson(empty, "1.1", ["hello"], [], "2027-01-06", NOW));
  const m = mergeLanguages(phone, tablet);
  assert.deepEqual(m.courses.es!.done, { "1.1": "2027-01-04", "1.2": "2027-01-06" });
  assert.equal(m.courses.es!.words.hello[0], 1, "the later answer wins");
  assert.deepEqual(m.courses.es!.words.yes, [0, 5]);
  assert.deepEqual(m.courses.fr, tablet.courses.fr);
  assert.ok(m.active === "es" && m.quiet === true && m.feed === false);
  // a mistake made later beats the further box
  const later = withCourse(undefined, "es", answerWord(answered, "hello", false, NOW + 2 * DAY));
  assert.equal(mergeLanguages(phone, later).courses.es!.words.hello[0], 0);
  // joining is the same from both sides and changes nothing the second time
  assert.deepEqual(mergeLanguages(tablet, phone).courses, m.courses);
  assert.deepEqual(mergeLanguages(m, tablet), m);
  assert.deepEqual(mergeLanguages(m, null), m);
  assert.deepEqual(mergeLanguages(null, null), { courses: {} });
});

test("stored data from elsewhere: what is broken is dropped, the rest kept", () => {
  for (const x of [null, undefined, 5, "x", [], {}, { courses: null }, { courses: { es: 7 } }, { active: "xx" }]) assert.deepEqual(cleanLanguages(x), { courses: {} });
  const c = cleanLanguages({ active: "fr", feed: "no", courses: { es: { done: { "1.1": "2027-01-05", "1.9": "2027-01-05", f1: "2027-01-05", x: "y", "2.1": 3 }, words: { a: [0, 5], b: [9, 5], c: [1], d: "x", e: [1, -3], f: [5, 7] } }, it: { done: {}, words: {} } } });
  assert.deepEqual(c, { active: "fr", courses: { es: { done: { "1.1": "2027-01-05", f1: "2027-01-05" }, words: { a: [0, 5], f: [5, 7] } } } });
  // everything learned in three languages still fits into the 60 kB the server takes
  const full: CourseState = { done: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`${Math.floor(i / 4) + 1}.${(i % 4) + 1}`, "2027-01-05"])), words: Object.fromEntries([...words, ...friends, ...idioms].map((w) => [w.id, [4, 29_999_999]])) };
  assert.ok(JSON.stringify({ active: "es", courses: { es: full, fr: full, en: full, de: full } }).length < 50_000);
});

test("in the feed: only for someone learning a language, three questions, due words first, ten different towns in a row", () => {
  assert.deepEqual(languageBites(undefined, "de", "s"), []);
  assert.deepEqual(languageBites({ courses: {} }, "de", "s"), []);
  assert.deepEqual(languageBites({ active: "es", feed: false, courses: {} }, "de", "s"), []);
  assert.deepEqual(languageBites({ active: "en", courses: {} }, "en", "s"), [], "English is no course for people who use the app in English");
  const bites = languageBites({ active: "es", courses: {} }, "de", "s");
  assert.equal(bites.length, BITES);
  assert.equal(new Set(bites.map((b) => b.id)).size, BITES);
  assert.equal(new Set(bites.slice(0, 10).map((b) => b.stop)).size, 10);
  const c = COURSES[0], state: CourseState = { done: { "1.1": "2027-01-01" }, words: { hello: [0, 1], thanks: [0, 2], yes: [0, 3], dog: [3, Math.round(NOW / 60_000) + 999] } };
  for (const b of bites) {
    const steps = biteSteps(c, state, b.seed, NOW);
    assert.equal(steps.length, 3);
    assert.deepEqual(steps.map(stepWord).sort(), ["hello", "thanks", "yes"]);
    for (const s of steps) checkChoice(s, c, b.id);
  }
  for (const course of COURSES) {
    const steps = biteSteps(course, empty, "s", NOW), first = lessonWords(CONTENT, 1, 1).map((w) => w.id);
    assert.equal(steps.length, 3);
    assert.ok(steps.every((s) => first.includes(stepWord(s)!)), "someone who has met nothing yet gets words of the next lesson");
  }
  const user = { hidden: [], answers: {}, clipStats: {}, interests: [], signals: undefined, seen: {} } as unknown as UserState;
  const count = (list: typeof bites) => mixFeed([], [], [], user, [], [], [], [], [], [], "s", [], [], list).filter((e) => e.kind === "language").length;
  assert.equal(count([]), 0);
  assert.equal(count(bites), BITES);
});

test("the voice: only one that is on the device, the usual country first", () => {
  const v = (lang: string, localService: boolean, name = lang) => ({ lang, localService, name });
  assert.equal(pickVoice([v("es-ES", false)], "es"), null, "a voice from the net would send the text away");
  assert.equal(pickVoice([v("fr-FR", true), v("es-MX", true), v("es_ES", true)], "es")?.lang, "es_ES");
  assert.equal(pickVoice([v("es-AR", true), v("es-MX", true)], "es")?.lang, "es-MX");
  assert.equal(pickVoice([v("en-US", true), v("en-GB", true)], "en")?.lang, "en-GB");
  assert.equal(pickVoice([v("fr-BE", true)], "fr")?.lang, "fr-BE");
  assert.equal(pickVoice([], "de"), null);
});

test("who learns what: three languages from German, three from English, never one's own", () => {
  assert.deepEqual(coursesFor("de"), ["es", "fr", "en"]);
  assert.deepEqual(coursesFor("en"), ["es", "fr", "de"]);
  for (const c of COURSES) assert.notEqual(c.lang, c.from);
  assert.equal(sourceOf("de"), "de");
  assert.equal(wrongWords(words[0], COURSES[0], 3, rng("s")).length, 3);
});
