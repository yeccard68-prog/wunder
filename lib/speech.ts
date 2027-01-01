"use client";

// Reads words and sentences of the "Sprachreise" aloud with a voice that is already on the device. Free of charge, and
// nothing leaves the device: voices that would send the text to a server are not used. Without a voice for the language
// the listening exercises are left out (lib/languages.ts, `voice`).
import { useCallback, useEffect, useState } from "react";
import type { Lang } from "./languages";

const TAGS: Record<Lang, string[]> = { de: ["de-de", "de-at"], en: ["en-gb", "en-us", "en-au"], es: ["es-es", "es-mx", "es-us"], fr: ["fr-fr", "fr-ca"] };
type Voice = Pick<SpeechSynthesisVoice, "lang" | "localService" | "name">;
const tag = (v: Voice) => v.lang.replace("_", "-").toLowerCase(); // Android writes es_ES

/** The best voice on the device for a language: the usual country first; null = none. */
export function pickVoice<V extends Voice>(voices: V[], lang: Lang): V | null {
  const own = voices.filter((v) => v.localService && tag(v).split("-")[0] === lang);
  const place = (v: V) => { const i = TAGS[lang].indexOf(tag(v)); return i < 0 ? TAGS[lang].length : i; };
  return own.sort((a, b) => place(a) - place(b))[0] ?? null;
}

const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);
let waiting: ReturnType<typeof setTimeout> | undefined;

function say(text: string, voice: SpeechSynthesisVoice, slow: boolean) {
  const s = synth();
  if (!s) return;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang.replace("_", "-");
  u.rate = slow ? 0.55 : 0.9;
  clearTimeout(waiting);
  if (!s.speaking && !s.pending) return s.speak(u);
  s.cancel(); // what is still being read stops; some browsers swallow a text that follows at once
  waiting = setTimeout(() => s.speak(u), 90);
}
export function hush() {
  clearTimeout(waiting);
  synth()?.cancel();
}

/** voice: undefined = still looking, null = the device has none for this language. Leaving the screen stops the reading. */
export function useVoice(lang: Lang | null) {
  const [found, setFound] = useState<{ lang: Lang; voice: SpeechSynthesisVoice | null } | null>(null);
  useEffect(() => {
    if (!lang) return;
    const s = synth();
    const look = () => {
      const voice = s && pickVoice(s.getVoices(), lang);
      if (voice) setFound({ lang, voice });
      return !!voice;
    };
    // the list often arrives a moment after the page: wait for it, but not for ever
    const late = look() ? undefined : setTimeout(() => look() || setFound({ lang, voice: null }), s ? 1500 : 0);
    s?.addEventListener?.("voiceschanged", look);
    return () => {
      clearTimeout(late);
      s?.removeEventListener?.("voiceschanged", look);
      hush();
    };
  }, [lang]);
  const voice = found && found.lang === lang ? found.voice : undefined;
  const speak = useCallback((text: string, slow = false) => voice && say(text, voice, slow), [voice]);
  return { voice, speak };
}
