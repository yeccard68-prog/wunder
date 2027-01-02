"use client";

// The time in front of the app: a note every 15 minutes, and the "App-Timer" for a limit per day (lib/screentime.ts).
import { useEffect, useRef, useState } from "react";
import { Hourglass, MoonStar, Timer } from "lucide-react";
import { Button, Sheet } from "@/components/ui";
import { isBusy } from "@/lib/busy";
import { liveStreak, today } from "@/lib/gamification";
import { formatLocale } from "@/lib/i18n";
import { leaveApp } from "@/lib/native";
import { changeTime, durationText, extended, IDLE_MS, isOver, LIMITS, minutesLeft, noticeOf, told, useScreenTime, week, withLimit } from "@/lib/screentime";
import { useStore, useT } from "@/lib/store";

const TICK = 5000;

/** Counts the time and speaks up. Sits in the frame of the app, once. */
export default function ScreenTimeWatch() {
  const { toast } = useStore();
  const t = useT();
  const [open, setOpen] = useState<"quarter" | "limit" | "timer" | "bye" | null>(null);
  const latest = useRef({ open, t, toast }); // for the clock below: it is set up once and must not start anew with every second it counts
  latest.current = { open, t, toast };

  useEffect(() => {
    let touched = Date.now(), last = Date.now();
    const touch = () => void (touched = Date.now());
    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchmove", "scroll"];
    events.forEach((e) => document.addEventListener(e, touch, { capture: true, passive: true }));
    const count = (leaving = false) => {
      const now = Date.now(), passed = Math.min(now - last, 2 * TICK); // a device that slept in between has not been used
      last = now;
      const { open, t, toast } = latest.current;
      const there = (leaving || document.visibilityState === "visible") && now - touched < IDLE_MS && open !== "bye";
      const s = changeTime((s) => (there ? { ...s, seconds: s.seconds + passed / 1000 } : s));
      if (open === "limit" && !isOver(s)) return setOpen(null); // a new day, or extended in another window
      // never over something that runs against the clock, and not over another sheet
      if (!there || leaving || open || isBusy() || document.querySelector("[role=dialog]")) return;
      const notice = noticeOf(s);
      if (notice?.kind === "soon") {
        changeTime((s) => ({ ...s, soon: true }));
        toast(t("Noch {n} Minuten bis zu deinem App-Timer", { n: minutesLeft(s) ?? 0 }));
      } else if (notice) {
        changeTime(told);
        setOpen(notice.kind);
      }
    };
    count(); // whoever has used up the time sees that at once
    const id = setInterval(() => count(), TICK);
    const shown = () => {
      if (document.visibilityState === "hidden") return count(true); // the rest up to this moment
      touched = last = Date.now();
      if (latest.current.open === "bye") setOpen(null); // back again
    };
    document.addEventListener("visibilitychange", shown);
    return () => {
      clearInterval(id);
      events.forEach((e) => document.removeEventListener(e, touch, { capture: true }));
      document.removeEventListener("visibilitychange", shown);
    };
  }, []);

  const close = () => setOpen(null);
  const bye = () => {
    setOpen("bye");
    leaveApp().catch(() => {});
  };
  const time = useScreenTime();
  const heading = open === "bye" ? t("Bis bald!") : t("Deine Zeit für heute ist um");
  return (
    <>
      <Sheet open={open === "quarter"} onClose={close} title={t("Schon {time} heute", { time: durationText(Math.floor(time.seconds / 60), t) })}>
        <div className="space-y-4 pb-2" data-testid="time-note">
          <Today />
          <p className="text-[15px] leading-relaxed text-muted">{t("Nur zur Info, alle 15 Minuten. Mach weiter, leg eine Pause ein oder setz dir eine Grenze für den Tag.")}</p>
          <Button onClick={close} className="w-full">{t("Weiter")}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setOpen("timer")} className="!px-3"><Timer size={17} /> {t("App-Timer")}</Button>
            <Button variant="secondary" onClick={bye} className="!px-3">{t("Schluss für heute")}</Button>
          </div>
        </div>
      </Sheet>
      <TimerSheet open={open === "timer"} onClose={close} />
      {(open === "limit" || open === "bye") && (
        <div className="fade fixed inset-0 z-[70] overflow-y-auto bg-bg" role="dialog" aria-modal aria-label={heading} data-testid={open === "bye" ? "time-bye" : "time-over"}>
          <div className="mx-auto flex min-h-full max-w-md flex-col items-center justify-center px-8 py-10 text-center">
            <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-raised">{open === "bye" ? <MoonStar size={28} /> : <Hourglass size={28} />}</span>
            <h2 className="font-display text-3xl font-semibold">{heading}</h2>
            {open === "limit" && <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-muted">{t("{time} am Tag hattest du dir vorgenommen.", { time: durationText(time.limit, t) })}</p>}
            <div className="mt-6 w-full max-w-xs"><Today /></div>
            <div className="mt-8 w-full max-w-xs space-y-2">
              {open === "bye" ? (
                <Button variant="ghost" onClick={close} className="w-full">{t("Doch noch weitermachen")}</Button>
              ) : (
                <>
                  <Button onClick={bye} className="w-full">{t("Schluss für heute")}</Button>
                  <div className="grid grid-cols-2 gap-2">
                    {[5, 15].map((n) => (
                      <Button key={n} variant="secondary" onClick={() => { changeTime((s) => extended(s, n)); close(); }} className="!px-3">{t("Noch {n} Minuten", { n })}</Button>
                    ))}
                  </div>
                  <Button variant="ghost" onClick={() => { changeTime((s) => ({ ...s, free: true })); close(); }} className="w-full">{t("Heute ohne Timer")}</Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** What the day has brought so far. */
function Today() {
  const { state } = useStore();
  const t = useT();
  const time = useScreenTime(), answers = state.daily.date === today() ? state.daily.count : 0;
  const cells: [number, string][] = [[Math.floor(time.seconds / 60), t("Minuten")], [answers, answers === 1 ? t("Antwort") : t("Antworten")], [liveStreak(state), t("Tage in Folge")]];
  return (
    <dl className="grid grid-cols-3 gap-2">
      {cells.map(([n, name]) => (
        <div key={name} className="flex flex-col-reverse justify-end rounded-2xl bg-raised px-2 py-3 text-center">
          <dt className="text-xs text-muted">{name}</dt>
          <dd className="tnum text-xl font-bold">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The limit per day and the last seven days. */
export function TimerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t("App-Timer")}>
      <TimerChoice onClose={onClose} />
    </Sheet>
  );
}
function TimerChoice({ onClose }: { onClose: () => void }) {
  const t = useT();
  const locale = formatLocale(useStore().state.settings.locale);
  const time = useScreenTime(), days = week(time), top = Math.max(15, ...days.map((d) => d.minutes)), left = minutesLeft(time);
  return (
    <div className="space-y-5 pb-2" data-testid="timer-sheet">
      <p className="text-[15px] leading-relaxed text-muted">{t("Wie lange möchtest du die App am Tag höchstens nutzen? Ist die Zeit um, sagt sie dir Bescheid. Es zählt nur die Zeit, in der du sie wirklich benutzt.")}</p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={t("Zeit am Tag")}>
        {LIMITS.map((n) => (
          <button key={n} onClick={() => changeTime((s) => withLimit(s, n))} aria-pressed={time.limit === n} className={`press h-12 rounded-2xl text-[15px] font-semibold ${time.limit === n ? "bg-ink text-bg" : "bg-raised"} ${n === 0 ? "col-span-2" : ""}`}>
            {n === 0 ? t("Kein Timer") : t("{n} min", { n })}
          </button>
        ))}
      </div>
      {left !== null && <p className="text-sm font-semibold" role="status" data-testid="timer-left">{left === 0 ? t("Für heute ist die Zeit um.") : t("Heute noch {time}", { time: durationText(left, t) })}</p>}
      <div>
        <p className="mb-2 text-sm font-semibold">{t("Die letzten sieben Tage")}</p>
        <ul className="grid grid-cols-7 gap-1.5">
          {days.map((d) => (
            <li key={d.date} className="text-center">
              <span className="tnum block h-4 text-[11px] text-muted">{d.minutes || ""}</span>
              <span className="flex h-16 items-end">
                <span className="w-full rounded-t-md" style={{ height: Math.max(3, (d.minutes / top) * 64), background: d.date === time.date ? "var(--accent)" : "var(--line)" }} />
              </span>
              <span className={`mt-1 block text-[11px] ${d.date === time.date ? "font-bold" : "text-muted"}`}>{new Date(`${d.date}T12:00:00`).toLocaleDateString(locale, { weekday: "short" }).replace(".", "")}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">{t("Minuten am Tag. Diese Zahlen bleiben auf deinem Gerät.")}</p>
      </div>
      <Button onClick={onClose} className="w-full">{t("Fertig")}</Button>
    </div>
  );
}

/** In the header while a timer is set: the minutes left today. */
export function TimerChip({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  const left = minutesLeft(useScreenTime());
  if (left === null) return null;
  return (
    <button onClick={onOpen} aria-label={t("App-Timer: heute noch {time}", { time: durationText(left, t) })} data-testid="timer-chip" className={`press tnum flex h-8 items-center gap-1 rounded-full bg-surface px-2.5 shadow-sm ${left <= 5 ? "text-accent" : ""}`}>
      <Hourglass size={14} /> {left} min
    </button>
  );
}

/** The row in the settings. */
export function TimerSetting({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  const { limit } = useScreenTime();
  return (
    <div className="flex items-center gap-4">
      <div className="flex-1">
        <p className="text-sm font-semibold">{t("App-Timer")}</p>
        <p className="text-sm text-muted">{limit ? t("{time} am Tag, danach sagt dir die App Bescheid.", { time: durationText(limit, t) }) : t("Setz dir eine Grenze für die Zeit am Tag.")}</p>
      </div>
      <Button variant="secondary" onClick={onOpen} className="!h-10 !px-4 text-sm" data-testid="timer-setting">{limit ? t("Ändern") : t("Einstellen")}</Button>
    </div>
  );
}
