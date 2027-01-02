"use client";

// The course of a minigame: the rules and your best before the start, a 3-2-1 countdown, the game, the result. `useRun`
// and `Stage` carry it, in two frames: the page of its own below (/games/) and the card in the feed (GameCard.tsx).
// Leaving the app during a run (another app, screen off) voids it – the clock would have run on.
import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import {
  Balloon, Calculator, Copy, Flag, FlipHorizontal2, Grid3x3, Hash, History, MapPin, Metronome, Move, Palette, Rocket, RotateCcw, Route, Ruler, Salad, ScanSearch,
  Sparkles, Timer, Trophy, Zap,
  type LucideIcon,
} from "lucide-react";
import { Button, tint } from "@/components/ui";
import { useBusy } from "@/lib/busy";
import { today } from "@/lib/gamification";
import { gameOfDay, gameState, levelOf, recordResult, resultKey, type Game, type GameId } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { scoreText, type PlayProps } from "./common";
import ArrowSwipe from "./ArrowSwipe";
import BalloonPuff from "./BalloonPuff";
import BeatKeeper from "./BeatKeeper";
import ColorTrap from "./ColorTrap";
import Fireflies from "./Fireflies";
import LineSense from "./LineSense";
import MazeRun from "./MazeRun";
import MirrorTurn from "./MirrorTurn";
import Memory from "./Memory";
import NumberHunt from "./NumberHunt";
import OddOne from "./OddOne";
import Pairs from "./Pairs";
import Reaction from "./Reaction";
import SortBlitz from "./SortBlitz";
import StarFlight from "./StarFlight";
import TimeSense from "./TimeSense";
import { later } from "./later";

const PLAY: Record<GameId, ComponentType<PlayProps> & { preload?: () => void }> = {
  blitzstart: Reaction, zahlenjagd: NumberHunt, farbfalle: ColorTrap, gluehwuermchen: Fireflies, merkfeld: Memory, sortierblitz: SortBlitz,
  sternenflug: StarFlight, irrgarten: MazeRun, ausreisser: OddOne, pfeilwirbel: ArrowSwipe, ballonpuste: BalloonPuff, zeitgefuehl: TimeSense,
  doppelgaenger: Pairs, augenmass: LineSense, drehwurm: MirrorTurn, taktgefuehl: BeatKeeper,
  flaggenparade: later(() => import("./FlagParade")), punktlandung: later(() => import("./SpotOn")), zeitreise: later(() => import("./TimeTravel")), wortsalat: later(() => import("./WordSalad")),
};
export const GAME_ICON: Record<GameId, LucideIcon> = {
  blitzstart: Zap, zahlenjagd: Hash, farbfalle: Palette, gluehwuermchen: Sparkles, merkfeld: Grid3x3, sortierblitz: Calculator,
  sternenflug: Rocket, irrgarten: Route, ausreisser: ScanSearch, pfeilwirbel: Move, ballonpuste: Balloon, zeitgefuehl: Timer,
  doppelgaenger: Copy, augenmass: Ruler, drehwurm: FlipHorizontal2, taktgefuehl: Metronome,
  flaggenparade: Flag, punktlandung: MapPin, zeitreise: History, wortsalat: Salad,
};

type Phase = "intro" | "countdown" | "play" | "result" | "paused";
interface Result {
  score: number;
  detail?: string;
  record: boolean; // better than an earlier best
  first: boolean; // the first result at all
  best: number;
}

/** The course of one game, run after run. */
export function useRun(game: Game) {
  const { state, getState, update } = useStore();
  const level = levelOf(state.ageBand);
  const [phase, setPhase] = useState<Phase>("intro");
  const [count, setCount] = useState(3);
  const [run, setRun] = useState(0);
  const [seed, setSeed] = useState("");
  const ended = useRef(0); // the last run whose result is in
  const [result, setResult] = useState<Result | null>(null);
  const [armed, setArmed] = useState(false); // the result's buttons wait a moment: a tap that ended the game must not start the next
  const running = phase === "countdown" || phase === "play";
  useBusy(running);

  const start = () => {
    setRun(run + 1);
    setSeed(`${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setCount(3);
    setResult(null);
    setArmed(false);
    setPhase("countdown");
  };
  /** Ends a run without a result, back to the rules. */
  const stop = () => setPhase("intro");
  useEffect(() => {
    if (phase !== "countdown") return;
    const id = setTimeout(() => (count > 1 ? setCount(count - 1) : setPhase("play")), 600);
    return () => clearTimeout(id);
  }, [phase, count]);
  useEffect(() => {
    if (!running) return;
    const away = () => document.visibilityState === "hidden" && setPhase("paused");
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, [running]);
  useEffect(() => {
    if (phase !== "result") return;
    const id = setTimeout(() => setArmed(true), 600);
    return () => clearTimeout(id);
  }, [phase]);

  const end = (score: number, detail?: string) => {
    if (phase !== "play" || ended.current === run) return; // counted once, and never after the run is over
    ended.current = run;
    const r = recordResult(gameState(getState()), game, level, score, today());
    update({ games: r.state });
    setResult({ score, detail, record: r.record, first: r.previous === undefined, best: r.state.best[resultKey(game.id, level)] });
    setPhase("result");
  };
  return { phase, running, count, run, seed, level, result, armed, start, stop, end };
}

/** Your best so far, or that the game is still new to you. */
export function BestLine({ game }: { game: Game }) {
  const { state } = useStore();
  const t = useT();
  const best = gameState(state).best[resultKey(game.id, levelOf(state.ageBand))];
  return (
    <p className="flex items-center gap-2 text-sm font-semibold text-muted">
      <Trophy size={16} />
      {best === undefined ? t("Noch nicht gespielt") : t("Dein Bestwert: {s}", { s: scoreText(game, best, t, state.settings.locale) })}
    </p>
  );
}

/** Everything after the start: countdown, game, interruption, result. `other` is the way out next to "Nochmal". */
export function Stage({ game, run: { phase, count, run, seed, level, result, armed, start, end }, other }: { game: Game; run: ReturnType<typeof useRun>; other: ReactNode }) {
  const locale = useStore().state.settings.locale;
  const t = useT();
  const Play = PLAY[game.id];
  useEffect(() => {
    if (phase === "countdown") Play.preload?.();
  }, [phase, Play]);
  return (
    <>
      {phase === "countdown" && (
        <div className="flex min-h-[var(--game-h,50vh)] items-center justify-center" aria-live="assertive">
          <span key={count} className="pop tnum font-display text-8xl font-semibold" data-testid="game-countdown">{count}</span>
        </div>
      )}

      {phase === "play" && (
        <div data-testid="game-field" data-seed={seed}>
          <Play key={run} level={level} seed={seed} onEnd={end} />
        </div>
      )}

      {phase === "paused" && (
        <section className="rise space-y-4 text-center" data-testid="game-paused">
          <p className="font-display text-xl font-semibold">{t("Unterbrochen")}</p>
          <p className="text-sm text-muted">{t("Du hast die App während der Runde verlassen – sie zählt nicht.")}</p>
          <Button className="w-full" onClick={start}>{t("Nochmal")}</Button>
        </section>
      )}

      {phase === "result" && result && (
        <section className="rise space-y-5 text-center" data-testid="game-result" aria-live="polite">
          <div>
            <p className="text-sm font-semibold text-muted">{t("Dein Ergebnis")}</p>
            <p className="tnum font-display text-5xl font-semibold" data-testid="game-score">{scoreText(game, result.score, t, locale)}</p>
            {result.detail && <p className="tnum mt-1 text-sm text-muted">{result.detail}</p>}
          </div>
          <p className="flex items-center justify-center gap-2 text-sm font-semibold" data-testid="game-best">
            <Trophy size={16} className={result.record || result.first ? "text-accent" : "text-muted"} />
            {result.record ? t("Neuer Bestwert!") : result.first ? t("Dein erster Bestwert") : t("Dein Bestwert: {s}", { s: scoreText(game, result.best, t, locale) })}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {other}
            <Button onClick={start} disabled={!armed} data-testid="game-again"><RotateCcw size={18} /> {t("Nochmal")}</Button>
          </div>
        </section>
      )}
    </>
  );
}

/** A game on its own page. Its field is never higher than what is left between the header and the navigation, so that
 * all of it can be seen without scrolling (`--game-w`: square fields, `--game-h`: the others). */
const FIT = { "--game-w": "max(15rem, calc(100dvh - 19.5rem))", "--game-h": "min(50dvh, calc(100dvh - 20rem))" } as CSSProperties;
export default function GameShell({ game, onClose }: { game: Game; onClose: () => void }) {
  const t = useT();
  const run = useRun(game);
  const Icon = GAME_ICON[game.id];
  const { state } = useStore();
  return (
    <div className="space-y-5" data-testid="game" data-game={game.id} style={FIT}>
      <header className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: tint(game.color) }}>
          <Icon size={24} />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold leading-tight">{t(game.name)}</h1>
          <p className="text-sm text-muted">
            {t(game.skill)}
            {gameOfDay(today(), levelOf(state.ageBand)).id === game.id && <> · {t("Spiel des Tages")}</>}
          </p>
        </div>
      </header>

      {run.phase === "intro" && (
        <section className="rise space-y-5">
          <p className="leading-relaxed">{t(game.goal)}</p>
          <BestLine game={game} />
          <Button className="w-full" onClick={run.start} data-testid="game-start">{t("Los geht’s")}</Button>
        </section>
      )}
      <Stage game={game} run={run} other={<Button variant="secondary" onClick={onClose} disabled={!run.armed}>{t("Anderes Spiel")}</Button>} />
    </div>
  );
}
