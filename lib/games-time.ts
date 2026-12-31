// Zeitreise: which of two events came first? The rules as pure functions, apart from lib/games.ts because of the events.
// Most of them are the dated events of "Heute vor … Jahren" (content/days.json, each with its source there); the older ones
// below come from the app's timelines "Technik-Meilensteine" and "Wie die Schrift entstand" (content/visuals.json) and from
// its ordering questions, with the sources given there.
import days from "@/content/days.json";
import { rng } from "./gamification";
import type { Level } from "./games";

export interface TimeEvent {
  year: number; // before Christ negative
  about?: boolean; // the year is an estimate
  de: string;
  en: string;
}
const OLDER: TimeEvent[] = [
  { year: -3200, about: true, de: "In Ägypten entstanden die ersten Hieroglyphen.", en: "The first hieroglyphs appeared in Egypt." },
  { year: -2700, about: true, de: "Schreiber drückten Keilschrift in Tontafeln.", en: "Scribes pressed cuneiform signs into clay tablets." },
  { year: -1400, about: true, de: "In China ritzte man Schriftzeichen in Orakelknochen.", en: "In China, characters were carved into oracle bones." },
  { year: -950, about: true, de: "Die Griechen übernahmen die Buchstaben der Phönizier.", en: "The Greeks adopted the letters of the Phoenicians." },
  { year: -600, about: true, de: "In Lydien prägte man die ersten Münzen.", en: "The first coins were struck in Lydia." },
  { year: 150, about: true, de: "Jemand ritzte Runen in einen Kamm. Er trägt die älteste sicher datierte Runeninschrift.", en: "Someone carved runes into a comb. It bears the oldest securely dated runic inscription." },
  { year: 1446, de: "Korea bekam mit Hangeul eine eigens entworfene Schrift.", en: "Korea was given Hangul, a script designed on purpose." },
  { year: 1450, about: true, de: "Johannes Gutenberg druckte mit beweglichen Lettern.", en: "Johannes Gutenberg printed with movable type." },
  { year: 1769, de: "James Watt ließ seine verbesserte Dampfmaschine patentieren.", en: "James Watt patented his improved steam engine." },
  { year: 1825, de: "Die erste öffentliche Eisenbahn mit Dampflok nahm den Betrieb auf.", en: "The first public railway with a steam locomotive began running." },
  { year: 1876, de: "Alexander Graham Bell bekam ein Patent auf das Telefon.", en: "Alexander Graham Bell was granted a patent for the telephone." },
  { year: 1969, de: "Zum ersten Mal betraten Menschen den Mond.", en: "People set foot on the Moon for the first time." },
  { year: 1989, de: "Die Berliner Mauer fiel.", en: "The Berlin Wall came down." },
  { year: 2002, de: "Zum ersten Mal zahlte man mit Euro-Münzen und Euro-Scheinen.", en: "People paid with euro coins and notes for the first time." },
];
/** Not for this game: tied to another event, or about a brand or a living person. */
const LEFT_OUT = ["woerterbuch", "earthrise", "steamboatwillie", "doctorwho", "sesamstrasse", "intel4004", "a380", "kobe-bryant", "kleinschmidt", "deep-fritz"];
export const EVENTS: TimeEvent[] = [
  ...OLDER,
  ...(days as { id: string; year: number; status: string; min_age: number; text: string; translations: { en: { text: string } } }[])
    .filter((d) => d.status === "published" && d.min_age <= 10 && !LEFT_OUT.some((w) => d.id.endsWith(w)))
    .map((d) => ({ year: d.year, de: d.text, en: d.translations.en.text })),
];

export const TIME_PAIRS = 10;
/** How many years lie between the two events of a pair, at least: fewer and fewer. */
export const TIME_GAPS: Record<Level, number[]> = {
  0: [200, 150, 130, 110, 100, 90, 80, 70, 60, 50],
  1: [200, 150, 120, 100, 80, 70, 60, 50, 40, 30],
  2: [200, 120, 90, 70, 55, 45, 35, 28, 22, 16],
};
/** Ten pairs, the earlier event on either side, none of them twice in a run. The gap is at least the one above, and not
 * more than about two and a half times that – so that the last pairs really are harder than the first. */
export function timePairs(level: Level, seed: string): [TimeEvent, TimeEvent][] {
  const r = rng(`zeitreise-${seed}`), left = [...EVENTS], out: [TimeEvent, TimeEvent][] = [];
  const take = (i: number) => left.splice(i, 1)[0];
  for (const gap of TIME_GAPS[level]) {
    for (let tries = 0; ; tries++) {
      const i = Math.floor(r() * left.length), a = left[i], most = gap * (tries < 60 ? 2.5 : 20);
      const fits = left.map((_, j) => j).filter((j) => { const d = Math.abs(left[j].year - a.year); return d >= gap && d <= most; });
      if (!fits.length && tries < 400) continue;
      const b = left[fits[Math.floor(r() * fits.length)]];
      take(left.indexOf(a));
      take(left.indexOf(b));
      out.push(r() < 0.5 ? [a, b] : [b, a]);
      break;
    }
  }
  return out;
}
/** Which of a pair came first: 0 or 1. */
export const earlier = (pair: [TimeEvent, TimeEvent]) => (pair[0].year < pair[1].year ? 0 : 1);
/** "1969", "um 1450", "um 600 v. Chr." */
export function yearText(e: TimeEvent, locale: string): string {
  const de = locale === "de", y = Math.abs(e.year), bc = e.year < 0;
  return `${e.about ? (de ? "um " : "around ") : ""}${y}${bc ? (de ? " v. Chr." : " BC") : ""}`;
}
