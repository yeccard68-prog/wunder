import { expect, test, type Page } from "@playwright/test";

// The time in front of the app: the note every 15 minutes and the App-Timer (lib/screentime.ts). The clock is faked; the day
// starts with the seconds already used, so nobody has to wait a quarter of an hour.
const seed = { state: { onboarded: true, username: "Test", interests: ["science", "history"], ageBand: "16+", settings: { theme: "system", privateProfile: false, muted: true, captions: true, locale: "de", dailyPuzzles: false } } };

async function open(page: Page, path: string, used: number, limit = 0) {
  await page.clock.install();
  await page.addInitScript(({ seed, used, limit }) => {
    if (localStorage.getItem("wunder.demo.state.v3")) return;
    localStorage.setItem("wunder.demo.state.v3", JSON.stringify(seed));
    localStorage.setItem("wunder.screentime.v1", JSON.stringify({ date: new Date().toLocaleDateString("sv"), limit, seconds: used, told: Math.floor(used / 900), soon: false, until: 0, free: false, days: {} }));
  }, { seed, used, limit });
  await page.goto(path);
  await expect(page.getByRole("heading", { name: path === "/profile/" ? "Test" : "Entdecken" }).first()).toBeVisible();
}

test("after 15 minutes the app says so, once, and then leaves the learner alone", async ({ page }) => {
  await open(page, "/explore/", 870);
  await expect(page.getByTestId("time-note")).toHaveCount(0);
  await page.clock.runFor(40_000);
  const note = page.getByRole("dialog", { name: "Schon 15 Minuten heute" });
  await expect(note).toBeVisible();
  await note.getByRole("button", { name: "Weiter", exact: true }).click();
  await expect(note).toBeHidden();
  await page.clock.runFor(60_000);
  await expect(page.getByTestId("time-note")).toHaveCount(0);
});

test("the App-Timer is set in the profile and shows the time left in the header", async ({ page }) => {
  await open(page, "/profile/", 120);
  await expect(page.getByTestId("timer-chip")).toHaveCount(0);
  await page.getByRole("button", { name: "Einstellungen" }).click();
  await page.getByTestId("timer-setting").click();
  const sheet = page.getByTestId("timer-sheet");
  await sheet.getByRole("button", { name: "30 min" }).click();
  await expect(sheet.getByTestId("timer-left")).toHaveText("Heute noch 28 Minuten");
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(page.getByTestId("timer-chip")).toHaveText("28 min");
  await page.reload();
  await expect(page.getByTestId("timer-chip")).toHaveText(/2[78] min/);
});

test("when the time is up: a few more minutes, today without a timer, or stop", async ({ page }) => {
  await open(page, "/explore/", 885, 15);
  await page.clock.runFor(30_000);
  const over = page.getByTestId("time-over");
  await expect(over).toContainText("15 Minuten am Tag hattest du dir vorgenommen.");
  await over.getByRole("button", { name: "Noch 5 Minuten" }).click();
  await expect(over).toBeHidden();
  await expect(page.getByTestId("timer-chip")).toHaveText("5 min");
  await page.clock.runFor(150_000);
  await page.mouse.move(40, 300); // still there
  await page.clock.runFor(160_000);
  await expect(over).toBeVisible();
  await over.getByRole("button", { name: "Schluss für heute" }).click();
  await expect(page.getByTestId("time-bye")).toContainText("Bis bald!");
  await page.getByRole("button", { name: "Doch noch weitermachen" }).click();
  await page.clock.runFor(6_000);
  await over.getByRole("button", { name: "Heute ohne Timer" }).click();
  await page.clock.runFor(60_000);
  await expect(over).toBeHidden();
  await expect(page.getByTestId("timer-chip")).toHaveCount(0);
});

test("time without anybody in front of the app does not count", async ({ page }) => {
  await open(page, "/explore/", 600);
  await page.clock.runFor(1_200_000);
  const seconds = await page.evaluate(() => JSON.parse(localStorage.getItem("wunder.screentime.v1")!).seconds as number);
  expect(seconds).toBeLessThan(800);
  await expect(page.getByTestId("time-note")).toHaveCount(0);
});

test("a running game is not interrupted; the note comes afterwards", async ({ page }) => {
  await open(page, "/explore/", 870);
  await page.goto("/games/?g=zahlenjagd");
  const game = page.getByTestId("game");
  await expect(game).toBeVisible();
  await page.getByTestId("game-start").click();
  await expect(page.getByTestId("game-countdown")).toBeVisible();
  await page.clock.runFor(60_000);
  await expect(page.getByTestId("time-note")).toHaveCount(0);
  await page.goto("/explore/");
  await page.clock.runFor(6_000);
  await expect(page.getByTestId("time-note")).toBeVisible();
});
