"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import GameShell, { GAME_ICON } from "@/components/games/GameShell";
import { scoreText } from "@/components/games/common";
import { today } from "@/lib/gamification";
import { GAMES, gameById, gameOfDay, gameState, levelOf, resultKey, todaysBest, type GameId } from "@/lib/games";
import { useStore, useT } from "@/lib/store";

const tint = (color: string) => `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, #11100e))`;

/** "Minispiele": six short games of speed, skill and memory, the game of the day on top. `?g=<id>` opens a game. */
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
  const game = gameById(openId);
  if (game)
    return (
      <div className="space-y-4">
        <button onClick={() => open(null)} className="press -ml-1 flex items-center gap-1.5 text-sm font-semibold text-muted">
          <ArrowLeft size={18} /> {t("Alle Minispiele")}
        </button>
        <GameShell key={game.id} game={game} onClose={() => open(null)} />
      </div>
    );

  const st = gameState(state), date = today(), daily = gameOfDay(date);
  const DailyIcon = GAME_ICON[daily.id];
  const dailyToday = todaysBest(st, daily.id, level, date);
  return (
    <div className="space-y-4">
      <Link href="/explore/" className="press -ml-1 flex items-center gap-1.5 text-sm font-semibold text-muted">
        <ArrowLeft size={18} /> {t("Zurück zu Entdecken")}
      </Link>
      <header>
        <h1 className="font-display text-3xl font-semibold leading-tight">{t("Minispiele")}</h1>
        <p className="text-sm text-muted">{t("Kurze Spiele für zwischendurch: Reaktion, Tempo, Geschick und Gedächtnis. Jedes ist in unter einer Minute vorbei.")}</p>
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

      <ul className="space-y-2.5">
        {GAMES.map((g) => {
          const Icon = GAME_ICON[g.id], best = st.best[resultKey(g.id, level)];
          return (
            <li key={g.id}>
              <button onClick={() => open(g.id)} data-testid="game-row" className="press card flex w-full items-center gap-4 p-4 text-left">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: g.color }}>
                  <Icon size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(g.name)}</span>
                  <span className="block text-sm text-muted">
                    {t(g.skill)} · {best === undefined ? t("Noch nicht gespielt") : t("Bestwert {s}", { s: scoreText(g, best, t, locale) })}
                  </span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-muted" />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-center text-xs text-muted">{t("Deine Ergebnisse bleiben auf diesem Gerät.")}</p>
    </div>
  );
}
