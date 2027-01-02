import { expect, test, type Page } from "@playwright/test";
import { Backend } from "./backend";

// The start of the live app against a made-up backend: what the device already has is on screen at once, the news follow.
const feed = (page: Page) => page.getByTestId("snap-feed").locator("[data-feed-entry]").first();
/** The daily puzzles come first once a day; these tests are about the feed behind them. */
const quiet = (page: Page) =>
  page.addInitScript(() => {
    const key = "wunder.live.state.v3", raw = localStorage.getItem(key);
    if (!raw) return;
    const s = JSON.parse(raw);
    s.state.settings.dailyPuzzles = false;
    localStorage.setItem(key, JSON.stringify(s));
  });
/** The copy of the content on the device. */
const copy = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ questions: { id: string; question: string }[] } | null>((resolve) => {
        const open = indexedDB.open("wunder", 1);
        open.onerror = () => resolve(null);
        open.onsuccess = () => {
          const db = open.result, get = db.objectStoreNames.contains("content") ? db.transaction("content").objectStore("content").get("live.content") : null;
          if (!get) return db.close(), resolve(null);
          get.onsuccess = () => { db.close(); resolve(get.result ? JSON.parse(get.result) : null); };
        };
      }),
  );
const copied = (page: Page, n: number) => expect.poll(async () => (await copy(page))?.questions.length, { timeout: 20_000 }).toBe(n);

/** The first visit, up to the moment the copy lies on the device. */
async function firstVisit(page: Page, backend: Backend) {
  await backend.serve(page.context());
  await quiet(page);
  await page.goto("/explore/");
  await expect(page.getByRole("heading", { name: "Entdecken" })).toBeVisible();
  await expect(page.getByTestId("stage")).toBeVisible(); // not the live database: marked as a test
  await copied(page, backend.questions.length);
}

test("first visit: the welcome does not wait for the questions", async ({ page }) => {
  const backend = new Backend();
  backend.profile.onboarded = false;
  backend.hold("content");
  await backend.serve(page.context());
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Los geht's" })).toBeVisible();
  await expect(page.getByText("Stimmt das?")).toHaveCount(0); // the sample card needs them
  backend.release("content");
  await expect(page.getByText("Stimmt das?")).toBeVisible();
  expect(backend.accounts).toBe(1);
});

test("next visit: the feed is there before the server has said anything, and only news are loaded", async ({ page }) => {
  const backend = new Backend();
  await firstVisit(page, backend);
  const all = backend.asked("GET questions");
  expect(all).toBe(Math.ceil(backend.questions.length / 500));

  backend.hold("content");
  backend.hold("state");
  await page.goto("/");
  await expect(feed(page)).toBeVisible();
  await expect(page.getByText("40 XP")).toBeVisible();
  const before = await feed(page).innerText();
  backend.xp = 75; // earned on another device
  backend.release("content");
  backend.release("state");
  await expect(page.getByText("75 XP")).toBeVisible();
  expect(await feed(page).innerText()).toBe(before); // nothing jumps
  expect(backend.asked("GET questions")).toBe(all + 1);
  expect(backend.asked("GET questions changed")).toBe(1);
  expect(backend.asked("GET questions ids")).toBe(0);
  expect(backend.accounts).toBe(1);
});

test("new, rewritten and withdrawn cards arrive in the background", async ({ page }) => {
  const backend = new Backend();
  await firstVisit(page, backend);
  const now = new Date().toISOString(), [old, gone] = backend.questions.slice(0, 2);
  backend.questions = [{ ...old, question: "Diese Frage wurde eben umgeschrieben?", updated_at: now }, ...backend.questions.slice(2), { ...gone, id: "frisch", question: "Diese Frage ist ganz neu?", created_at: now, updated_at: now }];
  await page.goto("/explore/");
  await expect.poll(async () => (await copy(page))?.questions[0].id, { timeout: 20_000 }).toBe("frisch");
  const kept = (await copy(page))!.questions;
  expect(kept.length).toBe(backend.questions.length);
  expect(kept.find((q) => q.id === old.id)?.question).toBe("Diese Frage wurde eben umgeschrieben?");
  expect(kept.some((q) => q.id === gone.id)).toBe(false);
  await page.getByRole("searchbox").fill("ganz neu");
  await expect(page.getByText("Diese Frage ist ganz neu?")).toBeVisible();
});

test("no connection: the feed from the device, clearly marked, and news as soon as the server answers again", async ({ page }) => {
  const backend = new Backend();
  await firstVisit(page, backend);
  backend.offline = true;
  await page.goto("/");
  await expect(feed(page)).toBeVisible();
  await expect(page.getByText(/^Offline/)).toBeVisible();
  backend.offline = false;
  backend.xp = 90;
  await page.getByRole("button", { name: "Neu laden" }).click();
  await expect(page.getByText("90 XP")).toBeVisible();
  await expect(page.getByText(/^Offline/)).toHaveCount(0);
});

test("a like given while the server is still being asked is not taken back by its answer", async ({ page }) => {
  const backend = new Backend();
  await firstVisit(page, backend);
  backend.hold("state");
  await page.goto("/");
  const like = page.getByTestId("snap-feed").getByRole("button", { name: "Gefällt mir" }).first();
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  backend.xp = 55;
  backend.release("state"); // the state it sends knows nothing of the like
  await expect(page.getByText("55 XP")).toBeVisible();
  await expect(like).toHaveAttribute("aria-pressed", "true");
});

test("the copy of someone else is never shown", async ({ page }) => {
  const backend = new Backend();
  await firstVisit(page, backend);
  await page.evaluate(() => {
    const key = "wunder.live.state.v3", s = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...s, userId: "someone-else", state: { ...s.state, xp: 9999 } }));
  });
  backend.hold("state");
  await page.goto("/");
  await expect(page.getByLabel("Lädt")).toBeVisible();
  await expect(page.getByText("9999 XP")).toHaveCount(0);
  backend.release("state");
  await expect(page.getByText("40 XP")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rätsel des Tages" })).toBeVisible(); // a new learner here: the day starts with the puzzles
});
