"use client";

// For games with code or data of their own (country list, map, words): both are loaded only when the game is played, during
// its countdown. Until everything is there – and when it can't be loaded – `Waiting` takes the place of the game, so its
// clock never runs while something is missing.
import { useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { LoaderCircle, WifiOff } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/store";
import type { PlayProps } from "./common";

export function Waiting({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const t = useT();
  return (
    <div className="flex min-h-[var(--game-h,50vh)] flex-col items-center justify-center gap-4 text-center" role="status" data-testid="game-waiting">
      {failed ? (
        <>
          <WifiOff size={32} className="text-muted" aria-hidden />
          <p className="max-w-64 text-sm text-muted">{t("Das Spiel konnte nicht geladen werden. Bist du online?")}</p>
          <Button variant="secondary" onClick={onRetry}>{t("Nochmal versuchen")}</Button>
        </>
      ) : (
        <LoaderCircle size={28} className="animate-spin text-muted" aria-label={t("Lädt …")} />
      )}
    </div>
  );
}

/** What `load` brings, once it is there; `failed` if it didn't, `retry` tries again. */
export function useLoaded<T>(load: () => Promise<T>) {
  const [got, setGot] = useState<{ value: T } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const run = useEffectEvent(load);
  useEffect(() => {
    let live = true;
    run().then((value) => live && setGot({ value }), () => live && setFailed(true));
    return () => { live = false; };
  }, [tries]);
  const retry = () => {
    setFailed(false);
    setTries(tries + 1);
  };
  return { got: got?.value, failed, retry };
}

/** A game that is loaded when it is played; `preload` starts that ahead of time. */
export function later(load: () => Promise<{ default: ComponentType<PlayProps> }>) {
  function Later(props: PlayProps) {
    const { got, failed, retry } = useLoaded(load);
    const Game = got?.default;
    return Game ? <Game {...props} /> : <Waiting failed={failed} onRetry={retry} />;
  }
  return Object.assign(Later, { preload: () => void load().catch(() => {}) });
}
