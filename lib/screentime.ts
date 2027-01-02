// How long the app is used per day. Every 15 minutes it says so, and whoever wants to sets a limit for the day: the
// "App-Timer" (components/ScreenTime.tsx). All of this stays on the device. Only time in front of the app counts: the app
// is visible, and something was touched in the last minutes.
import { useSyncExternalStore } from "react";
import { today } from "./gamification";

export const QUARTER = 15 * 60;
/** Minutes per day to choose from; 0 = no timer. */
export const LIMITS = [0, 15, 30, 45, 60, 90, 120] as const;
/** So many seconds before the end a short note says so. */
export const SOON = 5 * 60;
/** Without a touch for this long nobody is there any more (a card takes a minute or two to read, a clip one to watch). */
export const IDLE_MS = 3 * 60_000;
const DAYS = 7;

export interface ScreenTime {
  date: string; // the day everything below `limit` belongs to
  limit: number; // minutes per day, 0 = off; stays from day to day
  seconds: number; // used on that day
  told: number; // quarters of an hour already announced
  soon: boolean; // the note before the end was shown
  until: number; // the timer was extended: seconds of use at which it rings again (0 = not extended)
  free: boolean; // "today without a timer"
  days: Record<string, number>; // minutes of the days before
}
export type Notice = { kind: "quarter" } | { kind: "soon" } | { kind: "limit" };

export const freshTime = (date = today()): ScreenTime => ({ date, limit: 0, seconds: 0, told: 0, soon: false, until: 0, free: false, days: {} });

/** A new day starts from zero; the minutes of the last days are kept for the overview. */
export function onDay(s: ScreenTime, date: string): ScreenTime {
  if (s.date === date) return s;
  const days = Object.entries({ ...s.days, [s.date]: Math.round(s.seconds / 60) }).filter(([d]) => d < date).sort().slice(1 - DAYS);
  return { ...freshTime(date), limit: s.limit, days: Object.fromEntries(days) };
}
/** Seconds of use at which the timer rings today (Infinity: never). */
export const ringsAt = (s: ScreenTime) => (!s.limit || s.free ? Infinity : Math.max(s.limit * 60, s.until));
export const isOver = (s: ScreenTime) => s.seconds >= ringsAt(s);
/** Full minutes left today, rounded up; null without a timer. */
export const minutesLeft = (s: ScreenTime) => (ringsAt(s) === Infinity ? null : Math.max(0, Math.ceil((ringsAt(s) - s.seconds) / 60)));

/** What is to be said now, the most important first. */
export function noticeOf(s: ScreenTime): Notice | null {
  if (isOver(s)) return { kind: "limit" };
  if (Math.floor(s.seconds / QUARTER) > s.told) return { kind: "quarter" };
  if (!s.soon && !s.until && s.limit * 60 > SOON && ringsAt(s) - s.seconds <= SOON) return { kind: "soon" };
  return null;
}
/** The quarter of an hour that has just been announced; a limit that rings at the same moment says it as well. */
export const told = (s: ScreenTime): ScreenTime => ({ ...s, told: Math.floor(s.seconds / QUARTER) });
export const extended = (s: ScreenTime, minutes: number): ScreenTime => ({ ...told(s), until: s.seconds + minutes * 60 });
/** A new limit counts at once, whatever was extended before. */
export const withLimit = (s: ScreenTime, limit: number): ScreenTime => ({ ...s, limit, until: 0, free: false, soon: false });

/** The last seven days including today, oldest first. */
export function week(s: ScreenTime): { date: string; minutes: number }[] {
  const end = new Date(`${s.date}T12:00:00`);
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(end);
    d.setDate(d.getDate() - (DAYS - 1 - i));
    const date = d.toLocaleDateString("sv");
    return { date, minutes: date === s.date ? Math.floor(s.seconds / 60) : (s.days[date] ?? 0) };
  });
}

/** "45 Minuten", "1 Stunde", "2 Stunden 15 Minuten" */
export function durationText(minutes: number, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  const hours = h === 1 ? t("1 Stunde") : t("{n} Stunden", { n: h }), rest = m === 1 ? t("1 Minute") : t("{n} Minuten", { n: m });
  return !h ? rest : !m ? hours : `${hours} ${rest}`;
}

// ---------- kept on the device ----------
const KEY = "wunder.screentime.v1";
const isTime = (s: unknown): s is ScreenTime => !!s && typeof s === "object" && typeof (s as ScreenTime).date === "string" && Number.isFinite((s as ScreenTime).seconds);
function read(): ScreenTime {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    return onDay(isTime(s) ? { ...freshTime(s.date), ...s } : freshTime(), today());
  } catch {
    return now ?? freshTime(); // storage blocked: as long as the app is open
  }
}
let now: ScreenTime | null = null;
const listeners = new Set<() => void>();
/** Read, change, write: another tab may have counted in the meantime. */
export function changeTime(fn: (s: ScreenTime) => ScreenTime): ScreenTime {
  now = fn(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    /* storage blocked */
  }
  listeners.forEach((l) => l());
  return now;
}
export function forgetTime() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
  now = null;
  listeners.forEach((l) => l());
}
const onServer = freshTime("");
export const useScreenTime = (): ScreenTime =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (now ??= read()),
    () => onServer,
  );
