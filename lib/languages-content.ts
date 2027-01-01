"use client";

// Loads the texts of the "Sprachreise" when they are needed (the feed card and the page), once per visit.
import { useCallback, useEffect, useState } from "react";
import type { LanguageContent } from "./languages";

let loaded: LanguageContent | null = null;
let pending: Promise<LanguageContent> | null = null;
function load() {
  pending ??= import("./languages-data").then(
    (m) => (loaded = m.CONTENT),
    (e) => {
      pending = null; // no connection: the next try starts afresh
      throw e;
    }
  );
  return pending;
}

/** `content` is null until the texts are there; `failed` = they could not be loaded (`retry` tries again). `when`: false = not needed yet. */
export function useLanguageContent(when = true) {
  const [content, setContent] = useState<LanguageContent | null>(loaded);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (content || !when) return;
    let gone = false;
    load().then((c) => !gone && setContent(c), () => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [content, when, round]);
  const retry = useCallback(() => {
    setFailed(false);
    setRound((n) => n + 1);
  }, []);
  return { content, failed, retry };
}
