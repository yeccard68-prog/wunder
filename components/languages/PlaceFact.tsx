"use client";

import { ExternalLink } from "lucide-react";
import { tint } from "@/components/ui";
import { placeOf, type Lang, type Stop } from "@/lib/languages";
import { useT } from "@/lib/store";

/** What is worth knowing about the town of a stop, with the article it comes from. */
export function PlaceFact({ stop, lang, from }: { stop: Stop; lang: Lang; from: Lang }) {
  const t = useT();
  const { city, fact, source } = placeOf(stop, lang, from);
  return (
    <div className="rounded-3xl p-5 text-white" style={{ background: tint("var(--language)") }} data-testid="place-fact">
      <p className="text-xs font-semibold uppercase tracking-wider opacity-85">{t("Wusstest du?")} · {city}</p>
      <p className="mt-2 font-display text-lg font-semibold leading-snug">{fact}</p>
      <a href={`https://de.wikipedia.org/wiki/${encodeURIComponent(source.replace(/ /g, "_"))}`} target="_blank" rel="noopener noreferrer" className="mt-2.5 inline-flex items-center gap-1 text-xs underline opacity-85">
        {t("Quelle: Wikipedia, „{a}“", { a: source })} <ExternalLink size={11} />
      </a>
    </div>
  );
}
