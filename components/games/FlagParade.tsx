"use client";

// Flaggenparade: a country and four flags – tap the right one. 30 seconds. A wrong tap costs a point and says whose flag
// that is; the right one is still to be found. The time starts once the first flags are there.
import { useEffect, useMemo, useState } from "react";
import { GAME_SECONDS, tally } from "@/lib/games";
import { countryName, flagRounds, flagUrl, type Country, type FlagRound } from "@/lib/games-world";
import { useStore, useT } from "@/lib/store";
import { TimeBar, tap, useCountdown, type PlayProps } from "./common";
import { Waiting, useLoaded } from "./later";

const picture = (url: string) =>
  new Promise<void>((done, fail) => {
    const img = new Image();
    img.onload = () => done();
    img.onerror = () => fail(new Error(url));
    img.src = url;
  });
const pictures = (rounds: FlagRound[]) => Promise.all(rounds.flatMap((r) => r.options.map((c) => picture(flagUrl(c)))));

export default function FlagParade(props: PlayProps) {
  const rounds = useMemo(() => flagRounds(props.level, props.seed), [props.level, props.seed]);
  const { got, failed, retry } = useLoaded(() => pictures(rounds.slice(0, 3)));
  return got ? <Parade {...props} rounds={rounds} /> : <Waiting failed={failed} onRetry={retry} />;
}

function Parade({ onEnd, rounds }: PlayProps & { rounds: FlagRound[] }) {
  const t = useT();
  const locale = useStore().state.settings.locale;
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [missed, setMissed] = useState<Country[]>([]); // the flags of this round tapped by mistake
  const left = useCountdown(GAME_SECONDS * 1000, () => onEnd(tally(right, wrong), t("{a} richtig · {b} falsch", { a: right, b: wrong })));
  const { answer, options } = rounds[right % rounds.length];
  useEffect(() => {
    pictures(rounds.slice(right + 2, right + 5)).catch(() => {}); // the next ones, so that they are there at once
  }, [right, rounds]);

  const pick = (c: Country) => {
    if (left <= 0 || missed.includes(c)) return;
    if (c === answer) {
      setRight(right + 1);
      setMissed([]);
    } else {
      setWrong(wrong + 1);
      setMissed([...missed, c]);
    }
  };
  return (
    <div className="space-y-3">
      <TimeBar left={left} total={GAME_SECONDS * 1000} color="var(--business)" />
      <h2 key={answer.iso} className="pop flex min-h-15 items-center justify-center text-balance text-center font-display text-2xl font-semibold leading-tight" data-testid="flag-country" aria-live="polite">
        {countryName(answer, locale)}
      </h2>
      <div className="mx-auto grid max-w-[var(--game-w,100%)] grid-cols-2 gap-2.5">
        {options.map((c, i) => {
          const out = missed.includes(c);
          return (
            <button
              key={`${answer.iso}-${c.iso}`}
              {...tap(() => pick(c))}
              data-testid="flag-option"
              data-iso={c.iso}
              aria-label={out ? countryName(c, locale) : t("Flagge {n}", { n: i + 1 })}
              className={`card relative aspect-[3/2] touch-manipulation select-none ${out ? "shake" : ""}`}
            >
              <span className={`absolute inset-2.5 flex items-center justify-center ${out ? "opacity-20" : ""}`}>
                {/* the hint of a shadow gives white stripes an edge, whatever the shape of the flag */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={flagUrl(c)} alt="" draggable={false} className="max-h-full max-w-full" style={{ filter: "drop-shadow(0 0 1px color-mix(in oklab, var(--ink) 55%, transparent))" }} />
              </span>
              {out && <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-sm font-semibold leading-tight">{countryName(c, locale)}</span>}
            </button>
          );
        })}
      </div>
      <p className="tnum text-center text-sm font-semibold">{t("{a} richtig · {b} falsch", { a: right, b: wrong })}</p>
    </div>
  );
}
