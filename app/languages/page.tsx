"use client";

// "Sprachreise": ten stops per language, each with four short lessons and a test to skip it; words come back after ten
// minutes, one, three, seven and 21 days. `?l=es` opens a language.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Check, ChevronRight, Lock, Play, VolumeOff } from "lucide-react";
import HintButton from "@/components/HintButton";
import Picture from "@/components/languages/Picture";
import { PlaceFact } from "@/components/languages/PlaceFact";
import Player, { type Run } from "@/components/languages/Player";
import { SpeakButton, type Speak } from "@/components/languages/Steps";
import { Button, Empty, Ring, Sheet, Skeleton, tint, Toggle } from "@/components/ui";
import { formatLocale } from "@/lib/i18n";
import {
  coursesFor, courseState, dueWords, EXTRA_NAME, EXTRAS, hasExtras, LANG_NAME, learnedWords, lessonKey, lessonName, lessonOpen, LESSONS, lessonsDone, lessonWords, nextDue, nextLesson, placeOf, sourceOf, started, stopAbout, stopName, stopOpen,
  type Course, type CourseState, type Lang, type Stop,
} from "@/lib/languages";
import { useLanguageContent } from "@/lib/languages-content";
import { useVoice } from "@/lib/speech";
import { useStore, useT } from "@/lib/store";

const TEAL = "var(--language)";

/** "in 8 minutes", "tomorrow", "in 3 days" */
function inTime(at: number, locale: string) {
  const f = new Intl.RelativeTimeFormat(formatLocale(locale), { numeric: "auto" }), minutes = Math.ceil((at - Date.now()) / 60_000);
  return minutes < 60 ? f.format(Math.max(1, minutes), "minute") : minutes < 1440 ? f.format(Math.round(minutes / 60), "hour") : f.format(Math.round(minutes / 1440), "day");
}

export default function LanguagesPage() {
  const { state, update } = useStore();
  const t = useT();
  const locale = state.settings.locale, from = sourceOf(locale), langs = coursesFor(locale);
  const { content, failed, retry } = useLanguageContent();
  const [picked, setPicked] = useState<Lang | null>(null);
  const [run, setRun] = useState<(Run & { no: number }) | null>(null); // no: every round is a new one, even the same lesson again
  const [stop, setStop] = useState<number | null>(null);
  const [, tick] = useState(0);
  const active = state.languages?.active;
  const lang = picked && langs.includes(picked) ? picked : active && langs.includes(active) ? active : langs[0];
  const { voice, speak } = useVoice(lang);

  useEffect(() => {
    setPicked(new URLSearchParams(window.location.search).get("l") as Lang | null);
    const id = setInterval(() => tick((n) => n + 1), 30_000); // words become due while the page is open
    return () => clearInterval(id);
  }, []);
  const pick = (l: Lang) => {
    setPicked(l);
    window.history.replaceState(null, "", `?l=${l}`);
  };

  if (!content) return failed ? <Empty title={t("Die Sprachreise konnte nicht geladen werden.")}><Button onClick={retry}>{t("Erneut versuchen")}</Button></Empty> : <Skeleton />;

  const course: Course = { content, lang, from, voice: !!voice };
  const start = (r: Run) => {
    setStop(null);
    setRun({ ...r, no: Date.now() });
  };
  if (run) return <Player key={run.no} run={run} course={course} speak={speak} onClose={() => { setRun(null); window.scrollTo(0, 0); }} onRun={start} />;

  const c = courseState(state.languages, lang), due = dueWords(c).length, next = nextLesson(c), later = nextDue(c);
  const nextStop = next && content.stops[next.stop - 1];
  const setting = (patch: { feed?: boolean; quiet?: boolean }) => update({ languages: { courses: {}, ...state.languages, ...patch } });
  return (
    <div className="space-y-4">
      <Link href="/explore/" className="press -ml-1 flex items-center gap-1.5 text-sm font-semibold text-muted">
        <ArrowLeft size={18} /> {t("Zurück zu Entdecken")}
      </Link>
      <h1 className="font-display text-3xl font-semibold leading-tight">{t("Sprachreise")}</h1>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("Sprache wählen")}>
        {langs.map((l) => (
          <button key={l} onClick={() => pick(l)} aria-pressed={l === lang} data-testid={`lang-${l}`} className={`press h-10 rounded-full px-4 text-[15px] font-semibold ${l === lang ? "text-white" : "bg-surface text-muted ring-1 ring-line"}`} style={l === lang ? { background: tint(TEAL) } : undefined}>
            {t(LANG_NAME[l])}
          </button>
        ))}
      </div>
      {!started(c) && <p className="text-[15px] leading-relaxed text-muted">{t("Zehn Stationen mit je vier kurzen Lektionen. Neue Wörter kommen wieder: nach zehn Minuten, dann nach einem, drei, sieben und 21 Tagen.")}</p>}

      {/* what to do now: repeat what is due, otherwise the next lesson */}
      {due > 0 ? (
        <NextCard onClick={() => start({ kind: "review" })} testId="review" title={due === 1 ? t("Ein Wort ist wieder dran") : t("Wörter sind wieder dran")} text={due > 9 ? t("Wiederholen dauert etwa zwei Minuten") : t("Wiederholen dauert etwa eine Minute")}>
          <span className="tnum flex h-12 min-w-12 items-center justify-center rounded-2xl px-2 text-xl font-bold text-accent" style={{ background: "color-mix(in oklab, var(--accent) 14%, var(--surface))" }}>{due}</span>
        </NextCard>
      ) : next && nextStop ? (
        <NextCard onClick={() => start({ kind: "lesson", ...next })} testId="continue" title={started(c) ? t("Weiter: {l}", { l: lessonName(nextStop, next.lesson, from) }) : t("Erste Lektion: {l}", { l: lessonName(nextStop, next.lesson, from) })}
          text={later ? t("Die nächsten Wörter zum Wiederholen sind {when} dran.", { when: inTime(later, locale) }) : t("Sechs Wörter, etwa drei Minuten")}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: tint(TEAL) }}><Play size={20} fill="currentColor" /></span>
        </NextCard>
      ) : (
        <p className="card p-4 text-[15px]">{t("Alle zehn Stationen geschafft.")} {later && t("Die nächsten Wörter zum Wiederholen sind {when} dran.", { when: inTime(later, locale) })}</p>
      )}

      <ol className="pt-1" data-testid="route" aria-label={t("Stationen")}>
        {content.stops.map((s) => (
          <StopRow key={s.n} stop={s} lang={lang} from={from} course={c} current={next?.stop === s.n ? next.lesson : null} onOpen={() => setStop(s.n)} onStart={() => next && start({ kind: "lesson", ...next })} />
        ))}
      </ol>

      {hasExtras(lang, from) && (
        <section className="space-y-2" data-testid="extras">
          <h2 className="font-display text-xl font-semibold">{t("Für Fortgeschrittene")}</h2>
          <p className="text-sm text-muted">{t("Falsche Freunde sehen aus wie deutsche Wörter und heißen etwas anderes. Redewendungen versteht man nicht Wort für Wort.")}</p>
          {([["friends", t("Falsche Freunde")], ["idioms", t("Redewendungen")]] as const).map(([kind, name]) => (
            <div key={kind}>
              <h3 className="px-1 pb-1.5 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{name}</h3>
              <ul className="card divide-y divide-line overflow-hidden">
                {EXTRAS[kind].map((key) => <LessonRow key={key} title={t(EXTRA_NAME[key])} done={!!c.done[key]} onClick={() => start({ kind: "extra", key })} testId={`extra-${key}`} />)}
              </ul>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-display text-xl font-semibold">{t("Einstellungen")}</h2>
        <div className="card divide-y divide-line px-4">
          {voice && (
            <div className="flex items-center justify-between gap-4 py-3">
              <span><span className="block font-semibold">{t("Automatisch vorlesen")}</span><span className="block text-sm text-muted">{t("Neue Wörter und Sätze mit der Stimme deines Geräts")}</span></span>
              <Toggle checked={!state.languages?.quiet} onChange={(v) => setting({ quiet: !v })} label={t("Automatisch vorlesen")} />
            </div>
          )}
          <div className="flex items-center justify-between gap-4 py-3">
            <span><span className="block font-semibold">{t("Kleine Fragen im Feed")}</span><span className="block text-sm text-muted">{active && langs.includes(active) ? t("Zurzeit auf {l}", { l: t(LANG_NAME[active]) }) : t("Nach deiner ersten Lektion")}</span></span>
            <Toggle checked={state.languages?.feed !== false} onChange={(v) => setting({ feed: v })} label={t("Kleine Fragen im Feed")} />
          </div>
        </div>
        {voice === null && (
          <p className="flex gap-2.5 rounded-2xl bg-raised px-4 py-3 text-sm" data-testid="no-voice"><VolumeOff size={18} className="mt-0.5 shrink-0" /> {t("Dein Gerät hat keine Stimme für {l}. Deshalb fehlen hier das Vorlesen und die Hörübungen. Bei vielen Geräten lässt sie sich in den Einstellungen unter „Sprachausgabe“ nachladen.", { l: t(LANG_NAME[lang]) })}</p>
        )}
      </section>

      <div className="space-y-2 text-xs leading-relaxed text-muted">
        <p>{t("Wörter und Sätze sind eigene Texte, mit KI geschrieben. Die Wörter wurden mit dem Wiktionary verglichen, Muttersprachler haben sie noch nicht geprüft. Die Fakten zu den Orten stehen in der Wikipedia.")}</p>
        {voice && <p>{t("Die Stimme kommt von deinem Gerät. Kein Text verlässt es dafür.")}</p>}
        <HintButton kind="fact" id={`sprache-${lang}`} label />
      </div>

      <StopSheet stop={stop === null ? null : content.stops[stop - 1]} course={course} progress={c} speak={speak} onClose={() => setStop(null)} onStart={start} />
    </div>
  );
}

function NextCard({ title, text, children, onClick, testId }: { title: string; text: string; children: ReactNode; onClick: () => void; testId: string }) {
  return (
    <button onClick={onClick} data-testid={testId} className="press card flex w-full items-center gap-3.5 p-4 text-left">
      {children}
      <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold leading-tight">{title}</span><span className="mt-0.5 block text-sm text-muted">{text}</span></span>
      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
    </button>
  );
}

/** A stop of the route: done (tick), under way (ring) or still ahead (number). */
function StopRow({ stop, lang, from, course, current, onOpen, onStart }: { stop: Stop; lang: Lang; from: Lang; course: CourseState; current: number | null; onOpen: () => void; onStart: () => void }) {
  const t = useT();
  const n = lessonsDone(course, stop.n), all = n === LESSONS, under = !all && (current !== null || n > 0);
  return (
    <li className="relative flex min-h-[5.5rem] items-start gap-3.5">
      {stop.n < 10 && <span aria-hidden className={`absolute bottom-0 left-[27px] top-[58px] w-0 ${all ? "border-l-4" : "border-l-4 border-dotted border-line"}`} style={all ? { borderColor: TEAL } : undefined} />}
      <button onClick={onOpen} data-testid={`stop-${stop.n}`} data-done={n} className="press flex min-w-0 flex-1 items-start gap-3.5 text-left">
        {all ? (
          <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full text-white" style={{ background: tint(TEAL) }}><Check size={26} strokeWidth={3} aria-label={t("Geschafft")} /></span>
        ) : under ? (
          <Ring value={n / LESSONS} size={58} color={TEAL}><span className="tnum text-[15px] font-bold">{n}/{LESSONS}</span></Ring>
        ) : (
          <span className="tnum flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-surface text-[17px] font-semibold text-muted ring-[3px] ring-inset ring-line">{stop.n}</span>
        )}
        <span className="min-w-0 pb-5 pt-1.5">
          <span className={`block font-display text-[1.2rem] font-semibold leading-tight ${all || under ? "" : "opacity-75"}`}>{placeOf(stop, lang, from).city} · {stopName(stop, from)}</span>
          <span className="mt-1 block text-sm leading-snug text-muted">{stopAbout(stop, from)}{current !== null && <> · {t("Lektion {n} ist dran", { n: current })}</>}</span>
        </span>
      </button>
      {current !== null && (
        <button onClick={onStart} aria-label={t("Lektion {n} starten: {l}", { n: current, l: lessonName(stop, current, from) })} data-testid="start-next" className="press mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: tint(TEAL) }}>
          <Play size={17} fill="currentColor" />
        </button>
      )}
    </li>
  );
}

function LessonRow({ title, done, locked, onClick, testId }: { title: string; done: boolean; locked?: boolean; onClick: () => void; testId: string }) {
  const t = useT();
  return (
    <li>
      <button onClick={onClick} disabled={locked} data-testid={testId} className="press flex w-full items-center gap-3 px-4 py-3 text-left disabled:text-muted">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${done ? "text-white" : "bg-raised"}`} style={done ? { background: tint(TEAL) } : undefined}>
          {done ? <Check size={16} strokeWidth={3} aria-label={t("Geschafft")} /> : locked ? <Lock size={14} aria-label={t("Noch geschlossen")} /> : <Play size={13} fill="currentColor" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1 font-semibold leading-tight">{title}</span>
        {!locked && <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />}
      </button>
    </li>
  );
}

/** A stop close up: what is worth knowing about the town, its four lessons, the test to skip it and its words. */
function StopSheet({ stop, course, progress, speak, onClose, onStart }: { stop: Stop | null; course: Course; progress: CourseState; speak: Speak; onClose: () => void; onStart: (r: Run) => void }) {
  const t = useT();
  const { lang, from, content } = course;
  if (!stop) return null;
  const open = stopOpen(progress, stop.n), all = lessonsDone(progress, stop.n) === LESSONS, words = lessonWords(content, stop.n);
  return (
    <Sheet open onClose={onClose} title={`${placeOf(stop, lang, from).city} · ${stopName(stop, from)}`}>
      <div className="space-y-4" data-testid="stop-sheet">
        <PlaceFact stop={stop} lang={lang} from={from} />
        {!open && <p className="text-sm text-muted">{t("Diese Station öffnet sich, sobald du {city} geschafft hast.", { city: placeOf(content.stops[stop.n - 2], lang, from).city })}</p>}
        <ul className="card divide-y divide-line overflow-hidden">
          {stop.lessons.map((_, i) => <LessonRow key={i} title={`${i + 1}. ${lessonName(stop, i + 1, from)}`} done={!!progress.done[lessonKey(stop.n, i + 1)]} locked={!lessonOpen(progress, stop.n, i + 1)} onClick={() => onStart({ kind: "lesson", stop: stop.n, lesson: i + 1 })} testId={`lesson-${i + 1}`} />)}
        </ul>
        {!all && (
          <div className="rounded-2xl bg-raised p-4">
            <p className="font-semibold">{t("Kannst du das schon?")}</p>
            <p className="mt-0.5 text-sm text-muted">{stop.n > 1 ? t("Zwölf Fragen, höchstens zwei Fehler. Dann zählen diese Station und alle davor als geschafft.") : t("Zwölf Fragen, höchstens zwei Fehler. Dann zählt diese Station als geschafft.")}</p>
            <Button variant="primary" className="mt-3 w-full" onClick={() => onStart({ kind: "test", stop: stop.n })} data-testid="test">{t("Test machen")}</Button>
          </div>
        )}
        {(open || all) && (
          <details className="card overflow-hidden">
            <summary className="press cursor-pointer px-4 py-3 font-semibold">{t("Alle {n} Wörter ansehen", { n: words.length })}</summary>
            <ul className="divide-y divide-line border-t border-line">
              {words.map((w) => (
                <li key={w.id} className="flex items-center gap-3 px-3.5 py-2">
                  <Picture pic={w.pic} size={32} />
                  <span className="min-w-0 flex-1 leading-tight"><span lang={lang} className="block font-semibold">{w[lang][0]}</span><span className="block text-sm text-muted">{w[from][0]}</span></span>
                  <SpeakButton text={w[lang][0]} course={course} speak={speak} size={38} />
                </li>
              ))}
            </ul>
          </details>
        )}
        {learnedWords(progress) > 0 && <p className="text-center text-xs text-muted">{t("{n} Wörter kennst du schon auf deiner Reise.", { n: learnedWords(progress) })}</p>}
      </div>
    </Sheet>
  );
}
