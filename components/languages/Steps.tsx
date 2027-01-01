"use client";

// The exercises of the "Sprachreise", one component each. They only ask and judge; what happens with the result – the
// remark below, the next step, the repetition – is up to the lesson (Player.tsx) or the feed card (LanguageCard.tsx).
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react";
import { Check, Volume2 } from "lucide-react";
import { Button, tint } from "@/components/ui";
import { backIn, builtRight, checkTyped, exampleFor, LANG_NAME, sayIdiom, sentenceText, type Course, type Lang, type Step, type WordState } from "@/lib/languages";
import { useT } from "@/lib/store";
import Picture from "./Picture";

/** ok = it counts as right; note = what to say about it (the right answer, a missing accent …). */
export type Verdict = { ok: boolean; note?: string };
export type Speak = (text: string, slow?: boolean) => void;
type Base = { course: Course; speak: Speak; quiet: boolean; verdict: Verdict | null; onJudge: (v: Verdict) => void };
type Props<K extends Step["kind"]> = Base & { step: Extract<Step, { kind: K }> };

/** When a word that was just answered comes back. */
export function useComesBack() {
  const t = useT();
  return (w: WordState | undefined) => {
    const days = backIn(w);
    return days === null ? t("Das Wort sitzt. Du hast es gelernt.") : days === 0 ? t("Das Wort kommt in zehn Minuten wieder.") : days === 1 ? t("Das Wort kommt morgen wieder.") : days === 3 ? t("Das Wort kommt in drei Tagen wieder.") : days === 7 ? t("Das Wort kommt in sieben Tagen wieder.") : t("Das Wort kommt in {n} Tagen wieder.", { n: days });
  };
}

/** Reads a text aloud; every second tap a little slower. Nothing to see when the device has no voice. */
export function SpeakButton({ text, course, speak, size = 52 }: { text: string; course: Pick<Course, "voice">; speak: Speak; size?: number }) {
  const t = useT();
  const taps = useRef(0);
  if (!course.voice) return null;
  return (
    <button type="button" onClick={() => speak(text, taps.current++ % 2 === 1)} aria-label={t("Anhören: {w}", { w: text })} data-testid="speak"
      className="press inline-flex shrink-0 items-center justify-center rounded-full text-white" style={{ width: size, height: size, background: tint("var(--language)") }}>
      <Volume2 size={Math.round(size * 0.45)} />
    </button>
  );
}

const Label = ({ children }: { children: ReactNode }) => <p className="text-xs font-semibold uppercase tracking-wider text-muted">{children}</p>;
/** A question with a word of another language in the middle of it, marked as such for screen readers. */
function Quoted({ text, word, lang, className }: { text: (w: string) => string; word: string; lang: Lang; className?: string }) {
  const [before, after] = text("\u0000").split("\u0000");
  return <>{before}<span lang={lang} className={className}>{word}</span>{after}</>;
}
const answerStyle = (done: boolean, right: boolean, picked: boolean) => (done && right ? "border-good bg-good/10" : done && picked ? "border-bad bg-bad/10 shake" : done ? "border-line opacity-50" : "border-line bg-surface hover:border-ink/30");
const tile = "press min-h-11 rounded-xl border border-b-[3px] border-line px-3.5 py-1.5 text-[17px] font-semibold";

/** Reads the text once when the step comes up – unless the learner has switched the sound off. */
function useReadOut(text: string, { speak, quiet, course }: Pick<Base, "speak" | "quiet" | "course">) {
  const read = useEffectEvent(() => { if (!quiet && course.voice) speak(text); });
  useEffect(() => read(), []);
}

/** Something new: the picture, below it the word, what it means and the button that reads it out, then a sentence with it. */
function NewCard({ label, pic, say, sub, base, children }: { label: string; pic: string; say: string; sub: ReactNode; base: Base; children?: ReactNode }) {
  useReadOut(say, base);
  return (
    <div className="space-y-3">
      <Label>{label}</Label>
      <div className="card overflow-hidden">
        <div className="flex items-center justify-center py-6" style={{ background: "color-mix(in oklab, #e9a13b 30%, var(--surface))" }}><Picture pic={pic} size={128} /></div>
        <div className="p-5">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 lang={base.course.lang} className={`break-words font-display font-semibold leading-tight text-balance ${say.length > 14 ? "text-[1.7rem]" : "text-[2.2rem]"}`} data-testid="new-word">{say}</h2>
              <div className="mt-1 text-lg leading-snug text-muted">{sub}</div>
            </div>
            <SpeakButton text={say} course={base.course} speak={base.speak} />
          </div>
          {children && <div className="mt-4 border-t border-line pt-4">{children}</div>}
        </div>
      </div>
    </div>
  );
}
const Example = ({ text, lang, meaning }: { text: string; lang: Lang; meaning: string }) => (
  <>
    <p lang={lang} className="text-[17px] font-semibold leading-snug">{text}</p>
    <p className="mt-0.5 text-[15px] text-muted">{meaning}</p>
  </>
);

function NewStep({ step: { word }, ...base }: Props<"new">) {
  const t = useT();
  const { course } = base, example = exampleFor(word, course);
  return (
    <NewCard label={t("Neues Wort")} pic={word.pic} say={word[course.lang][0]} sub={word[course.from][0]} base={base}>
      {example && <Example text={sentenceText(example, course.lang)} lang={course.lang} meaning={sentenceText(example, course.from)} />}
    </NewCard>
  );
}

/** A false friend: the word, what it means – and how to say what it looks like. */
function FriendStep({ step: { friend: f }, ...base }: Props<"friend">) {
  const t = useT();
  return (
    <NewCard label={t("Falscher Freund")} pic={f.pic} say={f.en} sub={f.means.join(", ")} base={base}>
      <Example text={f.example.en} lang="en" meaning={f.example.de} />
      <p className="mt-3 rounded-2xl bg-raised px-3.5 py-2.5 text-[15px]">
        <Quoted text={(w) => t("„{trap}“ heißt auf Englisch {w}.", { trap: f.trap, w })} word={f.right.join(", ")} lang="en" className="font-semibold" />
      </p>
    </NewCard>
  );
}

/** An idiom: what it says word for word and what it means. */
function IdiomStep({ step: { idiom: i }, ...base }: Props<"idiom">) {
  const t = useT();
  return (
    <NewCard label={t("Redewendung")} pic={i.pic} say={sayIdiom(i)} base={base} sub={<><span className="block text-[15px]">{t("Wörtlich: {s}", { s: i.literal })}</span><span className="mt-1 block font-semibold text-ink">{i.means}</span></>}>
      <Example text={i.example.en} lang="en" meaning={i.example.de} />
    </NewCard>
  );
}

/** One question, several answers: meaning, word, missing word, false friend or idiom. */
function ChoiceStep({ step, course, speak, quiet, verdict, onJudge }: Props<"choice">) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  const { ask, prompt, say } = step, gap = ask === "gap" || ask === "idiom-gap";
  const foreignAsked = ask !== "to" && ask !== "right", foreignAnswers = ask !== "from" && ask !== "means" && ask !== "idiom";
  const pic = ask === "to" ? course.content.words.find((w) => w.id === step.id)?.pic : undefined; // the other way round it would give the answer away
  const choose = (i: number) => {
    setPicked(i);
    if (foreignAnswers && say && !quiet) speak(say);
    onJudge({ ok: i === step.right, note: i === step.right ? undefined : t("Richtig ist: {w}", { w: step.options[step.right] }) });
  };
  const [before, after] = prompt.split("___");
  return (
    <div className="space-y-4">
      {gap && <Label>{t("Welches Wort fehlt?")}</Label>}
      <div className="flex items-center gap-3">
        {pic && <Picture pic={pic} size={56} />}
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-display text-[1.6rem] font-semibold leading-tight text-balance" data-testid="prompt" lang={gap ? course.lang : undefined}>
            {gap ? (
              <>{before}<span className={`mx-0.5 inline-block min-w-16 border-b-2 px-1 text-center ${verdict ? (verdict.ok ? "border-good text-good" : "border-bad text-bad") : "border-ink"}`}>{verdict ? step.options[step.right] : "\u00a0"}</span>{after}</>
            ) : foreignAsked ? (
              <Quoted text={(w) => (ask === "from" ? t("Was heißt „{w}“?", { w }) : t("Was bedeutet „{w}“?", { w }))} word={prompt} lang={course.lang} />
            ) : (
              t("Wie heißt „{w}“ auf {l}?", { w: prompt, l: t(LANG_NAME[course.lang]) })
            )}
          </h2>
          {step.sub && <p className="mt-1.5 text-muted">{step.sub}</p>}
        </div>
        {say && foreignAsked && !gap && <SpeakButton text={say} course={course} speak={speak} />}
      </div>
      <div className="space-y-2.5">
        {step.options.map((o, i) => {
          const right = i === step.right;
          return (
            <button key={o} type="button" disabled={!!verdict} onClick={() => choose(i)} lang={foreignAnswers ? course.lang : undefined} data-testid="option" data-right={right}
              className={`press flex min-h-14 w-full items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-left text-[17px] font-semibold leading-snug ${answerStyle(!!verdict, right, i === picked)}`}>
              {verdict && right && <Check size={18} className="shrink-0 text-good" strokeWidth={3} aria-hidden />}
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Heard, not read: which word was it? */
function HearStep({ step, ...base }: Props<"hear">) {
  const { course, speak, verdict, onJudge } = base;
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  const word = step.word[course.lang][0];
  useReadOut(word, { ...base, quiet: false }); // without its sound the question makes no sense
  return (
    <div className="space-y-4">
      <Label>{t("Hör zu: Was ist das?")}</Label>
      <div className="flex flex-col items-center gap-2 py-3">
        <SpeakButton text={word} course={course} speak={speak} size={84} />
        <p lang={course.lang} className="h-9 font-display text-2xl font-semibold">{verdict ? word : ""}</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {step.options.map((w, i) => (
          <button key={w.id} type="button" disabled={!!verdict} data-testid="option" data-right={i === step.right}
            onClick={() => { setPicked(i); onJudge({ ok: i === step.right, note: i === step.right ? undefined : t("Richtig ist: {w}", { w: step.word[course.from][0] }) }); }}
            className={`press flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-3 text-center font-semibold leading-tight ${answerStyle(!!verdict, i === step.right, i === picked)}`}>
            <Picture pic={w.pic} size={48} />
            {w[course.from][0]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What belongs together? On the left the learner's own language, on the right the new one. */
function PairsStep({ step, course, speak, quiet, verdict, onJudge }: Props<"pairs">) {
  const t = useT();
  const [chosen, setChosen] = useState<[side: 0 | 1, id: string] | null>(null);
  const [found, setFound] = useState<string[]>([]);
  const [off, setOff] = useState<string[]>([]); // the two that did not fit, shown for a moment
  const misses = useRef(0);
  const columns = [step.words, step.order.map((i) => step.words[i])];
  const tap = (side: 0 | 1, id: string) => {
    setOff([]);
    if (!chosen || chosen[0] === side) return setChosen(chosen?.[1] === id ? null : [side, id]);
    setChosen(null);
    if (chosen[1] !== id) {
      misses.current++;
      return setOff(side ? [`0${chosen[1]}`, `1${id}`] : [`0${id}`, `1${chosen[1]}`]);
    }
    if (!quiet) speak(step.words.find((w) => w.id === id)![course.lang][0]);
    const all = [...found, id];
    setFound(all);
    if (all.length === step.words.length) onJudge({ ok: true, note: misses.current === 0 ? undefined : misses.current === 1 ? t("Mit einem Fehlversuch.") : t("Mit {n} Fehlversuchen.", { n: misses.current }) });
  };
  return (
    <div className="space-y-4">
      <Label>{t("Was gehört zusammen?")}</Label>
      <div className="grid grid-cols-2 gap-2.5">
        {columns.map((words, side) => (
          <div key={side} className="grid auto-rows-fr gap-2.5">
            {words.map((w) => {
              const done = found.includes(w.id), on = chosen?.[0] === side && chosen[1] === w.id, lang = side ? course.lang : course.from;
              return (
                <button key={w.id} type="button" disabled={done || !!verdict} aria-pressed={on} onClick={() => tap(side as 0 | 1, w.id)} lang={lang} data-testid={side ? "pair-right" : "pair-left"} data-id={w.id}
                  className={`press flex min-h-13 items-center justify-center break-words rounded-2xl border px-2 py-2 text-center text-base font-semibold leading-tight ${done ? "border-good bg-good/10 opacity-60" : off.includes(`${side}${w.id}`) ? "border-bad bg-bad/10 shake" : on ? "border-ink bg-ink text-bg" : "border-line bg-surface"}`}>
                  {w[lang][0]}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Put the sentence together from its words; two or three do not belong. */
function BuildStep({ step, course, speak, quiet, verdict, onJudge }: Props<"build">) {
  const t = useT();
  const [chosen, setChosen] = useState<number[]>([]);
  const text = sentenceText(step.sentence, course.lang);
  const check = () => {
    const ok = builtRight(step.sentence, course.lang, chosen.map((i) => step.tiles[i]));
    if (!quiet) speak(text);
    onJudge({ ok, note: ok ? undefined : t("Richtig ist: {w}", { w: text }) });
  };
  return (
    <div className="flex min-h-full flex-col gap-4">
      <Label>{t("Bau den Satz")}</Label>
      <h2 className="font-display text-[1.6rem] font-semibold leading-tight text-balance" data-testid="prompt">{sentenceText(step.sentence, course.from)}</h2>
      <div className={`card flex min-h-32 flex-wrap content-start gap-2 p-3.5 ${verdict ? (verdict.ok ? "border-good" : "border-bad") : ""}`} lang={course.lang} data-testid="built">
        {chosen.map((i) => (
          <button key={i} type="button" disabled={!!verdict} onClick={() => setChosen(chosen.filter((x) => x !== i))} className={`${tile} bg-surface`}>{step.tiles[i]}</button>
        ))}
        {!verdict && <span aria-hidden className="h-11 w-20 rounded-xl border-2 border-dashed border-line" />}
      </div>
      <div className="flex flex-wrap justify-center gap-2" lang={course.lang}>
        {step.tiles.map((w, i) => {
          const used = chosen.includes(i);
          return <button key={i} type="button" disabled={!!verdict || used} onClick={() => setChosen([...chosen, i])} data-testid="tile" className={`${tile} ${used ? "border-transparent bg-raised text-transparent" : "bg-surface"}`}>{w}</button>;
        })}
      </div>
      {!verdict && <Button className="mt-auto w-full shrink-0" disabled={!chosen.length} onClick={check} data-testid="check">{t("Prüfen")}</Button>}
    </div>
  );
}

const LETTERS: Record<Lang, string> = { es: "áéíóúüñ", fr: "àâçéèêëîïôœùû", de: "äöüß", en: "" };
/** Write the word oneself. Small slips count as right, with a remark (lib/languages.ts, checkTyped). */
function TypeStep({ step: { word }, course, speak, quiet, verdict, onJudge }: Props<"type">) {
  const t = useT();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const put = (c: string) => {
    const el = field.current, a = el?.selectionStart ?? text.length, b = el?.selectionEnd ?? text.length;
    setText(text.slice(0, a) + c + text.slice(b));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + c.length, a + c.length); });
  };
  const check = () => {
    if (!text.trim() || verdict) return;
    const { ok, note, best: w } = checkTyped(text, word[course.lang], course.lang, course.content.words.filter((x) => x.id !== word.id).flatMap((x) => x[course.lang]));
    if (!quiet) speak(w);
    onJudge({ ok, note: note === "accent" ? t("Achte auf die Schreibweise: {w}", { w }) : note === "article" ? t("Mit Artikel: {w}", { w }) : note === "typo" ? t("Ein kleiner Tippfehler. Richtig ist: {w}", { w }) : note === "wrong-article" ? t("Das Wort stimmt, der Artikel nicht: {w}", { w }) : ok ? undefined : t("Richtig ist: {w}", { w }) });
  };
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); check(); }}>
      <Label>{t("Schreib es auf {l}", { l: t(LANG_NAME[course.lang]) })}</Label>
      <div className="flex items-center gap-3">
        <Picture pic={word.pic} size={64} />
        <label htmlFor={id} className="min-w-0 break-words font-display text-[1.8rem] font-semibold leading-tight" data-testid="prompt">{word[course.from][0]}</label>
      </div>
      <input ref={field} id={id} value={text} onChange={(e) => setText(e.target.value)} readOnly={!!verdict} lang={course.lang} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="done" maxLength={60} data-testid="typed"
        className={`h-14 w-full rounded-2xl border bg-surface px-4 text-xl font-semibold outline-none ${verdict ? (verdict.ok ? "border-good" : "border-bad") : "border-line focus:border-ink"}`} />
      {!verdict && LETTERS[course.lang] && (
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(LETTERS[course.lang].length, 8)}, minmax(0, 3rem))` }} lang={course.lang}>
          {[...LETTERS[course.lang]].map((c) => <button key={c} type="button" onClick={() => put(c)} className="press h-11 rounded-xl bg-raised text-lg font-semibold">{c}</button>)}
        </div>
      )}
      {!verdict && <Button type="submit" className="w-full" disabled={!text.trim()} data-testid="check">{t("Prüfen")}</Button>}
    </form>
  );
}

export default function StepView({ step, ...base }: Base & { step: Step }) {
  switch (step.kind) {
    case "new": return <NewStep step={step} {...base} />;
    case "friend": return <FriendStep step={step} {...base} />;
    case "idiom": return <IdiomStep step={step} {...base} />;
    case "choice": return <ChoiceStep step={step} {...base} />;
    case "hear": return <HearStep step={step} {...base} />;
    case "pairs": return <PairsStep step={step} {...base} />;
    case "build": return <BuildStep step={step} {...base} />;
    case "type": return <TypeStep step={step} {...base} />;
  }
}
