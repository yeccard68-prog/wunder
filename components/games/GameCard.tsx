"use client";

// A minigame as a card of the feed: played right there, in the card. While a run is on, touches on the field belong to
// the game and do not swipe the feed; the cross ends the run, and so does swiping on (past the edge of the field).
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { Gamepad2, X } from "lucide-react";
import { Button, tint } from "@/components/ui";
import { today } from "@/lib/gamification";
import { gameOfDay, levelOf, type Game } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { BestLine, GAME_ICON, Stage, useRun } from "./GameShell";

/** The field has to fit between the header and the navigation, whatever the screen: heights and widths follow the screen's height. */
const FIT = { "--game-h": "40dvh", "--game-w": "46dvh" } as CSSProperties;

export default function GameCard({ game }: { game: Game }) {
  const t = useT();
  const { state } = useStore();
  const run = useRun(game);
  const { phase, running, armed } = run;
  const ref = useRef<HTMLElement>(null);
  const [height, setHeight] = useState<number>(); // the card keeps its height from the rules to the result, so nothing jumps under the finger
  const Icon = GAME_ICON[game.id];
  const intro = phase === "intro";

  const begin = () => {
    setHeight(ref.current?.offsetHeight);
    run.start();
  };
  const away = useEffectEvent(run.stop);
  useEffect(() => {
    if (!running || !ref.current) return;
    const obs = new IntersectionObserver(([e]) => !e.isIntersecting && away());
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [running]);

  return (
    // no scroll anchoring: when the content changes, the browser would shift the feed to keep the card's top edge in place – out of the middle
    <article ref={ref} className="card flex flex-col gap-4 p-5 [overflow-anchor:none]" style={{ ...FIT, minHeight: intro ? undefined : height }} data-testid="feed-game" data-game={game.id} data-phase={phase}>
      <div className="flex h-5 shrink-0 items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: game.color }}>
          <Gamepad2 size={14} className="shrink-0" /> {t("Minispiel")} · {t(intro ? game.skill : game.name)}
        </p>
        {running && (
          <button onClick={run.stop} aria-label={t("Abbrechen")} data-testid="game-stop" className="press -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted">
            <X size={18} />
          </button>
        )}
      </div>

      {intro && (
        <>
          <div className="flex flex-col items-center gap-2 rounded-3xl px-5 py-[min(2rem,4dvh)] text-center text-white" style={{ background: tint(game.color) }}>
            <Icon size={52} strokeWidth={1.75} />
            <h2 className="font-display text-3xl font-semibold leading-tight">{t(game.name)}</h2>
            {gameOfDay(today(), levelOf(state.ageBand)).id === game.id && <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{t("Spiel des Tages")}</p>}
          </div>
          <p className="text-[15px] leading-relaxed">{t(game.goal)}</p>
          <BestLine game={game} />
          <Button className="w-full" onClick={begin} data-testid="game-start">{t("Los geht’s")}</Button>
        </>
      )}
      {!intro && (
        <div className={`flex flex-1 flex-col justify-center ${running ? "touch-none" : ""}`} data-testid="game-stage">
          <Stage
            game={game}
            run={run}
            other={
              <Link href="/games/" aria-disabled={!armed} onClick={(e) => !armed && e.preventDefault()} className={`press inline-flex h-12 items-center justify-center rounded-full bg-raised px-3 text-[15px] font-semibold text-ink ${armed ? "" : "opacity-40"}`}>
                {t("Alle Minispiele")}
              </Link>
            }
          />
        </div>
      )}
    </article>
  );
}
