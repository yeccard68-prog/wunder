"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight, Trophy } from "lucide-react";
import GameShell, { GAME_ICON } from "@/components/games/GameShell";
import { scoreText } from "@/components/games/common";
import { tint } from "@/components/ui";
import { today } from "@/lib/gamification";
import { GROUPS, gameById, gameOfDay, gamesFor, gameState, levelOf, resultKey, todaysBest, type Game, type GameId } from "@/lib/games";
import { useStore, useT } from "@/lib/store";

/** "Minispiele": short games of speed, feel, thinking and knowledge, the game of the day on top. `?g=<id>` opens a game. */
export default function GamesPage() {
  const { state } = useStore();
  const t = useT();
  const locale = state.settings.locale;
  const level = levelOf(state.ageBand);
  const [openId, setOpenId] = useState<GameId | null>(null);
  useEffect(() => {
    const g = gameById(new URLSearchParams(window.location.search).get("g"));
    if (g) setOpenId(g.id);
  }, []);
  const open = (id: GameId | null) => {
    setOpenId(id);
    window.history.replaceState(null, "", id ? `?g=${id}` : window.location.pathname);
    window.scrollTo(0, 0);
  };
  const games = gamesFor(level), game = games.find((g) => g.id === openId);
  if (game)
    return (
      <div className="space-y-4">
        <button onClick={() => open(null)} className="press -ml-1 flex items-center gap-1.5 text-sm font-semibold text-muted">
          <ArrowLeft size={18} /> {t("Alle Minispiele")}
        </button>
        <GameShell key={game.id} game={game} onClose={() => open(null)} />
      </div>
    );

  const st = gameState(state), date = today(), daily = gameOfDay(date, level);
  const DailyIcon = GAME_ICON[daily.id];
  const dailyToday = todaysBest(st, daily.id, level, date);
  const played = (g: Game) => st.best[resultKey(g.id, level)] !== undefined;
  return (
    <div className="space-y-4">
      <Link href="/explore/" className="press -ml-1 flex items-center gap-1.5 text-sm font-semibold text-muted">
        <ArrowLeft size={18} /> {t("Zurück zu Entdecken")}
      </Link>
      <header>
        <h1 className="font-display text-3xl font-semibold leading-tight">{t("Minispiele")}</h1>
        <p className="text-sm text-muted">{t("{n} kurze Spiele für zwischendurch, jedes in etwa einer Minute vorbei.", { n: games.length })}</p>
      </header>

      <button
        onClick={() => open(daily.id)}
        data-testid="game-of-the-day"
        className="press flex w-full items-center gap-4 rounded-3xl p-5 text-left text-white"
        style={{ background: tint(daily.color) }}
      >
        <DailyIcon size={34} className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wide opacity-80">{t("Spiel des Tages")}</span>
          <span className="block font-display text-2xl font-semibold leading-tight">{t(daily.name)}</span>
          <span className="block text-sm opacity-90">
            {dailyToday === undefined ? t(daily.skill) : t("Heute: {s}", { s: scoreText(daily, dailyToday, t, locale) })}
          </span>
        </span>
        <ChevronRight className="shrink-0" />
      </button>

      {GROUPS.map(([id, name]) => {
        const own = games.filter((g) => g.group === id);
        return (
          <section key={id} className="space-y-2" data-testid="game-group">
            <h2 className="font-display text-xl font-semibold">{t(name)}</h2>
            <ul className="card divide-y divide-line overflow-hidden">
              {/* what is still new to you comes first */}
              {[...own.filter((g) => !played(g)), ...own.filter(played)].map((g) => {
                const Icon = GAME_ICON[g.id], best = st.best[resultKey(g.id, level)];
                return (
                  <li key={g.id}>
                    <button onClick={() => open(g.id)} data-testid="game-row" className="press flex w-full items-center gap-3 px-3.5 py-3 text-left">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: tint(g.color) }}>
                        <Icon size={22} aria-hidden />
                      </span>
                      {/* on a very narrow screen the best result moves under the name */}
                      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span>
                          <span className="block font-semibold leading-tight">{t(g.name)}</span>
                          <span className="block text-sm text-muted">{t(g.skill)}</span>
                        </span>
                        {best === undefined ? <span className="sr-only">{t("Noch nicht gespielt")}</span> : (
                          <span className="tnum flex items-center gap-1 text-sm font-semibold">
                            <Trophy size={14} className="text-accent" aria-hidden />
                            <span className="sr-only">{t("Bestwert {s}", { s: scoreText(g, best, t, locale) })}</span>
                            <span aria-hidden>{scoreText(g, best, t, locale)}</span>
                          </span>
                        )}
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="text-center text-xs text-muted">{t("Deine Ergebnisse bleiben auf diesem Gerät.")}</p>
    </div>
  );
}
