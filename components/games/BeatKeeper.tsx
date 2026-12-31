"use client";

// Taktgefühl: a light beats four times, then you go on alone – eight taps in the same tempo. Three tempos; the score is how
// far the gaps between your taps were from the beat, on average. Light instead of sound: the app is silent until asked.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { BEATS_GIVEN, BEAT_TAPS, average, beatResult, beatTempos } from "@/lib/games";
import { useT } from "@/lib/store";
import { useFrames, type PlayProps } from "./common";

type Step = "watch" | "tap" | "shown";
const LEAD = 700; // before the first beat
const FLASH = 140; // how long the light is on

export default function BeatKeeper({ level, seed, onEnd }: PlayProps) {
  const t = useT();
  const tempos = useMemo(() => beatTempos(level, seed), [level, seed]);
  const [round, setRound] = useState(0);
  const [step, setStep] = useState<Step>("watch");
  const [given, setGiven] = useState(0); // the beats that have been
  const [lit, setLit] = useState(false);
  const [taps, setTaps] = useState<number[]>([]);
  const [offs, setOffs] = useState<number[]>([]);
  const start = useRef(0); // when the first beat of this round is due
  const flash = useRef(0); // when the light went on
  const beat = tempos[round], result = beatResult(taps, beat);

  useFrames(() => {
    const now = performance.now();
    if (!start.current) start.current = now + LEAD;
    if (step === "watch") {
      const n = Math.max(0, Math.min(BEATS_GIVEN, Math.floor((now - start.current) / beat) + 1));
      if (n > given) {
        flash.current = start.current + (n - 1) * beat;
        setGiven(n);
      }
      if (now > start.current + (BEATS_GIVEN - 1 + 0.4) * beat) setStep("tap");
    }
    const on = flash.current > 0 && now - flash.current < FLASH;
    if (on !== lit) setLit(on);
  });
  const hit = () => {
    if (step !== "tap") return;
    const now = performance.now(), all = [...taps, now];
    flash.current = now;
    setLit(true);
    setTaps(all);
    if (all.length < BEAT_TAPS) return;
    setOffs([...offs, beatResult(all, beat).off]);
    setStep("shown");
  };
  const next = useEffectEvent(() => {
    if (round === tempos.length - 1) return onEnd(average(offs), offs.map((o) => `${o} ms`).join(" · "));
    start.current = performance.now() + LEAD;
    setRound(round + 1);
    setTaps([]);
    setGiven(0);
    setStep("watch");
  });
  useEffect(() => {
    if (step !== "shown") return;
    const id = setTimeout(() => next(), 2200);
    return () => clearTimeout(id);
  }, [step]);

  const dot = (on: boolean, k: number, color: string) => <span key={k} className="h-2.5 w-2.5 rounded-full" style={{ background: on ? color : "var(--line)" }} />;
  return (
    <div className="space-y-3">
      <p className="text-center text-sm font-semibold text-muted" data-testid="beat-status">{t("Tempo {n} von {m}", { n: round + 1, m: tempos.length })}</p>
      <button
        data-testid="beat-pad"
        data-step={step}
        className="flex min-h-[var(--game-h,45vh)] w-full touch-none select-none flex-col items-center justify-evenly rounded-3xl bg-raised px-5 py-4 text-center [-webkit-touch-callout:none]"
        onPointerDown={(e) => { if (e.pointerType !== "mouse" || e.button === 0) hit(); }}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          if (!e.repeat) hit();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="font-display text-xl font-semibold" aria-live="polite">
          {step === "watch" ? t("Achte auf den Takt …") : step === "tap" ? t("Jetzt du – im selben Tempo!") : t("{n} ms daneben", { n: result.off })}
        </span>
        <span
          className="tnum flex h-28 w-28 items-center justify-center rounded-full font-display text-5xl font-semibold text-surface"
          style={{ background: "var(--music)", opacity: lit ? 1 : 0.35, transform: lit ? "scale(1.12)" : undefined, transition: lit ? undefined : "transform .2s ease-out, opacity .2s ease-out" }}
          data-testid="beat-light"
        >
          {step === "watch" ? given || "" : step === "tap" ? taps.length || "" : ""}
        </span>
        <span className="flex flex-col items-center gap-2">
          <span className="flex items-center gap-1.5" aria-hidden>
            {Array.from({ length: BEATS_GIVEN }, (_, k) => dot(k < given, k, "var(--ink)"))}
            <span className="w-2" />
            {Array.from({ length: BEAT_TAPS }, (_, k) => dot(k < taps.length, k, "var(--music)"))}
          </span>
          <span className="min-h-5 text-sm text-muted">
            {step === "shown" ? (Math.abs(result.drift) <= 12 ? t("Genau im Tempo") : result.drift < 0 ? t("Etwas zu schnell") : t("Etwas zu langsam")) : step === "tap" ? t("Noch {n}", { n: BEAT_TAPS - taps.length }) : ""}
          </span>
        </span>
      </button>
    </div>
  );
}
