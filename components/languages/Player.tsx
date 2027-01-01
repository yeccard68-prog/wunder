"use client";

// A lesson, an extra for advanced learners, a round of repetition or the test of a stop, on the whole screen: one step at
// a time, and what went wrong comes again at the end. What has been learned is stored here (rules: lib/languages.ts).
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Check, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import HintButton from "@/components/HintButton";
import { Bar, Button, Sheet, tint } from "@/components/ui";
import { today } from "@/lib/gamification";
import {
  answerWord, courseState, dueWords, extraItems, extraSteps, finishLesson, LANG_NAME, LESSONS, lessonKey, lessonName, lessonsDone, lessonSteps, lessonWords, nextLesson, placeOf, reviewSteps, skipStop, started, stepWord, testSteps, TEST_MISSES, withCourse,
  type Course, type CourseState, type Step,
} from "@/lib/languages";
import { hush } from "@/lib/speech";
import { useStore, useT } from "@/lib/store";
import { PlaceFact } from "./PlaceFact";
import Picture from "./Picture";
import StepView, { SpeakButton, useComesBack, type Speak, type Verdict } from "./Steps";

export type Run = { kind: "lesson"; stop: number; lesson: number } | { kind: "extra"; key: string } | { kind: "review" } | { kind: "test"; stop: number };
type Props = { run: Run; course: Course; speak: Speak; onClose: () => void; onRun: (next: Run) => void };

const stepsFor = (run: Run, course: Course, c: CourseState, seed: string): Step[] =>
  run.kind === "lesson" ? lessonSteps(course, run.stop, run.lesson, c, seed) : run.kind === "extra" ? extraSteps(course.content, run.key, seed) : run.kind === "test" ? testSteps(course, run.stop, seed) : reviewSteps(course, c, seed);

export default function Player({ run, course, speak, onClose, onRun }: Props) {
  const t = useT();
  const comesBack = useComesBack();
  const { state, getState, update, languageDone } = useStore();
  const { lang, content } = course, quiet = !!state.languages?.quiet;
  const mine = () => courseState(getState().languages, lang);
  const [queue, setQueue] = useState(() => stepsFor(run, course, mine(), String(Date.now())));
  const [at, setAt] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [result, setResult] = useState<{ ok: boolean; first: boolean; newcomer: boolean } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const missed = useRef(new Set<string>()), misses = useRef(0), shown = useRef(0);
  const area = useRef<HTMLDivElement>(null);
  const step = queue[at], card = step?.kind === "new" || step?.kind === "friend" || step?.kind === "idiom";

  const save = (c: CourseState) => update({ languages: { ...withCourse(getState().languages, lang, c), active: lang } });
  const judge = (v: Verdict) => {
    shown.current = performance.now();
    const id = stepWord(step), before = queue.slice(0, at).includes(step);
    if (!v.ok) {
      misses.current++;
      if (id) missed.current.add(id);
      if (run.kind !== "test" && queue.filter((s) => s === step).length < 3) setQueue([...queue, step]);
    }
    if (run.kind === "review" && id && !before) {
      // in a round of repetition every first answer is stored at once: nothing is lost by stopping early
      const c = answerWord(mine(), id, v.ok);
      save(c);
      if (v.ok) v = { ...v, note: [v.note, comesBack(c.words[id])].filter(Boolean).join(" ") };
    }
    setVerdict(v);
  };
  const finish = () => {
    const c = mine(), date = today(), wrong = [...missed.current], ids = (list: { id: string }[]) => list.map((x) => x.id);
    const key = run.kind === "lesson" ? lessonKey(run.stop, run.lesson) : run.kind === "extra" ? run.key : null;
    if (key) save(finishLesson(c, key, ids(run.kind === "extra" ? extraItems(content, key) : lessonWords(content, Number(key.split(".")[0]), Number(key.split(".")[1]))), wrong, date));
    if (run.kind === "test") save(skipStop(c, run.stop, ids(lessonWords(content, run.stop)), wrong, date));
    const first = key ? !c.done[key] : run.kind === "test" && lessonsDone(c, run.stop) < LESSONS;
    setResult({ ok: true, first, newcomer: run.kind !== "review" && !started(c) });
    languageDone(first ? "lesson" : "review");
  };
  const next = () => {
    if (performance.now() - shown.current < 250) return; // the second half of a double tap
    shown.current = performance.now();
    hush();
    setVerdict(null);
    if (run.kind === "test" && misses.current > TEST_MISSES) setResult({ ok: false, first: false, newcomer: false });
    else if (at + 1 < queue.length) setAt(at + 1);
    else finish();
  };
  const leave = () => {
    if (!result && run.kind !== "review" && at > 2) setLeaving(true);
    else onClose();
  };
  const onEscape = useEffectEvent((e: KeyboardEvent) => e.key === "Escape" && !leaving && leave());
  useEffect(() => {
    const key = (e: KeyboardEvent) => onEscape(e);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => void area.current?.scrollTo(0, 0), [at, result]);
  const empty = useEffectEvent(() => { if (!queue.length) onClose(); }); // nothing to ask, e.g. only words that are no longer taught
  useEffect(() => empty(), []);

  if (!step) return null;
  const word = stepWord(step);
  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-bg" role="dialog" aria-modal aria-label={t("Lektion")} data-testid="player" data-run={run.kind} data-step={result ? "result" : step.kind} data-at={at}>
      <div className="flex h-full w-full max-w-md flex-col">
        <div className="flex shrink-0 items-center gap-2 px-3 pb-1 pt-[max(env(safe-area-inset-top),10px)]">
          <button type="button" onClick={leave} aria-label={t("Schließen")} data-testid="player-close" className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted"><X size={22} /></button>
          {!result && (
            <>
              <div className="flex-1" role="progressbar" aria-label={t("Fortschritt")} aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={at}><Bar value={at / queue.length} color="var(--language)" /></div>
              <span className="tnum min-w-10 text-right text-[13px] font-semibold text-muted">{at + 1}/{queue.length}</span>
              {course.voice && (
                <button type="button" onClick={() => { hush(); update({ languages: { ...withCourse(getState().languages, lang, mine()), quiet: !quiet } }); }} aria-pressed={!quiet} aria-label={t("Automatisch vorlesen")} className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted">
                  {quiet ? <VolumeX size={20} /> : <Volume2 size={20} />}
                </button>
              )}
            </>
          )}
        </div>

        <div ref={area} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-2">
          {result ? <Result run={run} course={course} speak={speak} result={result} missed={missed.current} onRun={onRun} onClose={onClose} /> : <StepView key={at} step={step} course={course} speak={speak} quiet={quiet} verdict={verdict} onJudge={judge} />}
        </div>

        {!result && (card || verdict) && (
          <div className={`shrink-0 px-4 pb-[max(env(safe-area-inset-bottom),18px)] pt-3.5 ${verdict ? (verdict.ok ? "bg-good/10" : "bg-bad/10") : ""}`}>
            {verdict && (
              <div className="mb-3 flex items-start justify-between gap-3">
                <div role="status" data-testid="verdict" data-ok={verdict.ok}>
                  <p className={`font-display text-xl font-semibold ${verdict.ok ? "text-good" : "text-bad"}`}>{verdict.ok ? t("Richtig!") : t("Nicht ganz.")}</p>
                  {verdict.note && <p className="mt-0.5 leading-snug">{verdict.note}</p>}
                  {!verdict.ok && run.kind !== "test" && <p className="mt-0.5 text-sm text-muted">{t("Kommt am Ende noch einmal.")}</p>}
                </div>
                <span className="shrink-0 pt-1.5"><HintButton kind="fact" id={`sprache-${lang}-${word ?? (step.kind === "build" ? step.sentence.id : "paare")}`} /></span>
              </div>
            )}
            <Button key={at} autoFocus className="w-full" onClick={next} data-testid="next">{t("Weiter")}</Button>
          </div>
        )}
      </div>
      <Sheet open={leaving} onClose={() => setLeaving(false)} title={t("Lektion beenden?")}>
        <p className="text-muted">{t("Was du in dieser Lektion gemacht hast, geht dabei verloren.")}</p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onClose} data-testid="player-leave">{t("Beenden")}</Button>
          <Button onClick={() => setLeaving(false)}>{t("Weitermachen")}</Button>
        </div>
      </Sheet>
    </div>
  );
}

/** The end of a round: what was learned, when it comes back and where the journey goes on. */
function Result({ run, course, speak, result, missed, onRun, onClose }: Omit<Props, "run"> & { run: Run; result: { ok: boolean; first: boolean; newcomer: boolean }; missed: Set<string> }) {
  const t = useT();
  const { state } = useStore();
  const { content, lang, from } = course, c = courseState(state.languages, lang);
  const stop = run.kind === "lesson" || run.kind === "test" ? content.stops[run.stop - 1] : null;
  const arrived = result.ok && result.first && !!stop && lessonsDone(c, stop.n) === LESSONS; // the whole stop is done
  const extra = run.kind === "extra" ? extraItems(content, run.key) : [], words = run.kind === "lesson" ? lessonWords(content, run.stop, run.lesson) : [];
  const due = dueWords(c).length, ahead = nextLesson(c), then = ahead && content.stops[ahead.stop - 1];

  const title = !result.ok ? t("Noch nicht ganz") : run.kind === "test" ? t("Test bestanden") : run.kind === "review" ? t("Runde geschafft") : arrived ? t("Station geschafft") : t("Lektion geschafft");
  const text = !result.ok
    ? t("Das waren mehr als zwei Fehler. Die vier Lektionen bringen dir die Wörter in Ruhe bei.")
    : run.kind === "test"
      ? t("Die Station zählt als geschafft. Ihre Wörter kommen in sieben Tagen noch einmal.")
      : run.kind === "review"
        ? missed.size === 0 ? t("Alles auf Anhieb richtig.") : missed.size === 1 ? t("Ein Wort kommt in zehn Minuten wieder.") : t("{n} Wörter kommen in zehn Minuten wieder.", { n: missed.size })
        : !result.first
          ? t("Noch einmal geübt. Das festigt.")
          : run.kind === "lesson"
            ? t("{n} neue Wörter. In zehn Minuten kommen sie zum ersten Mal wieder.", { n: words.length })
            : run.key[0] === "f" ? t("{n} falsche Freunde enttarnt. In zehn Minuten kommen sie zum ersten Mal wieder.", { n: extra.length }) : t("{n} neue Redewendungen. In zehn Minuten kommen sie zum ersten Mal wieder.", { n: extra.length });

  // where it goes on: what is due, the next extra, the next lesson
  const nextExtra = run.kind === "extra" && Number(run.key[1]) < 4 ? `${run.key[0]}${Number(run.key[1]) + 1}` : null;
  const on: [string, Run] | null = run.kind === "review" && due ? [t("Weiter wiederholen"), { kind: "review" }]
    : nextExtra ? [t("Nächste Lektion"), { kind: "extra", key: nextExtra }]
    : ahead && then ? [ahead.lesson === 1 && arrived ? t("Weiter nach {city}", { city: placeOf(then, lang, from).city }) : t("Weiter: {l}", { l: lessonName(then, ahead.lesson, from) }), { kind: "lesson", ...ahead }] : null;
  const row = (key: string, pic: string, word: string, meaning: ReactNode) => (
    <li key={key} className="flex items-center gap-3 px-3.5 py-2">
      <Picture pic={pic} size={34} />
      <span className="min-w-0 flex-1 leading-tight"><span lang={lang} className="block font-semibold">{word}</span><span className="block text-sm text-muted">{meaning}</span></span>
      {missed.has(key) && <RotateCcw size={15} className="shrink-0 text-muted" aria-label={t("Noch üben")} />}
      <SpeakButton text={word} course={course} speak={speak} size={38} />
    </li>
  );
  return (
    <div className="flex min-h-full flex-col gap-4 pb-2" data-testid="result" data-ok={result.ok}>
      <div className="flex flex-col items-center gap-2 pt-3 text-center">
        <span className="pop flex h-18 w-18 items-center justify-center rounded-full text-white" style={{ background: result.ok ? tint("var(--language)") : "var(--muted)" }}>{result.ok ? <Check size={36} strokeWidth={3} /> : <RotateCcw size={30} />}</span>
        <h2 className="font-display text-3xl font-semibold leading-tight">{title}</h2>
        <p className="text-balance text-muted">{text}</p>
      </div>
      {words.length > 0 && <ul className="card divide-y divide-line">{words.map((w) => row(w.id, w.pic, w[lang][0], w[from][0]))}</ul>}
      {extra.length > 0 && <ul className="card divide-y divide-line">{extra.map((x) => row(x.id, x.pic, x.en.replace(/[[\]]/g, ""), "trap" in x ? x.means.join(", ") : x.means))}</ul>}
      {arrived && <PlaceFact stop={stop} lang={lang} from={from} />}
      {result.newcomer && <p className="rounded-2xl bg-raised px-4 py-3 text-sm">{t("Ab jetzt kommen auch im Feed kleine Fragen auf {l}. Abschalten kannst du sie auf der Seite Sprachreise ganz unten.", { l: t(LANG_NAME[lang]) })}</p>}
      <div className="mt-auto space-y-2.5">
        {on && <Button autoFocus className="w-full" onClick={() => onRun(on[1])} data-testid="result-on">{on[0]}</Button>}
        <Button variant="secondary" className="w-full" onClick={onClose} data-testid="result-close">{t("Zur Übersicht")}</Button>
      </div>
    </div>
  );
}
