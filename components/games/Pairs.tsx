"use client";

// Doppelgänger: every picture lies there twice, face down – turn over two at a time and find all the pairs. Two that
// don't match turn back after a moment, or at once when the next card is tapped.
import { useEffect, useMemo, useState } from "react";
import {
  Apple, Bird, Cat, Cherry, Cloud, Fish, Flower2, Key, Moon, Rabbit, Rocket, Sailboat, Snail, Snowflake, Sun, TreePine, Turtle, Umbrella,
  type LucideIcon,
} from "lucide-react";
import { tint } from "@/components/ui";
import { pairCards } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { tap, useStopwatch, type PlayProps } from "./common";

/** As many as PICTURES in lib/games.ts: outlines that are easy to tell apart, each with a name for screen readers. */
export const PICTURE: [LucideIcon, string, string][] = [
  [Sun, "Sonne", "#d97706"], [Moon, "Mond", "#6366f1"], [Cloud, "Wolke", "#0284c7"], [Snowflake, "Schneeflocke", "#0891b2"],
  [Umbrella, "Regenschirm", "#be185d"], [Fish, "Fisch", "#0d9488"], [Bird, "Vogel", "#b45309"], [Cat, "Katze", "#c2410c"],
  [Rabbit, "Hase", "#7c3aed"], [Turtle, "Schildkröte", "#4d7c0f"], [Snail, "Schnecke", "#a16207"], [Apple, "Apfel", "#dc2626"],
  [Cherry, "Kirsche", "#be123c"], [Flower2, "Blume", "#c026d3"], [TreePine, "Tanne", "#15803d"], [Rocket, "Rakete", "#475569"],
  [Sailboat, "Segelboot", "#1d4ed8"], [Key, "Schlüssel", "#854d0e"],
];

export default function Pairs({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const cards = useMemo(() => pairCards(level, seed), [level, seed]);
  const [open, setOpen] = useState<number[]>([]); // the cards turned over in this try, at most two
  const [found, setFound] = useState<number[]>([]); // the pictures of the pairs found
  const [tries, setTries] = useState(0);
  const [now, elapsed] = useStopwatch();
  const pairs = cards.length / 2, cols = cards.length > 16 ? 5 : 4;

  useEffect(() => {
    if (open.length < 2) return;
    const id = setTimeout(() => setOpen([]), 900);
    return () => clearTimeout(id);
  }, [open]);

  const turn = (i: number) => {
    if (found.includes(cards[i]) || (open.length === 1 && open[0] === i)) return;
    if (open.length !== 1) return setOpen([i]); // the first card of a try – two wrong ones still open turn back
    setTries(tries + 1);
    if (cards[open[0]] !== cards[i]) return setOpen([open[0], i]);
    setOpen([]);
    setFound([...found, cards[i]]);
    if (found.length + 1 === pairs) onEnd(Math.round(elapsed()), t("{n} Versuche für {m} Paare", { n: tries + 1, m: pairs }));
  };
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="tnum text-sm font-semibold text-muted" data-testid="pairs-status" aria-live="polite">{t("{a} von {b} Paaren", { a: found.length, b: pairs })}</p>
        <p className="tnum text-sm font-semibold" aria-hidden>{(now / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s</p>
      </div>
      <div className="mx-auto grid max-w-[var(--game-w,100%)] gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {cards.map((picture, i) => {
          const [Icon, name, color] = PICTURE[picture];
          const done = found.includes(picture), up = done || open.includes(i);
          return (
            <button
              key={i}
              {...tap(() => turn(i))}
              data-testid="pair-card"
              data-up={up}
              aria-label={up ? t(name) : t("Karte {n}", { n: i + 1 })}
              className="aspect-square touch-manipulation select-none [perspective:400px]"
            >
              <span className="relative block h-full w-full transition-transform duration-200 [transform-style:preserve-3d]" style={{ transform: up ? "rotateY(180deg)" : undefined }}>
                <span className="absolute inset-0 flex items-center justify-center rounded-2xl text-white/60 [backface-visibility:hidden]" style={{ background: tint("var(--culture)") }}>
                  <span className="h-2 w-2 rounded-full bg-current" />
                </span>
                <span className={`absolute inset-0 flex items-center justify-center rounded-2xl bg-white [backface-visibility:hidden] [transform:rotateY(180deg)] ${done ? "opacity-45" : "shadow"}`}>
                  {up && <Icon className="h-3/5 w-3/5" strokeWidth={1.75} style={{ color }} aria-hidden />}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
