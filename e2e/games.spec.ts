import { expect, test, type Page } from "@playwright/test";
import { gameOfDay } from "../lib/games";

// Minispiele: the overview (/games/), each game played to its result on the device, and a game played in its card in
// the feed. The clock is faked so the waits and the 30 seconds of the timed games pass at once.
const seed = { onboarded: true, username: "Test", interests: ["science", "history"], ageBand: "16+", settings: { theme: "system", privateProfile: false, muted: true, captions: true, locale: "de", dailyPuzzles: false } };
const signIn = (page: Page, more: object = {}) =>
  page.addInitScript((s) => {
    if (!localStorage.getItem("wunder.demo.state.v3")) localStorage.setItem("wunder.demo.state.v3", JSON.stringify(s));
  }, { state: { ...seed, ...more } });

async function openGame(page: Page, id: string) {
  await page.clock.install();
  await signIn(page);
  await page.goto(`/games/?g=${id}`);
  await expect(page.getByTestId("game")).toHaveAttribute("data-game", id);
  await page.getByTestId("game-start").click();
  await expect(page.getByTestId("game-countdown")).toBeVisible();
  await expect(page.getByTestId("game-countdown")).toBeHidden(); // 3 – 2 – 1
}
const result = (page: Page) => page.getByTestId("game-result");

test("Explore leads to the minigames: the game of the day on top, all six below", async ({ page }) => {
  await signIn(page);
  await page.goto("/explore/");
  await page.getByRole("link", { name: /Minispiele/ }).click();
  await expect(page.getByRole("heading", { name: "Minispiele", exact: true })).toBeVisible();
  await expect(page.getByTestId("game-row")).toHaveCount(6);
  await expect(page.getByTestId("game-row").first()).toContainText("Noch nicht gespielt");
  await page.getByTestId("game-of-the-day").click();
  await expect(page.getByTestId("game")).toBeVisible();
  await expect(page.getByTestId("game")).toContainText("Spiel des Tages");
  await page.getByRole("button", { name: "Alle Minispiele" }).click();
  await expect(page.getByTestId("game-row")).toHaveCount(6);
});

test("Zahlenjagd: 1 to 25 in order, a wrong tap costs a second, the result becomes the best", async ({ page }) => {
  await openGame(page, "zahlenjagd");
  const game = page.getByTestId("game");
  const number = (k: number) => game.getByRole("button", { name: String(k), exact: true });
  await number(7).click(); // wrong: 1 comes first
  await expect(game).toContainText("(+1 s)");
  for (let k = 1; k <= 25; k++) {
    await expect(page.getByTestId("hunt-next")).toHaveText(String(k));
    await number(k).click();
  }
  await expect(result(page)).toBeVisible();
  await expect(page.getByTestId("game-score")).toHaveText(/^\d+,\d s$/);
  await expect(result(page)).toContainText("1 falscher Tipp (+1 s)");
  await expect(page.getByTestId("game-best")).toHaveText("Dein erster Bestwert");
  await page.getByRole("button", { name: "Anderes Spiel" }).click();
  await expect(page.getByTestId("game-row").filter({ hasText: "Zahlenjagd" })).toContainText(/Bestwert \d+,\d s/);
});

test("Blitzstart: a tap before “Jetzt!” is too early, then five reactions give the average", async ({ page }) => {
  await openGame(page, "blitzstart");
  const pad = page.getByTestId("reaction-pad");
  await expect(pad).toHaveAttribute("data-step", "wait");
  await pad.click();
  await expect(pad).toHaveAttribute("data-step", "early");
  await expect(pad).toContainText("Zu früh!");
  for (let i = 0; i < 5; i++) {
    await pad.click(); // on to the next wait (after "Zu früh!" or a time)
    await expect(pad).toHaveAttribute("data-step", "wait");
    await page.clock.fastForward(3600); // the longest possible wait
    await expect(pad).toHaveAttribute("data-step", "go");
    await expect(pad).toContainText("Jetzt!");
    await page.clock.fastForward(250);
    await pad.click();
    if (i < 4) await expect(pad).toHaveAttribute("data-step", "shown");
  }
  await expect(result(page)).toBeVisible();
  await expect(page.getByTestId("game-score")).toHaveText(/^\d{3,} ms$/);
  await expect(page.getByTestId("game-best")).toHaveText("Dein erster Bestwert");
  await expect(page.getByTestId("game-again")).toBeEnabled();
  await page.getByTestId("game-again").click();
  await expect(page.getByTestId("game-countdown")).toBeVisible();
});

test("Sortierblitz: right answers to the rule count, and after 30 seconds the points are in", async ({ page }) => {
  await openGame(page, "sortierblitz");
  const isPrime = (n: number) => n > 1 && Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).every((d) => n % d !== 0);
  const rules: Record<string, (n: number) => boolean> = {
    "Ist die Zahl eine Primzahl?": isPrime,
    "Ist die Zahl eine Quadratzahl?": (n) => Number.isInteger(Math.sqrt(n)),
    "Ist die Zahl durch 3 teilbar?": (n) => n % 3 === 0,
    "Ist die Zahl durch 9 teilbar?": (n) => n % 9 === 0,
  };
  const fits = rules[(await page.getByTestId("sort-rule").textContent())!.trim()];
  expect(fits).toBeTruthy();
  for (let i = 0; i < 5; i++) {
    const n = Number(await page.getByTestId("sort-number").textContent());
    await page.getByTestId(fits(n) ? "sort-yes" : "sort-no").click();
    await expect(page.getByTestId("game")).toContainText(`${i + 1} richtig · 0 falsch`);
  }
  await page.clock.fastForward(31_000);
  await expect(result(page)).toBeVisible();
  await expect(page.getByTestId("game-score")).toHaveText("5 Punkte");
  await expect(result(page)).toContainText("5 richtig · 0 falsch");
});

test("Farbfalle: the colour of the writing counts, not the word", async ({ page }) => {
  await openGame(page, "farbfalle");
  const word = page.getByTestId("color-word");
  for (let i = 0; i < 3; i++) {
    const ink = await word.getAttribute("data-ink");
    await page.getByTestId(`color-${ink}`).click();
    await expect(page.getByTestId("game")).toContainText(`${i + 1} richtig · 0 falsch`);
  }
  await page.clock.fastForward(31_000);
  await expect(page.getByTestId("game-score")).toHaveText("3 Punkte");
});

test("Glühwürmchen: a caught firefly counts", async ({ page }) => {
  await openGame(page, "gluehwuermchen");
  await page.clock.fastForward(500); // the first one lights up after 0.4 seconds
  await page.getByTestId("firefly").first().click();
  await expect(page.getByTestId("game")).toContainText("1 gefangen");
  await page.clock.fastForward(31_000);
  await expect(page.getByTestId("game-score")).toHaveText("1 gefangen");
});

test("Merkfeld: remember the squares, one more each round, three misses end the game", async ({ page }) => {
  await openGame(page, "merkfeld");
  const cells = page.getByTestId("memory-cell"), status = page.getByTestId("memory-status");
  const lit = () => cells.evaluateAll((els) => els.map((e, i) => (e.getAttribute("data-lit") ? i : -1)).filter((i) => i >= 0));
  await expect(cells).toHaveCount(16);
  await expect(status).toHaveAttribute("data-phase", "show");
  const first = await lit();
  expect(first).toHaveLength(3);
  await page.clock.fastForward(2000);
  await expect(status).toHaveAttribute("data-phase", "input");
  for (const i of first) await cells.nth(i).click();
  await expect(status).toHaveText("Richtig!");
  for (let miss = 0; miss < 3; miss++) {
    await page.clock.fastForward(1500);
    await expect(status).toHaveAttribute("data-phase", "show");
    const now = await lit();
    expect(now).toHaveLength(4); // one more than the round solved; a miss keeps the number
    await page.clock.fastForward(2500);
    await expect(status).toHaveAttribute("data-phase", "input");
    await cells.nth([...Array(16).keys()].find((i) => !now.includes(i))!).click();
    await expect(status).toHaveAttribute("data-phase", "miss");
  }
  await page.clock.fastForward(1500);
  await expect(result(page)).toBeVisible();
  await expect(page.getByTestId("game-score")).toHaveText("3 Felder");
});

test("Feed: a minigame is played in its card – the card stays where it is, and leaving it ends the run", async ({ page }) => {
  // a day on which Zahlenjagd is today's game: that one comes first. Someone who swipes everything but games away gets it early
  const days = Array.from({ length: 28 }, (_, i) => `2027-01-${String(i + 1).padStart(2, "0")}`);
  const day = days.find((d) => gameOfDay(d).id === "zahlenjagd")!;
  const others = ["item", "round", "fact", "clip", "animation", "insight", "visual", "study", "puzzle", "exercise", "day"];
  const kind = { game: { views: 6, dwell: 360, skips: 0 }, ...Object.fromEntries(others.map((k) => [k, { views: 6, dwell: 3, skips: 6 }])) };
  await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
  await signIn(page, { signals: { cat: {}, kind } });
  await page.goto("/");
  const feed = page.getByTestId("snap-feed"), entries = feed.locator("section[data-feed-entry]"), card = page.getByTestId("feed-game").first();
  await expect(entries.first()).toBeVisible();
  for (let i = 0; i < 40 && !(await card.count()); i++) {
    await feed.evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(50);
  }
  await expect(card).toHaveAttribute("data-game", "zahlenjagd");
  await card.evaluate((el) => el.closest("section")!.scrollIntoView({ block: "start" }));
  await expect(card).toContainText("Spiel des Tages");
  await expect(card).toContainText("Noch nicht gespielt");

  const shift = () => card.evaluate((el) => Math.abs(Math.round(el.closest("section")!.getBoundingClientRect().top - el.closest("[data-testid=snap-feed]")!.getBoundingClientRect().top)));
  const start = async () => {
    await card.getByTestId("game-start").click();
    await expect(card).toHaveAttribute("data-phase", "play");
  };
  await expect.poll(shift).toBe(0);
  await start();
  expect(await shift()).toBe(0); // the feed has not moved under the finger
  await expect(card.getByTestId("game-stage")).toHaveCSS("touch-action", "none"); // a tap that slips does not swipe on
  await card.getByRole("button", { name: "Abbrechen" }).click();
  await expect(card).toHaveAttribute("data-phase", "intro");

  await start();
  for (let k = 1; k <= 25; k++) {
    await expect(card.getByTestId("hunt-next")).toHaveText(String(k));
    await card.getByRole("button", { name: String(k), exact: true }).click();
  }
  await expect(card.getByTestId("game-best")).toHaveText("Dein erster Bestwert");
  await expect(card.getByRole("link", { name: "Alle Minispiele" })).toHaveAttribute("href", "/games/");
  expect(await shift()).toBe(0);

  // on to the next entries: the run is void, the best stays
  await expect(card.getByTestId("game-again")).toBeEnabled();
  await card.getByTestId("game-again").click();
  await expect(card).toHaveAttribute("data-phase", "play");
  await feed.evaluate((el) => el.scrollBy(0, el.clientHeight * 2));
  await expect(card).toHaveAttribute("data-phase", "intro");
  await expect(card).toContainText(/Dein Bestwert: \d+,\d s/);
});
