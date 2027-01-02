// The learner's state: what a new one looks like, and how the server's version and the one on this device become one.
// The app shows the device's copy at once and asks the server in the background; whatever the learner does in the
// meantime must survive the answer, which may be older.
import { weekKey } from "./gamification";
import type { ServerState, ServerStats } from "./supabase";
import type { AnswerRecord, UserState } from "./types";

export const blank = (): UserState => ({
  onboarded: false,
  username: "",
  interests: [],
  goalMinutes: 5,
  motivation: "discover",
  ageBand: null,
  xp: 0,
  week: { key: weekKey(), xp: 0 },
  answers: {},
  clipStats: {},
  comments: {},
  books: { read: [], saved: [] },
  likes: [],
  saves: [],
  hidden: [],
  reported: [],
  blocked: [],
  following: [],
  daily: { date: "", count: 0 },
  streak: { current: 0, best: 0, lastDate: null },
  dailyChallenge: { date: "", score: null },
  challenges: [],
  achievements: [],
  log: [],
  settings: { theme: "system", privateProfile: false, muted: true, captions: true, locale: "de" },
});
/** A stored copy, completed with whatever came into the app after it was written. */
export const restored = (state: UserState): UserState => ({ ...blank(), ...state, settings: { ...blank().settings, ...state.settings } });

/** When the learner last did something the server also keeps (device clock). `stats`: anything that moves XP, streak or daily goal. */
export interface Changes { answers: Map<string, number>; marks: Map<string, number>; profile: number; stats: number }
export const noChanges = (): Changes => ({ answers: new Map(), marks: new Map(), profile: 0, stats: 0 });

/** Server stats → the matching fields of the local state. */
export const fromStats = (st: ServerStats): Partial<UserState> => ({
  xp: st.xp,
  week: { key: st.week_start, xp: st.week_xp },
  streak: { current: st.streak_current, best: st.streak_best, lastDate: st.streak_last_date },
  daily: { date: st.today, count: st.today_answered },
  dailyChallenge: { date: st.challenge_date ?? "", score: st.challenge_score },
});

/**
 * The state from the server over the local one. Preferences that only this device knows (theme, sound, feed signals …)
 * stay. `asked`: when the server was asked – what the learner has done since then is newer than its answer and stays too.
 */
export function fromServer(local: UserState, s: ServerState, asked = Infinity, mine: Changes = noChanges()): UserState {
  const answers: Record<string, AnswerRecord> = {};
  for (const p of s.progress)
    answers[p.question_id] = { correct: p.last_correct, at: p.updated_at, categoryId: p.category_id, difficulty: p.difficulty, box: p.review_box, due: p.review_due, reviews: p.successful_reviews, correctIndex: p.correct_index, explanation: p.explanation };
  for (const [id, at] of mine.answers) if (at >= asked && local.answers[id]) answers[id] = local.answers[id];

  const all = [...s.question_reactions.map((r) => ({ id: r.question_id, ...r })), ...s.video_progress.map((v) => ({ id: v.video_id, ...v }))];
  const touched = (id: string) => (mine.marks.get(id) ?? 0) >= asked;
  const ids = (flag: "liked" | "saved" | "hidden" | "reported", here: string[]) => [...all.filter((r) => r[flag] && !touched(r.id)).map((r) => r.id), ...here.filter(touched)];
  const clipStats = Object.fromEntries(s.video_progress.map((v) => [v.video_id, { plays: v.plays, completed: v.completions }]));
  for (const id of mine.marks.keys()) if (touched(id) && local.clipStats[id]) clipStats[id] = local.clipStats[id];

  return {
    ...local,
    ...(mine.stats >= asked ? {} : fromStats(s.stats)),
    ...(mine.profile >= asked
      ? {}
      : {
          onboarded: s.profile.onboarded,
          username: s.profile.display_name,
          interests: s.profile.interests,
          goalMinutes: s.profile.goal_minutes,
          motivation: (s.profile.motivation as UserState["motivation"]) ?? "discover",
          ageBand: s.profile.age_band,
          // a brand-new guest keeps the language detected on the device until onboarding saves it
          settings: { ...local.settings, privateProfile: s.profile.is_private, locale: s.profile.onboarded ? s.profile.locale : local.settings.locale },
        }),
    answers,
    likes: ids("liked", local.likes),
    saves: ids("saved", local.saves),
    hidden: ids("hidden", local.hidden),
    reported: ids("reported", local.reported),
    clipStats,
  };
}
