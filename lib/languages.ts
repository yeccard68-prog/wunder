// "Sprachreise": learning a language as a journey of ten stops with four short lessons each. One list of words and one of
// sentences in four languages (content/languages/*.json) serves every direction: German speakers learn Spanish, French or
// English, people using the app in English learn Spanish, French or German. This file holds the rules, without any
// screen: what a lesson asks, when a typed answer counts, when a word comes back and how two devices are joined.
// The texts are loaded only when someone opens the journey (lib/languages-content.ts).
import { BOX_MS, rng } from "./gamification";

export type Lang = "de" | "en" | "es" | "fr";
/** The first form is the one shown; all others count as right as well. */
type Forms = Record<Lang, string[]>;
/** pos: n = noun (with its article), v = verb, a = adjective or adverb, p = phrase, num = number. pic: an emoji, "num:7" or "svg:…" (components/languages/Picture.tsx). */
export type Word = Forms & { id: string; stop: number; lesson: number; pos: "n" | "v" | "a" | "p" | "num"; pic: string };
/** The first wording has the word for the gap in [brackets]; further wordings are right when the sentence is built. */
export type Sentence = Forms & { id: string; stop: number; lesson: number; gap?: string };
export interface Place { city: string; cityEn?: string; fact?: string; factEn?: string; source: string }
export interface Stop { n: number; name: string; nameEn: string; about: string; aboutEn: string; lessons: [string, string][]; places: Partial<Record<Lang, Place>> }
/** False friend: an English word that looks like a German one (`trap`) and means something else. */
export interface Friend { id: string; lesson: number; pic: string; en: string; means: string[]; trap: string; right: string[]; example: { en: string; de: string } }
export interface Idiom { id: string; lesson: number; pic: string; en: string; literal: string; means: string; wrong: string[]; gaps: string[]; example: { en: string; de: string } }
export interface LanguageContent { words: Word[]; sentences: Sentence[]; stops: Stop[]; friends: Friend[]; idioms: Idiom[] }

/** A new, shuffled list. */
function shuffle<T>(list: T[], r: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export const LANG_NAME: Record<Lang, string> = { de: "Deutsch", en: "Englisch", es: "Spanisch", fr: "Französisch" }; // keys for t()
export const sourceOf = (locale: string): Lang => (locale === "en" ? "en" : "de");
export const coursesFor = (locale: string): Lang[] => (sourceOf(locale) === "en" ? ["es", "fr", "de"] : ["es", "fr", "en"]);
export const STOPS = 10;
export const LESSONS = 4;
/** The extra lessons for advanced learners of English (from German): false friends and idioms, open from the start. */
export const EXTRAS = { friends: ["f1", "f2", "f3", "f4"], idioms: ["i1", "i2", "i3", "i4"] } as const;
export const EXTRA_NAME: Record<string, string> = { f1: "Kleine Fallen", f2: "Dinge und Berufe", f3: "Menschen beschreiben", f4: "Schwierige Fälle", i1: "Wetter und Natur", i2: "Tiere", i3: "Essen und Trinken", i4: "Körper und Alltag" };
export const hasExtras = (lang: Lang, from: Lang) => lang === "en" && from === "de";

// ---------- texts ----------
export const stopName = (s: Stop, from: Lang) => (from === "en" ? s.nameEn : s.name);
export const stopAbout = (s: Stop, from: Lang) => (from === "en" ? s.aboutEn : s.about);
export const lessonName = (s: Stop, lesson: number, from: Lang) => s.lessons[lesson - 1][from === "en" ? 1 : 0];
/** The town of a stop and what is worth knowing about it, in the learner's own language. */
export function placeOf(s: Stop, lang: Lang, from: Lang) {
  const p = s.places[lang]!;
  return { city: (from === "en" && p.cityEn) || p.city, fact: (from === "en" ? p.factEn : p.fact) ?? "", source: p.source };
}
export const sentenceText = (s: Sentence, lang: Lang) => s[lang][0].replace(/[[\]]/g, "");
const ARTICLE: Record<Lang, RegExp> = { de: /^(der|die|das) /i, en: /^(the|an?|to) /i, es: /^(el|la|los|las) /i, fr: /^(les? |la |l')/i };
const straight = (s: string) => s.replace(/[’‘`´]/g, "'");
/** A form without its article ("el mercado" → "mercado", "to eat" → "eat"). */
export const bare = (form: string, lang: Lang) => { const m = straight(form).match(ARTICLE[lang]); return m ? form.slice(m[0].length) : form; };
/** For comparing: small letters, no punctuation or hyphens, one kind of apostrophe. */
const tidy = (s: string) => straight(s).toLowerCase().replace(/[¿?¡!.,;:„“”"«»()–-]/g, " ").replace(/\s+/g, " ").trim();
/** … and without accents; ß and umlauts may also be written ss, ae, oe, ue. */
const flat = (s: string) => tidy(s).replace(/ß/g, "ss").replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "");
const umlauts = (s: string) => flat(tidy(s).replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue"));
const plain = (form: string, lang: Lang) => flat(bare(tidy(form), lang));

/** Letters that differ: 0, 1 (one letter wrong, missing, too many, or two swapped) or 2 = more. */
function apart(a: string, b: string): 0 | 1 | 2 {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1) return 2;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)) ? 1 : 2;
}
/** note: why a right answer still gets a remark – accents, a missing article or a small slip; "wrong-article" is not right. */
export interface Typed { ok: boolean; note?: "accent" | "article" | "typo" | "wrong-article"; best: string }
/**
 * Does what someone typed count? Small and capital letters and punctuation do not matter. Missing accents, a missing
 * article and one wrong letter in a longer word count, with a remark; a wrong article does not. `others` are the other words of the
 * course: whoever writes a different real word has not made a slip.
 */
export function checkTyped(input: string, forms: string[], lang: Lang, others: string[] = []): Typed {
  const given = tidy(input), best = forms[0];
  if (!given) return { ok: false, best };
  const article = (s: string) => straight(s).match(ARTICLE[lang])?.[0].trim().toLowerCase();
  const exact = forms.find((f) => tidy(f) === given);
  if (exact) return { ok: true, best: exact };
  const accent = forms.find((f) => flat(f) === flat(given) || umlauts(f) === flat(given));
  if (accent) return { ok: true, note: "accent", best: accent };
  const core = bare(given, lang), same = forms.find((f) => [plain(f, lang), umlauts(bare(f, lang))].includes(flat(core)));
  if (same) {
    const mine = article(given), needed = article(same) === "to" ? undefined : article(same); // "to eat" and "eat" are both fine
    if (mine && needed && mine !== needed) return { ok: false, note: "wrong-article", best: same };
    return { ok: true, ...(needed && !mine ? { note: "article" as const } : {}), best: same };
  }
  const taken = new Set(others.map((o) => plain(o, lang)));
  const near = forms.find((f) => plain(f, lang).length >= 5 && apart(flat(core), plain(f, lang)) === 1 && (!article(given) || article(given) === article(f)));
  return near && !taken.has(flat(core)) ? { ok: true, note: "typo", best: near } : { ok: false, best };
}

/** The words of a sentence without punctuation, the first one small (except the English "I"). */
export function tokens(text: string, lang: Lang): string[] {
  const list = text.replace(/[[\]]/g, "").split(/\s+/).map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter(Boolean);
  if (list[0] && !(lang === "en" && /^I(\b|’)/.test(list[0]))) list[0] = list[0][0].toLowerCase() + list[0].slice(1);
  return list;
}
export const builtRight = (s: Sentence, lang: Lang, chosen: string[]) => s[lang].some((v) => { const t = tokens(v, lang); return t.length === chosen.length && t.every((x, i) => x.toLowerCase() === chosen[i].toLowerCase()); });
export function gapOf(s: Sentence, lang: Lang) {
  const m = s[lang][0].match(/^(.*?)\[(.+?)\](.*)$/);
  return m ? { before: m[1], word: m[2], after: m[3] } : null;
}

// ---------- progress ----------
/** A word someone has met: [box, due]. Boxes 0–4 come back after 10 minutes, 1, 3, 7 and 21 days (as the questions do), box 5 = learned. `due` in minutes since 1970, for box 5 the minute it was learned. */
export type WordState = [box: number, due: number];
export interface CourseState { done: Record<string, string>; words: Record<string, WordState> } // done: lesson ("3.2", "f1") → day it was finished first
/** active: the language of the cards in the feed · feed: false = no such cards · quiet: nothing is read out on its own. */
export interface LanguageState { active?: Lang; feed?: boolean; quiet?: boolean; courses: Partial<Record<Lang, CourseState>> }

const MINUTE = 60_000;
export const LEARNED = BOX_MS.length;
const inBox = (box: number, now: number): WordState => (box >= LEARNED ? [LEARNED, Math.round(now / MINUTE)] : [box, Math.round((now + BOX_MS[box]) / MINUTE)]);
/** When a word was last answered (follows from box and due date). */
const answeredAt = ([box, due]: WordState) => due * MINUTE - (box < LEARNED ? BOX_MS[box] : 0);
const isDue = ([box, due]: WordState, now: number) => box < LEARNED && due * MINUTE <= now;

export const lessonKey = (stop: number, lesson: number) => `${stop}.${lesson}`;
export const courseState = (st: LanguageState | undefined, lang: Lang): CourseState => st?.courses[lang] ?? { done: {}, words: {} };
export const withCourse = (st: LanguageState | undefined, lang: Lang, course: CourseState): LanguageState => ({ ...st, courses: { ...st?.courses, [lang]: course } });
const FOUR = [1, 2, 3, 4];
export const lessonsDone = (c: CourseState, stop: number) => FOUR.filter((l) => c.done[lessonKey(stop, l)]).length;
export const stopOpen = (c: CourseState, stop: number) => stop === 1 || lessonsDone(c, stop) > 0 || lessonsDone(c, stop - 1) === LESSONS;
export const lessonOpen = (c: CourseState, stop: number, lesson: number) => stopOpen(c, stop) && (lesson === 1 || !!c.done[lessonKey(stop, lesson)] || !!c.done[lessonKey(stop, lesson - 1)]);
/** The first lesson not finished yet – null when the whole journey is done. */
export function nextLesson(c: CourseState): { stop: number; lesson: number } | null {
  for (let stop = 1; stop <= STOPS; stop++) for (const lesson of FOUR) if (!c.done[lessonKey(stop, lesson)]) return { stop, lesson };
  return null;
}
export const started = (c: CourseState) => Object.keys(c.done).length > 0;
/** Words to repeat now, longest overdue first. */
export const dueWords = (c: CourseState, now = Date.now()) => Object.keys(c.words).filter((id) => isDue(c.words[id], now)).sort((a, b) => c.words[a][1] - c.words[b][1]);
export const learnedWords = (c: CourseState) => Object.keys(c.words).length;

/** An answer to a word one has met: right when it was due → one box further; wrong → back to the start. */
export function answerWord(c: CourseState, id: string, correct: boolean, now = Date.now()): CourseState {
  const w = c.words[id];
  if (!w || (correct && !isDue(w, now))) return c;
  return { ...c, words: { ...c.words, [id]: inBox(correct ? w[0] + 1 : 0, now) } };
}
/** A finished lesson: its new words come back in ten minutes, what one knew already counts as an answer. */
export function finishLesson(c: CourseState, key: string, ids: string[], missed: string[], date: string, now = Date.now()): CourseState {
  let next: CourseState = { done: { ...c.done, [key]: c.done[key] ?? date }, words: { ...c.words } };
  for (const id of ids) next = next.words[id] ? answerWord(next, id, !missed.includes(id), now) : { ...next, words: { ...next.words, [id]: inBox(0, now) } };
  return next;
}
/** A stop skipped by a test: its lessons and those of all stops before it are done; its own words come back in a week, those missed in ten minutes. */
export function skipStop(c: CourseState, stop: number, ids: string[], missed: string[], date: string, now = Date.now()): CourseState {
  const words = { ...c.words }, done = { ...c.done };
  for (const id of ids) if (missed.includes(id)) words[id] = inBox(0, now); else words[id] ??= inBox(3, now);
  for (let n = 1; n <= stop; n++) for (const l of FOUR) done[lessonKey(n, l)] ??= date;
  return { done, words };
}
/** When the next word comes back (ms) – null while none is waiting. */
export function nextDue(c: CourseState, now = Date.now()): number | null {
  const waiting = Object.values(c.words).filter(([box, due]) => box < LEARNED && due * MINUTE > now).map(([, due]) => due * MINUTE);
  return waiting.length ? Math.min(...waiting) : null;
}
/** In how many days (0 = in ten minutes, null = learned) a word comes back. */
export const backIn = (w: WordState | undefined) => (!w || w[0] >= LEARNED ? null : Math.round(BOX_MS[w[0]] / 86_400_000));

/** Stored data as it came from the server or an older version: keeps what is valid, drops the rest. */
export function cleanLanguages(x: unknown): LanguageState {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>, out: LanguageState = { courses: {} };
  const langs = Object.keys(LANG_NAME) as Lang[];
  if (langs.includes(o.active as Lang)) out.active = o.active as Lang;
  if (o.feed === false) out.feed = false;
  if (o.quiet === true) out.quiet = true;
  for (const lang of langs) {
    const c = (o.courses as Record<string, Partial<CourseState>> | undefined)?.[lang];
    if (!c || typeof c !== "object") continue;
    const done = Object.entries(c.done ?? {}).filter(([k, v]) => /^(\d+\.[1-4]|[fi][1-4])$/.test(k) && typeof v === "string");
    const words = Object.entries(c.words ?? {}).filter(([, v]) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0) && v[0] <= LEARNED);
    out.courses[lang] = { done: Object.fromEntries(done), words: Object.fromEntries(words) };
  }
  return out;
}
/** Joins what two devices know: every finished lesson counts, for a word the later answer. The settings of `a` win. */
export function mergeLanguages(a: unknown, b: unknown): LanguageState {
  const x = cleanLanguages(a), y = cleanLanguages(b), out: LanguageState = { ...y, ...x, courses: {} };
  for (const lang of Object.keys(LANG_NAME) as Lang[]) {
    const c = x.courses[lang], d = y.courses[lang];
    if (!c || !d) { if (c ?? d) out.courses[lang] = (c ?? d)!; continue; }
    const done = { ...d.done }, words = { ...d.words };
    for (const [k, day] of Object.entries(c.done)) if (!done[k] || day < done[k]) done[k] = day;
    for (const [id, w] of Object.entries(c.words)) if (!words[id] || answeredAt(w) >= answeredAt(words[id])) words[id] = w;
    out.courses[lang] = { done, words };
  }
  return out;
}

// ---------- what a lesson asks ----------
/** ask: from = what does it mean · to = how do you say it · gap = which word is missing · means/right = false friends · idiom/idiom-gap. `id` = the word the answer counts for. */
export type Step =
  | { kind: "new"; word: Word }
  | { kind: "friend"; friend: Friend }
  | { kind: "idiom"; idiom: Idiom }
  | { kind: "choice"; ask: "from" | "to" | "gap" | "means" | "right" | "idiom" | "idiom-gap"; id: string; prompt: string; sub?: string; options: string[]; right: number; say?: string }
  | { kind: "hear"; word: Word; options: Word[]; right: number }
  | { kind: "pairs"; words: Word[]; order: number[] }
  | { kind: "build"; sentence: Sentence; tiles: string[] }
  | { kind: "type"; word: Word };
/** lang = the language being learned, from = the learner's own, voice = the device can read it out. */
export interface Course { content: LanguageContent; lang: Lang; from: Lang; voice: boolean }

/** Two words that share a form in either language cannot stand side by side as answers (bonjour = hello = good morning). */
const clash = (a: Word, b: Word, langs: Lang[]) => langs.some((l) => a[l].some((x) => b[l].some((y) => plain(x, l) === plain(y, l))));
/** n wrong answers for a word: same kind of word first, from the same stop first, none that would be right as well. */
export function wrongWords(word: Word, { content, lang, from }: Course, n: number, r: () => number): Word[] {
  const far = (w: Word) => (w.pos === word.pos ? 0 : 20) + Math.min(9, Math.abs(w.stop - word.stop)) + (w.stop > word.stop ? 1 : 0);
  const out: Word[] = [];
  for (const w of shuffle(content.words.filter((x) => x.id !== word.id), r).sort((a, b) => far(a) - far(b))) {
    if (out.length === n) break;
    if (![word, ...out].some((x) => clash(x, w, [lang, from]))) out.push(w);
  }
  return out;
}
function choose(right: string, wrong: string[], r: () => number) {
  const options = shuffle([right, ...wrong], r);
  return { options, right: options.indexOf(right) };
}
export function askMeaning(word: Word, c: Course, r: () => number): Step {
  return { kind: "choice", ask: "from", id: word.id, prompt: word[c.lang][0], say: word[c.lang][0], ...choose(word[c.from][0], wrongWords(word, c, 3, r).map((w) => w[c.from][0]), r) };
}
export function askWord(word: Word, c: Course, r: () => number): Step {
  return { kind: "choice", ask: "to", id: word.id, prompt: word[c.from][0], say: word[c.lang][0], ...choose(word[c.lang][0], wrongWords(word, c, 3, r).map((w) => w[c.lang][0]), r) };
}
/** Heard and recognised – or read, when the device has no voice for the language. */
function askSound(word: Word, c: Course, r: () => number): Step {
  if (!c.voice) return askMeaning(word, c, r);
  const options = shuffle([word, ...wrongWords(word, c, 3, r)], r);
  return { kind: "hear", word, options, right: options.indexOf(word) };
}
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
export function askGap(s: Sentence, c: Course, r: () => number): Step | null {
  const gap = gapOf(s, c.lang), word = c.content.words.find((w) => w.id === s.gap);
  if (!gap || !word) return null;
  const start = !/\p{L}/u.test(gap.before), whole = ARTICLE[c.lang].test(straight(gap.word)); // "to eat" in the gap → the others with "to" as well
  const form = (w: Word) => { const f = whole ? w[c.lang][0] : bare(w[c.lang][0], c.lang); return start ? upper(f) : f; };
  return { kind: "choice", ask: "gap", id: word.id, prompt: `${gap.before}___${gap.after}`, sub: sentenceText(s, c.from), say: sentenceText(s, c.lang), ...choose(gap.word, wrongWords(word, c, 3, r).map(form), r) };
}
/** The words for a round of pairs: all that cannot be confused – "salut" and "bonjour" would both fit "hallo". */
export function pairWords(list: Word[], c: Course): Word[] {
  const langs = [c.lang, c.from], clashes = (w: Word) => list.filter((x) => x !== w && clash(x, w, langs)).length;
  return [...list].sort((a, b) => clashes(a) - clashes(b)).reduce<Word[]>((out, w) => (out.some((x) => clash(x, w, langs)) ? out : [...out, w]), []);
}
/** A sentence that shows a word in use: the one with the word as its gap, otherwise one of the same stop that contains it. */
export function exampleFor(word: Word, c: Course): Sentence | null {
  const near = c.content.sentences.filter((s) => s.stop === word.stop), spaced = (s: string) => ` ${tidy(s).replace(/'/g, " ")} `; // with its accents: "là" is not "la"
  const other = (s: Sentence) => { const g = gapOf(s, c.lang); return g && word[c.lang].some((f) => flat(bare(f, c.lang)) === flat(bare(g.word, c.lang))); }; // "hasta mañana" (tomorrow) says nothing about "la mañana" (the morning)
  return near.find((s) => s.gap === word.id) ?? near.find((s) => !other(s) && word[c.lang].some((f) => spaced(sentenceText(s, c.lang)).includes(spaced(bare(f, c.lang))))) ?? null;
}
/** The words of the sentence plus two or three others of the stop that do not fit in. */
export function askBuild(s: Sentence, c: Course, r: () => number): Step {
  const need = tokens(s[c.lang][0], c.lang), used = new Set(s[c.lang].flatMap((v) => tokens(v, c.lang).map(flat)));
  const spare = shuffle(c.content.words.filter((w) => w.stop === s.stop && w.pos !== "p"), r).map((w) => bare(w[c.lang][0], c.lang)).filter((f) => !/[\s']/.test(straight(f)) && !used.has(flat(f)));
  return { kind: "build", sentence: s, tiles: shuffle([...need, ...spare.slice(0, need.length < 5 ? 3 : 2)], r) };
}
/** Words that can be typed on a phone without pain: one or two words, not too long. */
const typable = (w: Word, lang: Lang) => w[lang][0].length <= 16 && w[lang][0].split(" ").length <= 3;

export const lessonWords = (c: LanguageContent, stop: number, lesson?: number) => c.words.filter((w) => w.stop === stop && (!lesson || w.lesson === lesson));
export const lessonSentences = (c: LanguageContent, stop: number, lesson?: number) => c.sentences.filter((s) => s.stop === stop && (!lesson || s.lesson === lesson));

/** A lesson: six new words, shown and asked in turn, then pairs, two sentences, typing and a look back. About three minutes. */
export function lessonSteps(c: Course, stop: number, lesson: number, course: CourseState, seed: string): Step[] {
  const r = rng(`lektion-${c.lang}-${stop}.${lesson}-${seed}`);
  const [a, b, d, e, f, g] = lessonWords(c.content, stop, lesson), fresh = (word: Word): Step => ({ kind: "new", word });
  const six = [a, b, d, e, f, g], sentences = lessonSentences(c.content, stop, lesson);
  const gapFirst = [...sentences].sort((x, y) => Number(!!gapOf(y, c.lang)) - Number(!!gapOf(x, c.lang)));
  const back = shuffle(c.content.words.filter((w) => course.words[w.id] && !six.includes(w)), r).slice(0, 2);
  const typed = shuffle(six.filter((w) => typable(w, c.lang)), r).slice(0, 2);
  const pairs = pairWords(six, c);
  return [
    fresh(a), fresh(b), askMeaning(a, c, r), fresh(d), askSound(b, c, r), askWord(d, c, r),
    fresh(e), fresh(f), askMeaning(f, c, r), fresh(g), askSound(e, c, r), askWord(g, c, r),
    { kind: "pairs", words: pairs, order: shuffle(pairs.map((_, i) => i), r) },
    askGap(gapFirst[0], c, r) ?? askBuild(gapFirst[0], c, r),
    ...back.slice(0, 1).map((w) => askWord(w, c, r)),
    askBuild(gapFirst[1], c, r),
    ...typed.map((word): Step => ({ kind: "type", word })),
    ...back.slice(1).map((w) => askMeaning(w, c, r)),
  ];
}

const friendMeans = (f: Friend, all: Friend[], r: () => number): Step => ({ kind: "choice", ask: "means", id: f.id, prompt: f.en, say: f.en, ...choose(f.means[0], [f.trap, ...shuffle(all.filter((x) => x.id !== f.id && !f.means.includes(x.means[0]) && !f.means.includes(x.trap)), r).slice(0, 2).map((x) => x.means[0])], r) });
const friendRight = (f: Friend, all: Friend[], r: () => number): Step => ({ kind: "choice", ask: "right", id: f.id, prompt: f.trap, say: f.right[0], ...choose(f.right[0], [f.en, ...shuffle(all.filter((x) => x.id !== f.id && !f.right.includes(x.right[0]) && !f.right.includes(x.en)), r).slice(0, 2).map((x) => x.right[0])], r) });
const idiomText = (i: Idiom) => i.en.replace(/[[\]]/g, "");
const idiomMeans = (i: Idiom, r: () => number): Step => ({ kind: "choice", ask: "idiom", id: i.id, prompt: idiomText(i), say: idiomText(i), ...choose(i.means, i.wrong, r) });
const idiomGap = (i: Idiom, r: () => number): Step => ({ kind: "choice", ask: "idiom-gap", id: i.id, prompt: i.en.replace(/\[.+\]/, "___"), sub: i.means, say: idiomText(i), ...choose(i.en.match(/\[(.+)\]/)![1], i.gaps, r) });
export const sayIdiom = idiomText;

export const extraItems = (c: LanguageContent, key: string): (Friend | Idiom)[] => (key[0] === "f" ? c.friends : c.idioms).filter((x) => x.lesson === Number(key[1]));
/** An advanced lesson: six false friends or six idioms, each shown, asked and asked again the other way round. */
export function extraSteps(c: LanguageContent, key: string, seed: string): Step[] {
  const r = rng(`extra-${key}-${seed}`), steps: Step[] = [], list = extraItems(c, key);
  const card = (x: Friend | Idiom): Step => ("trap" in x ? { kind: "friend", friend: x } : { kind: "idiom", idiom: x });
  const first = (x: Friend | Idiom) => ("trap" in x ? friendMeans(x, c.friends, r) : idiomMeans(x, r));
  const second = (x: Friend | Idiom) => ("trap" in x ? friendRight(x, c.friends, r) : idiomGap(x, r));
  for (let i = 0; i < list.length; i += 2) {
    const two = list.slice(i, i + 2);
    steps.push(...two.map(card), ...shuffle(two, r).map(first));
  }
  return [...steps, ...shuffle([...list], r).map(second)];
}

/** One question for a word or an extra one has met; the further it has come, the harder the question. */
export function reviewStep(c: Course, id: string, box: number, r: () => number): Step | null {
  const word = c.content.words.find((w) => w.id === id);
  if (word) return box >= 3 && typable(word, c.lang) ? { kind: "type", word } : box === 2 ? askWord(word, c, r) : box === 1 ? askSound(word, c, r) : r() < 0.5 ? askMeaning(word, c, r) : askWord(word, c, r);
  const friend = c.content.friends.find((f) => f.id === id);
  if (friend) return box % 2 ? friendRight(friend, c.content.friends, r) : friendMeans(friend, c.content.friends, r);
  const idiom = c.content.idioms.find((i) => i.id === id);
  return idiom ? (box % 2 ? idiomGap(idiom, r) : idiomMeans(idiom, r)) : null;
}
export const REVIEW_MAX = 12;
/** A round of repetition: the words longest overdue, and at the end a sentence from a lesson one has done. */
export function reviewSteps(c: Course, course: CourseState, seed: string, now = Date.now()): Step[] {
  const r = rng(`wiederholen-${seed}`);
  const steps = dueWords(course, now).slice(0, REVIEW_MAX).flatMap((id) => reviewStep(c, id, course.words[id][0], r) ?? []);
  const known = c.content.sentences.filter((s) => course.done[lessonKey(s.stop, s.lesson)]);
  return steps.length >= 4 && known.length ? [...steps, askBuild(shuffle(known, r)[0], c, r)] : steps;
}
export const TEST_MISSES = 2;
/** The test that skips a stop: ten of its words and two sentences; at most two mistakes. */
export function testSteps(c: Course, stop: number, seed: string): Step[] {
  const r = rng(`test-${c.lang}-${stop}-${seed}`), words = shuffle([...lessonWords(c.content, stop)], r);
  const typed = words.filter((w) => typable(w, c.lang)).slice(0, 4), rest = words.filter((w) => !typed.includes(w)).slice(0, 6);
  const sentences = shuffle([...lessonSentences(c.content, stop)], r).slice(0, 2);
  return [...rest.map((w) => askWord(w, c, r)), ...typed.map((word): Step => ({ kind: "type", word })), ...sentences.map((s) => askBuild(s, c, r))];
}
/** What a step asks about, for the repetition: the word (or extra) a mistake counts for. */
export const stepWord = (s: Step): string | null => (s.kind === "choice" ? s.id : s.kind === "hear" || s.kind === "type" ? s.word.id : null);

// ---------- in the feed ----------
/** Cards in the feed only for people who have started a language (and have not switched the cards off). */
export interface LanguageBite { id: string; lang: Lang; seed: string; stop: number } // stop: whose town the closing fact is about
export const BITES = 40;
export const BITE_STEPS = 3;
export function languageBites(st: LanguageState | undefined, locale: string, seed: string): LanguageBite[] {
  const lang = st?.active;
  if (!lang || st.feed === false || !coursesFor(locale).includes(lang)) return [];
  const stops = shuffle(Array.from({ length: STOPS }, (_, i) => i + 1), rng(`orte-${seed}`)); // ten cards in a row tell ten different facts
  return Array.from({ length: BITES }, (_, i) => ({ id: `sprache-${lang}-${i}`, lang, seed: `${seed}-${i}`, stop: stops[i % STOPS] }));
}
/** Three short questions: words that are due first, then words one has met, then what the next lesson brings. */
export function biteSteps(c: Course, course: CourseState, seed: string, now = Date.now()): Step[] {
  const r = rng(`happen-${seed}`), due = dueWords(course, now).slice(0, 12), next = nextLesson(course) ?? { stop: STOPS, lesson: LESSONS };
  const met = shuffle(Object.keys(course.words).filter((id) => !due.includes(id)), r);
  const ahead = shuffle(lessonWords(c.content, next.stop, next.lesson).map((w) => w.id).filter((id) => !course.words[id]), r);
  const ids = [...shuffle(due, r).slice(0, BITE_STEPS), ...met.slice(0, 2), ...ahead, ...met.slice(2)].slice(0, BITE_STEPS);
  return ids.flatMap((id) => {
    const word = c.content.words.find((w) => w.id === id);
    return word ? (course.words[id] && r() < 0.5 ? askWord(word, c, r) : askMeaning(word, c, r)) : reviewStep(c, id, 0, r) ?? [];
  });
}
