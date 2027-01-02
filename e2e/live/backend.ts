// A made-up backend for the live variant of the app (build with NEXT_PUBLIC_SUPABASE_URL=https://backend.test): it lives
// inside the test and answers what the app asks at its start. Nothing ever reaches the real one.
import { readFileSync } from "node:fs";
import type { BrowserContext, Route } from "@playwright/test";

type Row = Record<string, unknown> & { id: string; updated_at: string };
const read = (file: string) => (JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>[]).filter((r) => r.status === "published");
const today = () => new Date().toLocaleDateString("sv");
const part = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");

export class Backend {
  questions: Row[];
  videos: Row[];
  /** What the server knows about the learner; the same for every account. */
  profile = { display_name: "Test", interests: ["science", "animals"], onboarded: true, goal_minutes: 5, motivation: "discover", is_private: false, locale: "de", age_band: "16+" };
  xp = 40;
  reactions: { question_id: string; liked: boolean; saved: boolean; hidden: boolean; reported: boolean }[] = [];
  progress: object[] = [];
  accounts = 0;
  offline = false;
  /** Every request, e.g. "GET questions", "GET questions changed", "POST rpc/get_my_state". */
  log: string[] = [];
  private gates: Record<"content" | "state", { wait: Promise<void>; open: () => void } | null> = { content: null, state: null };

  /** `every`: only every so-and-so-many question – enough for several pages, and quicker than all of them. */
  constructor(every = 4) {
    const answers = new Map<string, { index: number; text: string }>();
    this.questions = read("content/questions.json").filter((_, i) => i % every === 0).map(({ correct_index, explanation, tags: _t, demo_popularity: _d, status: _s, ...q }) => {
      answers.set(q.id as string, { index: correct_index as number, text: explanation as string });
      return { ...q, like_count: 0, updated_at: q.created_at } as unknown as Row;
    });
    this.videos = read("content/videos.json").map(({ demo_popularity: _d, demo_comments: _c, status: _s, ...v }) => ({ ...v, like_count: 0, updated_at: v.published_at }) as unknown as Row);
    this.answers = answers;
  }
  answers: Map<string, { index: number; text: string }>;

  /** Requests of this kind get no answer until `release`. */
  hold(kind: "content" | "state") {
    let open = () => {};
    const wait = new Promise<void>((resolve) => (open = resolve));
    this.gates[kind] = { wait, open };
  }
  release(kind: "content" | "state") {
    this.gates[kind]?.open();
    this.gates[kind] = null;
  }
  asked = (what: string) => this.log.filter((l) => l.startsWith(what)).length;

  async serve(context: BrowserContext) {
    await context.route("https://backend.test/**", (route) => this.answer(route).catch(() => {})); // a page that has gone away takes no answer
  }

  private stats = () => ({ xp: this.xp, week_xp: this.xp, week_start: today(), streak_current: 2, streak_best: 2, streak_last_date: today(), today: today(), today_answered: 1, challenge_date: null, challenge_score: null });
  private async answer(route: Route) {
    const req = route.request(), url = new URL(req.url()), path = url.pathname.replace(/^\/(rest|auth)\/v1\//, ""), q = url.searchParams;
    const changed = q.has("updated_at") ? " changed" : q.get("select") === "id" ? (req.method() === "HEAD" ? " count" : " ids") : "";
    this.log.push(`${req.method()} ${path}${changed}`);
    if (this.offline) return route.abort("internetdisconnected");
    const content = path === "questions" || path === "videos";
    await this.gates[content ? "content" : "state"]?.wait;
    const send = (body: unknown, more: Record<string, string> = {}) =>
      route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", ...more }, body: body === undefined ? "" : JSON.stringify(body) });

    if (content) {
      let rows = this[path as "questions" | "videos"];
      const since = q.get("updated_at")?.replace(/^gt\./, "");
      if (since) rows = rows.filter((r) => Date.parse(r.updated_at) > Date.parse(since));
      if (req.method() === "HEAD") return send(undefined, { "content-range": `*/${rows.length}` });
      const when = path === "questions" ? "created_at" : "published_at", order = q.get("order") ?? "";
      if (order.startsWith(when)) rows = [...rows].sort((a, b) => (a[when] === b[when] ? (a.id < b.id ? -1 : 1) : (a[when] as string) < (b[when] as string) ? 1 : -1));
      const from = Number(q.get("offset") ?? 0);
      rows = rows.slice(from, from + Number(q.get("limit") ?? 1000));
      return send(q.get("select") === "id" ? rows.map((r) => ({ id: r.id })) : rows);
    }
    if (path === "signup") {
      const id = `00000000-0000-4000-8000-00000000000${++this.accounts}`, exp = Math.floor(Date.now() / 1000) + 3600;
      const user = { id, aud: "authenticated", role: "authenticated", email: "", phone: "", is_anonymous: true, app_metadata: {}, user_metadata: {}, identities: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      return send({ access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: id, exp, role: "authenticated", is_anonymous: true })}.${part({ made: "up" })}`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "made-up", user });
    }
    if (path === "rpc/get_my_state") return send({ profile: this.profile, stats: this.stats(), progress: this.progress, question_reactions: this.reactions, video_progress: [] });
    if (path === "rpc/submit_answer") {
      const { p_question_id: id, p_selected: selected } = req.postDataJSON() as { p_question_id: string; p_selected: number };
      const a = this.answers.get(id)!, correct = a.index === selected;
      this.xp += 10;
      return send({ correct, correct_index: a.index, explanation: a.text, xp_earned: 10, attempt_type: "first", last_correct: correct, review_box: correct ? null : 0, review_due: null, successful_reviews: 0, stats: this.stats() });
    }
    if (path === "profiles" && req.method() === "PATCH") {
      Object.assign(this.profile, req.postDataJSON());
      return send(undefined);
    }
    if (path === "book_states" || path === "language_states") return send(req.headers().accept?.includes("vnd.pgrst.object") ? null : []);
    return send([]); // content_reviews, sample_generated, usage …
  }
}
