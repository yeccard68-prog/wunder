"use client";

// The frame around a minigame: the rules and your best before the start, a 3-2-1 countdown, the game, the result.
// Leaving the app during a run (another app, screen off) voids it – the clock would have run on.
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Calculator, Grid3x3, Hash, Palette, RotateCcw, Sparkles, Trophy, Zap, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui";
import { today } from "@/lib/gamification";
import { gameOfDay, gameState, levelOf, recordResult, resultKey, type Game, type GameId } from "@/lib/games";
import { useStore, useT } from "@/lib/store";
import { scoreText, type PlayProps } from "./common";
import ColorTrap from "./ColorTrap";
import Fireflies from "./Fireflies";
import Memory from "./Memory";
import NumberHunt from "./NumberHunt";
import Reaction from "./Reaction";
import SortBlitz from "./SortBlitz";

const PLAY: Record<GameId, ComponentType<PlayProps>> = {
  blitzstart: Reaction, zahlenjagd: NumberHunt, farbfalle: ColorTrap, gluehwuermchen: Fireflies, merkfeld: Memory, sortierblitz: SortBlitz,
};
export const GAME_ICON: Record<GameId, LucideIcon> = {
  blitzstart: Zap, zahlenjagd: Hash, farbfalle: Palette, gluehwuermchen: Sparkles, merkfeld: Grid3x3, sortierblitz: Calculator,
};

type Phase = "intro" | "countdown" | "play" | "result" | "paused";
interface Result {
  score: number;
  detail?: string;
  record: boolean; // better than an earlier best
  first: boolean; // the first result at all
  best: number;
}

export default function GameShell({ game, onClose }: { game: Game; onClose: () => void }) {
  const { state, getState, update } = useStore();
  const t = useT();
  const locale = state.settings.locale;
  const level = levelOf(state.ageBand);
  const [phase, setPhase] = useState<Phase>("intro");
  const [count, setCount] = useState(3);
  const [run, setRun] = useState(0);
  const [seed, setSeed] = useState("");
  const ended = useRef(0); // the last run whose result is in
  const [result, setResult] = useState<Result | null>(null);
  const [armed, setArmed] = useState(false); // the result's buttons wait a moment: a tap that ended the game must not start the next
  const best = gameState(state).best[resultKey(game.id, level)];
  const Icon = GAME_ICON[game.id], Play = PLAY[game.id];

  const start = () => {
    setRun(run + 1);
    setSeed(`${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setCount(3);
    setResult(null);
    setArmed(false);
    setPhase("countdown");
  };
  useEffect(() => {
    if (phase !== "countdown") return;
    const id = setTimeout(() => (count > 1 ? setCount(count - 1) : setPhase("play")), 600);
    return () => clearTimeout(id);
  }, [phase, count]);
  useEffect(() => {
    if (phase !== "countdown" && phase !== "play") return;
    const away = () => document.visibilityState === "hidden" && setPhase("paused");
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, [phase]);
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

  return (
    <div className="space-y-5" data-testid="game" data-game={game.id}>
      <header className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: game.color }}>
          <Icon size={24} />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold leading-tight">{t(game.name)}</h1>
          <p className="text-sm text-muted">
            {t(game.skill)}
            {gameOfDay(today()).id === game.id && <> · {t("Spiel des Tages")}</>}
          </p>
        </div>
      </header>

      {phase === "intro" && (
        <section className="rise space-y-5">
          <p className="leading-relaxed">{t(game.goal)}</p>
          <p className="flex items-center gap-2 text-sm font-semibold text-muted">
            <Trophy size={16} />
            {best === undefined ? t("Noch nicht gespielt") : t("Dein Bestwert: {s}", { s: scoreText(game, best, t, locale) })}
          </p>
          <Button className="w-full" onClick={start} data-testid="game-start">{t("Los geht’s")}</Button>
        </section>
      )}

      {phase === "countdown" && (
        <div className="flex min-h-[50vh] items-center justify-center" aria-live="assertive">
          <span key={count} className="pop tnum font-display text-8xl font-semibold" data-testid="game-countdown">{count}</span>
        </div>
      )}

      {phase === "play" && <Play key={run} level={level} seed={seed} onEnd={end} />}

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
            <Button variant="secondary" onClick={onClose} disabled={!armed}>{t("Anderes Spiel")}</Button>
            <Button onClick={start} disabled={!armed} data-testid="game-again"><RotateCcw size={18} /> {t("Nochmal")}</Button>
          </div>
        </section>
      )}
    </div>
  );
}
