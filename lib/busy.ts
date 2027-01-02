// Something is running against the clock (a minigame, a duel question): nothing else may cover it meanwhile.
import { useEffect } from "react";

const running = new Set<object>();
export const isBusy = () => running.size > 0;

/** Marks the time during which `on` is true. */
export function useBusy(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const mine = {};
    running.add(mine);
    return () => void running.delete(mine);
  }, [on]);
}
