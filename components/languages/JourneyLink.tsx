"use client";

import Link from "next/link";
import { ArrowRight, Languages } from "lucide-react";
import { tint } from "@/components/ui";
import { coursesFor, courseState, dueWords, LANG_NAME, nextLesson, started, STOPS, type Lang } from "@/lib/languages";
import { useStore, useT } from "@/lib/store";

/** What there is to say about the language someone is learning: how far they have come and how many words are due. */
export function useJourney(): { lang: Lang; text: string; due: number } | null {
  const { state } = useStore();
  const t = useT();
  const langs = coursesFor(state.settings.locale), active = state.languages?.active;
  const lang = active && langs.includes(active) ? active : langs.find((l) => started(courseState(state.languages, l)));
  if (!lang) return null;
  const c = courseState(state.languages, lang), due = dueWords(c).length, next = nextLesson(c);
  const place = next ? t("Station {n} von {m}", { n: next.stop, m: STOPS }) : t("Alle Stationen geschafft");
  return { lang, due, text: `${t(LANG_NAME[lang])} · ${due === 0 ? place : due === 1 ? t("1 Wort ist wieder dran") : t("{n} Wörter sind wieder dran", { n: due })}` };
}

/** The way to the "Sprachreise" from "Entdecken": wide, below the ways to play. */
export default function JourneyLink() {
  const t = useT();
  const mine = useJourney(), langs = coursesFor(useStore().state.settings.locale).map((l) => t(LANG_NAME[l]));
  return (
    <Link href={mine ? `/languages/?l=${mine.lang}` : "/languages/"} className="press flex items-center gap-4 rounded-3xl p-5 text-white" style={{ background: tint("var(--language)") }} data-testid="explore-languages">
      <Languages size={34} className="shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-2xl font-semibold leading-tight">{t("Sprachreise")}</span>
        <span className="mt-0.5 block text-sm leading-snug opacity-90">{mine ? mine.text : t("{a}, {b} oder {c} lernen, in Lektionen von etwa drei Minuten", { a: langs[0], b: langs[1], c: langs[2] })}</span>
      </span>
      <ArrowRight size={20} className="shrink-0" aria-hidden />
    </Link>
  );
}
