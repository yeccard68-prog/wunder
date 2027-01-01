"use client";

// The "Sprachreise" in the feed: three short questions, then a fact about a town on the journey. Only for people who are
// learning a language (lib/languages.ts, languageBites). Answers count for the repetition of the words, not for XP.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui";
import { answerWord, biteSteps, courseState, LANG_NAME, sourceOf, stepWord, withCourse, type Course, type LanguageBite, type LanguageContent } from "@/lib/languages";
import { useLanguageContent } from "@/lib/languages-content";
import { hush, useVoice } from "@/lib/speech";
import { useStore, useT } from "@/lib/store";
import { PlaceFact } from "./PlaceFact";
import StepView, { useComesBack, type Verdict } from "./Steps";

export default function LanguageCard({ bite }: { bite: LanguageBite }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const { content, failed, retry } = useLanguageContent();
  // what it asks is chosen only when the card comes into view: by then the words of the card before are answered
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const obs = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true));
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return (
    // no scroll anchoring: the card grows with the answer and would otherwise shift the feed
    <div ref={ref} className="[overflow-anchor:none]" data-testid="feed-language" data-lang={bite.lang}>
      {content && seen ? <Questions bite={bite} content={content} /> : (
        <div className="card flex min-h-80 flex-col items-center justify-center gap-4 p-6 text-center text-muted">
          {failed ? <><p>{t("Die Fragen konnten nicht geladen werden.")}</p><Button variant="secondary" onClick={retry}>{t("Erneut versuchen")}</Button></> : <p>{t("Sprachreise")}</p>}
        </div>
      )}
    </div>
  );
}

function Questions({ bite, content }: { bite: LanguageBite; content: LanguageContent }) {
  const t = useT();
  const comesBack = useComesBack();
  const { state, getState, update } = useStore();
  const { lang } = bite, { voice, speak } = useVoice(lang);
  const course: Course = { content, lang, from: sourceOf(state.settings.locale), voice: !!voice };
  const mine = () => courseState(getState().languages, lang);
  const [steps] = useState(() => biteSteps(course, mine(), bite.seed));
  const [at, setAt] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [right, setRight] = useState<boolean[]>([]);
  const judge = (v: Verdict) => {
    const id = stepWord(steps[at]), before = mine(), known = !!id && !!before.words[id];
    setRight([...right, v.ok]);
    const c = known ? answerWord(before, id, v.ok) : before;
    if (c !== before) update({ languages: withCourse(getState().languages, lang, c) });
    setVerdict({ ...v, note: [v.note, !known ? t("Das Wort lernst du in deiner nächsten Lektion.") : c !== before ? comesBack(c.words[id]) : ""].filter(Boolean).join(" ") });
  };
  const over = at >= steps.length;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 px-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t("Sprachreise")}: {t(LANG_NAME[lang])}</p>
        <div className="flex flex-1 gap-1.5" aria-hidden>
          {steps.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${right[i] === undefined ? "bg-line" : right[i] ? "bg-good" : "bg-bad"}`} />)}
        </div>
        <span className="tnum text-[13px] font-semibold text-muted">{Math.min(at + 1, steps.length)}/{steps.length}</span>
      </div>
      {!over ? (
        <article className="card p-5">
          <StepView key={at} step={steps[at]} course={course} speak={speak} quiet verdict={verdict} onJudge={judge} />
          {verdict && (
            <div className="mt-4 space-y-3">
              <p role="status" className="text-[15px] leading-snug" data-testid="verdict" data-ok={verdict.ok}><span className={`font-semibold ${verdict.ok ? "text-good" : "text-bad"}`}>{verdict.ok ? t("Richtig!") : t("Nicht ganz.")}</span> {verdict.note}</p>
              <Button className="w-full" onClick={() => { hush(); setVerdict(null); setAt(at + 1); }} data-testid="next">{t("Weiter")}</Button>
            </div>
          )}
        </article>
      ) : (
        <>
          <article className="card flex items-center justify-between gap-3 p-5" data-testid="bite-result">
            <p className="font-display text-xl font-semibold leading-tight">{t("{a} von {b} richtig", { a: right.filter(Boolean).length, b: steps.length })}</p>
            <Link href={`/languages/?l=${lang}`} className="press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-ink px-5 text-[15px] font-semibold text-bg">{t("Weiterlernen")} <ArrowRight size={16} /></Link>
          </article>
          <PlaceFact stop={content.stops[bite.stop - 1]} lang={lang} from={course.from} />
        </>
      )}
    </div>
  );
}
