import { expect, test, type Locator, type Page } from "@playwright/test";

// A learner who has finished onboarding (demo mode keeps its state on the device).
const seed = { state: { onboarded: true, username: "Test", interests: ["science", "history"], ageBand: "16+", settings: { theme: "system", privateProfile: false, muted: true, captions: true, locale: "de", dailyPuzzles: false } } };

const signIn = (page: Page) =>
  page.addInitScript((s) => {
    if (!localStorage.getItem("wunder.demo.state.v3")) localStorage.setItem("wunder.demo.state.v3", JSON.stringify(s));
  }, seed);
async function openClips(page: Page) {
  await signIn(page);
  await page.goto("/clips/");
  await guessFirst(page.locator("section[data-clip-section]").first());
  return page.getByTestId("clip-player").first();
}
// a clip with a question asks it before it plays („erst raten, dann schauen“): tap the first answer
async function guessFirst(box: Locator) {
  const guess = box.getByTestId("clip-guess");
  if (await guess.waitFor({ timeout: 5_000 }).then(() => true, () => false)) await guess.getByRole("button", { name: /^A\s/ }).click();
}
const currentTime = (page: Page) => page.locator("video").first().evaluate((v: HTMLVideoElement) => v.currentTime);

test("a valid clip starts playing", async ({ page }) => {
  const player = await openClips(page);
  await expect(player).toHaveAttribute("data-status", "ready");
  await expect(player).toHaveAttribute("data-paused", "false");
  await expect.poll(() => currentTime(page)).toBeGreaterThan(0.3);
  expect(await page.locator("video").first().evaluate((v: HTMLVideoElement) => v.error)).toBeNull();
});

// The clips keep their content in the top 880 of 1280 pixels; the text laid over the picture starts below that (hint #25)
const clearOfText = async (box: Locator) => {
  const frame = (await box.getByTestId("clip-frame").boundingBox())!;
  const text = (await box.getByTestId("clip-text").boundingBox())!;
  const picture = Math.min(frame.height, (frame.width * 16) / 9); // the video inside the frame (contained, at the top or centred)
  const top = frame.y + (frame.height - picture) / 2;
  expect(top + picture * (880 / 1280)).toBeLessThanOrEqual(text.y + 1);
  const caption = box.getByTestId("clip-caption"); // captions may cover the lower part of the picture, not the upper
  if (await caption.count()) expect(top + picture * (880 / 1280)).toBeLessThanOrEqual((await caption.boundingBox())!.y + 1);
  const bar = box.getByTestId("clip-bar"); // a header over the picture covers at most its empty top margin, not the topic label
  if (await bar.count()) { const head = (await bar.boundingBox())!; expect(top + picture * (64 / 1280)).toBeGreaterThanOrEqual(head.y + head.height - 1); }
};

test("full-screen clips: the important part of the picture stays above the title and buttons", async ({ page }) => {
  test.setTimeout(150_000);
  await page.clock.setFixedTime(new Date(2026, 1, 10, 10)); // the feed's chance is drawn from the time – the same feed on every run
  await openClips(page);
  await clearOfText(page.locator("section[data-clip-section]").first());
  await page.goto("/");
  const clip = page.getByTestId("feed-clip").first();
  await expect(async () => {
    if (!(await clip.count())) await page.getByTestId("snap-feed").evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(300);
    expect(await clip.count()).toBeGreaterThan(0);
  }).toPass({ timeout: 60_000 });
  await clip.scrollIntoViewIfNeeded();
  await clearOfText(clip);
});

test("pause and resume work", async ({ page }) => {
  const player = await openClips(page);
  await expect(player).toHaveAttribute("data-paused", "false");
  await page.locator("video").first().click();
  await expect(player).toHaveAttribute("data-paused", "true");
  const at = await currentTime(page);
  await page.getByRole("button", { name: "Abspielen" }).click();
  await expect(player).toHaveAttribute("data-paused", "false");
  await expect.poll(() => currentTime(page)).not.toBe(at);
});

test("an unreachable clip shows an understandable message and can be retried", async ({ page }) => {
  await page.route("**/clips/*.mp4", (route) => route.abort());
  const player = await openClips(page);
  await expect(player).toHaveAttribute("data-status", "error");
  await expect(page.getByRole("alert").first()).toContainText("Dieser Clip lädt gerade nicht.");
  // the rest of the app keeps working
  await expect(page.getByRole("link", { name: "Entdecken" })).toBeVisible();

  await page.unroute("**/clips/*.mp4");
  await page.getByRole("button", { name: "Erneut versuchen" }).first().click();
  await expect(player).toHaveAttribute("data-status", "ready");
  await expect.poll(() => currentTime(page)).toBeGreaterThan(0.3);
});

test("a clip without an audio track plays and offers no sound button", async ({ page }) => {
  const player = await openClips(page);
  await expect(player).toHaveAttribute("data-status", "ready");
  const hasAudio = await page.locator("video").first().evaluate((v: HTMLVideoElement & { webkitAudioDecodedByteCount?: number }) => (v.webkitAudioDecodedByteCount ?? 0) > 0);
  expect(hasAudio).toBe(false);
  await expect(page.getByRole("button", { name: /Ton (ein|aus)schalten/ })).toHaveCount(0);
});

test("the clip fills the screen without horizontal scrolling", async ({ page }) => {
  const player = await openClips(page);
  await expect(player).toHaveAttribute("data-status", "ready");
  const view = page.viewportSize()!;
  const box = (await page.locator("video").first().boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width + 1);
  expect(box.height).toBeGreaterThan(view.height * 0.6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the built app opens its main pages without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openClips(page);
  for (const path of ["/", "/explore/", "/library/", "/quiz/", "/profile/"]) {
    await page.goto(path);
    await expect(page.locator("nav")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("an explainer animation plays, can be stepped through and ends with its question", async ({ page }) => {
  await signIn(page);
  await page.goto("/explain/");
  await page.getByRole("button", { name: /Wie das Herz Blut pumpt/ }).click();
  const player = page.getByTestId("animation-player");
  await expect(player).toHaveAttribute("data-playing", "true");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(player).toHaveAttribute("data-playing", "false");
  await page.getByRole("button", { name: "Schritt 4", exact: true }).click();
  await expect(player).toHaveAttribute("data-step", "3");
  await expect(page.getByText("4/4")).toBeVisible();
  await page.getByRole("button", { name: "Abspielen" }).click();
  await expect(page.getByText("Verstanden?")).toBeVisible({ timeout: 45_000 }); // software rendering in CI is slow
  // while the question is open, the animation (whose captions show the answer) steps aside – and comes back after answering
  await expect(page.getByTestId("animation-aside")).toBeVisible();
  await expect(player).toHaveCount(0);
  await page.getByRole("button", { name: /^A\s/ }).first().click();
  await expect(page.getByTestId("animation-aside")).toHaveCount(0);
  await expect(player).toBeVisible();
  const box = (await player.locator("> div").first().boundingBox())!; // the heart is 3D since 18.10.2026
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
});

/** Distance of the nearest entry with this test id from the top of the feed area (0 = settled exactly there). */
const feedTop = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluateAll((els) => els.map((el) => Math.round(el.closest("section")!.getBoundingClientRect().top - el.closest("[data-testid=snap-feed]")!.getBoundingClientRect().top)).sort((a, b) => Math.abs(a) - Math.abs(b))[0] ?? 9999);
/** One swipe or wheel turn further in the snapping feed. */
async function next(page: Page) {
  const box = (await page.getByTestId("snap-feed").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, box.height * 0.6);
  await page.waitForTimeout(700);
}

test("the feed snaps: one entry per screen, clips and animations in between, only the current one plays", async ({ page }) => {
  test.setTimeout(150_000);
  await page.clock.setFixedTime(new Date(2026, 1, 10, 10)); // a fixed time: the feed's chance is drawn from it, so the run is repeatable
  await signIn(page);
  await page.goto("/");
  const feed = page.getByTestId("snap-feed");
  // the app opens straight into the feed: the first entry is a card, no greeting screen before it
  await expect(feed.locator("section[data-feed-entry]").first()).toBeVisible();
  await expect(feed.getByRole("heading", { name: /Hallo/ })).toHaveCount(0);
  // the page itself does not scroll – only the feed does
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1)).toBe(true);

  const clip = page.getByTestId("feed-clip").first();
  await expect(async () => {
    await next(page);
    expect(Math.abs(await feedTop(page, "feed-clip"))).toBeLessThanOrEqual(2); // settled exactly at the top of the feed area
  }).toPass({ timeout: 60_000 });
  // „erst raten, dann schauen“: the question comes first, over the paused clip, and the key message waits
  await expect(clip.getByTestId("clip-guess")).toBeVisible();
  await expect(clip.getByTestId("clip-player")).toHaveAttribute("data-paused", "true");
  await expect(clip.getByTestId("clip-takeaway")).toHaveCount(0);
  const box = (await clip.boundingBox())!;
  const area = (await feed.boundingBox())!;
  expect(box.height).toBeGreaterThan(area.height * 0.9); // the clip fills the feed screen
  await clip.getByTestId("clip-guess").getByRole("button", { name: /^A\s/ }).click();
  await expect(clip.getByTestId("clip-tip")).toBeVisible(); // the tip stays on the clip while it plays
  await expect(clip.getByTestId("clip-player")).toHaveAttribute("data-status", "ready");
  await expect(clip.getByTestId("clip-player")).toHaveAttribute("data-paused", "false");

  // formats come by chance – scroll on until an animation sits at the top (one may also have come before the clip)
  await expect(async () => {
    await next(page);
    expect(Math.abs(await feedTop(page, "feed-animation"))).toBeLessThanOrEqual(2);
  }).toPass({ timeout: 60_000 });
  await expect(page.locator('[data-testid="feed-animation"] [data-testid="animation-player"][data-playing="true"]')).toHaveCount(1);
  await expect(clip.getByTestId("clip-player")).toHaveAttribute("data-paused", "true"); // the clip stopped when it left the screen
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("explore finds content by search and topic; the library keeps saved clips", async ({ page }) => {
  test.setTimeout(120_000); // scrolling until a clip comes up takes a while now and then
  await signIn(page);
  await page.goto("/explore/");
  await page.getByRole("searchbox").fill("Herz");
  await expect(page.getByRole("status").filter({ hasText: /Treffer/ })).toBeVisible();
  await expect(page.getByTestId("feed-animation").first()).toContainText("Herz");
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: /Business/ }).click();
  await expect(page.locator("article").first()).toBeVisible();
  await page.getByTestId("topic-filter").click(); // the topic filter can be removed again
  await expect(page.getByTestId("explore-topics")).toBeVisible();

  await page.goto("/library/");
  await expect(page.getByText("Noch nichts gemerkt")).toBeVisible();
  await page.getByRole("link", { name: "Für dich" }).click();
  // clips come by chance: scroll until one is in the feed, then go straight to it (snapping and wheel turns are tested
  // above – on the emulated phone a wheel turn now and then gets stuck, so here the feed is scrolled directly)
  const clip = page.getByTestId("feed-clip").first();
  await expect(async () => {
    if (!(await clip.count())) await page.getByTestId("snap-feed").evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(300);
    expect(await clip.count()).toBeGreaterThan(0);
  }).toPass({ timeout: 60_000 });
  await clip.scrollIntoViewIfNeeded();
  await guessFirst(clip);
  await clip.getByRole("button", { name: "Merken" }).click();
  await page.getByRole("link", { name: "Bibliothek" }).click();
  await expect(page.getByTestId("feed-clip")).toHaveCount(1);
});

test("a 3D animation renders, can be stepped through and turned", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signIn(page);
  await page.goto("/explain/");
  await page.getByRole("button", { name: /Wie DNA aufgebaut ist/ }).click();
  const player = page.getByTestId("animation-player");
  await expect(player).toHaveAttribute("data-renderer", /three|text|still/); // "text" or "still" where the test machine has no WebGL
  if ((await player.getAttribute("data-renderer")) === "three") {
    const stage = page.getByTestId("stage-3d");
    await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
    // something was actually drawn: a picture of one flat colour compresses to almost nothing
    expect((await stage.locator("canvas").screenshot()).length).toBeGreaterThan(6000);
    const box = (await stage.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  }
  await page.getByRole("button", { name: "Schritt 3", exact: true }).click();
  await expect(player).toHaveAttribute("data-step", "2");
  await expect(page.getByText("Helikase")).toBeVisible();
  expect(errors).toEqual([]);
});

test("without WebGL a 3D animation falls back to the drawing or to still pictures, and still explains", async ({ page }) => {
  await signIn(page);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return /webgl/.test(type) ? null : (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto("/explain/");
  await page.getByRole("button", { name: /Wie ein Benzinmotor arbeitet/ }).click();
  await expect(page.getByTestId("animation-player")).toHaveAttribute("data-renderer", "svg");
  await expect(page.locator("svg[role=img]")).toBeVisible();
  await page.getByText("Alle Animationen").click();
  await page.getByRole("button", { name: /Wie DNA aufgebaut ist/ }).click();
  await expect(page.getByTestId("animation-player")).toHaveAttribute("data-renderer", "still");
  await expect(page.getByTestId("animation-still")).toHaveAttribute("src", "/anim-stills/a-dna-0.jpg");
  await expect(page.getByText(/verdrehte Strickleiter/)).toBeVisible();
  await page.getByRole("button", { name: "Schritt 2", exact: true }).click();
  await expect(page.getByTestId("animation-still")).toHaveAttribute("src", "/anim-stills/a-dna-1.jpg");
});

test("books: shelf, search, a book with an interactive idea, progress, and ideas in the feed", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signIn(page);
  await page.goto("/books/");
  await expect(page.getByTestId("book-row")).toHaveCount(20);
  await page.getByRole("searchbox").fill("Kahneman");
  await expect(page.getByTestId("book-row")).toHaveCount(1);
  await page.getByTestId("book-row").click();

  const detail = page.getByTestId("book-detail");
  await expect(detail.getByRole("heading", { level: 1 })).toHaveText("Schnelles Denken, langsames Denken");
  await expect(detail.getByText("Kernthese")).toBeVisible();
  await expect(detail.getByTestId("insight-card")).toHaveCount(3);
  await expect(detail.getByText("Einordnung und Kritik")).toBeVisible();
  // decide first, then the explanation appears
  await detail.getByRole("button", { name: /Der für 55/ }).click();
  await expect(detail.getByRole("status").filter({ hasText: "Rechnerisch richtig" })).toBeVisible();
  // a lesson: the answer stays hidden until asked for; rating it counts as learned and unlocks transfer and takeaway
  const lesson = detail.getByTestId("insight-card").nth(2);
  await expect(detail.getByTestId("book-goal")).toContainText("Du kannst");
  await expect(lesson.getByText("Etwa doppelt so schwer")).toHaveCount(0);
  await expect(lesson.getByTestId("takeaway")).toHaveCount(0);
  await lesson.getByRole("button", { name: "Antwort zeigen" }).click();
  await expect(lesson.getByText(/Etwa doppelt so schwer/)).toBeVisible();
  await lesson.getByRole("button", { name: "Gewusst" }).click();
  await expect(lesson.getByTestId("takeaway")).toContainText("Wir fürchten Verluste");
  await lesson.getByTestId("transfer").getByRole("button", { name: /Würde ich sie heute/ }).click();
  await expect(lesson.getByText("Dazu rät die Idee")).toBeVisible();
  await lesson.getByTestId("evidence").click();
  await expect(lesson.getByText(/Durch viele Untersuchungen gestützt/)).toBeVisible();
  await expect(detail.getByTestId("book-links")).toBeVisible();
  await expect(detail.getByText("1 von 3 Ideen gelernt").first()).toBeVisible();
  await expect(detail.getByText("Wissens-Check")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByText("Alle Bücher").first().click();
  await page.getByRole("searchbox").fill("");
  await expect(page.getByText("Weiterlesen")).toBeVisible(); // continue where you left off
  await expect(page.getByTestId("recall-stats")).toContainText("Ideen abgerufen");
  await page.reload();
  await expect(page.getByText("Weiterlesen")).toBeVisible(); // progress survives a reload

  // a book idea shows up in the feed (by chance, so swipe on until it comes) and leads back to its book
  await page.goto("/");
  const feed = page.getByTestId("snap-feed");
  const idea = feed.getByTestId("insight-card").first();
  await expect(feed.locator("section[data-feed-entry]").first()).toBeVisible();
  for (let i = 0; i < 150 && !(await idea.count()); i++) await feed.evaluate((el) => el.scrollBy(0, el.clientHeight));
  await idea.scrollIntoViewIfNeeded();
  await expect(idea).toBeVisible();
  await idea.getByRole("link", { name: "Zum Buch" }).click();
  await expect(page.getByTestId("book-detail")).toBeVisible();
  expect(errors).toEqual([]);
});

test("new question formats: put in order, estimate with a slider, fill the gap", async ({ page }) => {
  await signIn(page);
  await page.goto("/explore/");
  const find = async (query: string, text: string) => {
    await page.getByRole("searchbox").fill(query);
    const card = page.locator("article").filter({ hasText: text }).first();
    await expect(card).toBeVisible();
    return card;
  };

  const order = await find("Takte eines Benzinmotors", "Bring die vier Takte");
  await order.getByRole("button", { name: "„Ansaugen“ nach oben" }).click();
  await order.getByRole("button", { name: "„Ansaugen“ nach oben" }).click();
  await order.getByRole("button", { name: "„Arbeiten“ nach oben" }).click();
  await expect(order.locator("ol li").first()).toContainText("Ansaugen");
  await order.getByRole("button", { name: "Reihenfolge prüfen" }).click();
  await expect(order.getByText("Richtig!")).toBeVisible();
  await expect(order.getByRole("button", { name: "Reihenfolge prüfen" })).toHaveCount(0); // locked after answering

  // A wrong order keeps the learner's own list, marks each place, and shows the solution below (hint #28: it used to show the solution in green)
  const planets = await find("Planeten nach ihrem Abstand", "Ordne die Planeten");
  await planets.getByRole("button", { name: "Reihenfolge prüfen" }).click();
  await expect(planets.getByText(/Nicht ganz/)).toBeVisible();
  await expect(planets.getByTestId("order-list").locator("li").first()).toContainText("Mars");
  await expect(planets.locator('[data-testid="order-list"] li[data-mark="false"]')).toHaveCount(3);
  await expect(planets.locator('[data-testid="order-list"] li[data-mark="true"]')).toContainText("Erde");
  await expect(planets.getByTestId("order-solution").locator("li").first()).toContainText("Merkur");

  const estimate = await find("Vereinten Nationen", "Wie viele Mitgliedstaaten haben die Vereinten Nationen");
  await estimate.getByRole("slider").fill("190");
  await estimate.getByRole("button", { name: "Schätzung abgeben" }).click();
  await expect(estimate.getByText("Richtig!")).toBeVisible(); // 190 is within ± 10 of 193
  await expect(estimate.getByText(/Richtig sind 193 Staaten/)).toBeVisible();

  const blank = await find("Hauptstadt von Frankreich", "Die Hauptstadt von Frankreich ist");
  await blank.getByRole("textbox", { name: "Deine Antwort" }).fill("Lyon");
  await blank.getByRole("button", { name: "Prüfen" }).click();
  await expect(blank.getByText(/Nicht ganz/)).toBeVisible();
  await expect(blank.getByText("Paris", { exact: true }).first()).toBeVisible(); // the solution is shown
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("a question about a clip comes first: guess, watch, then the result (hints #31–33)", async ({ page }) => {
  await signIn(page);
  await page.goto("/explore/");
  await page.getByRole("searchbox").fill("Sonnenfinsternis");
  const clip = page.getByTestId("feed-clip").first();
  await expect(clip.getByTestId("clip-guess")).toContainText("Erst raten, dann schauen");
  await expect(clip.getByTestId("clip-takeaway")).toHaveCount(0);
  await clip.getByRole("button", { name: /Die Erde/ }).click(); // a wrong guess
  await expect(clip.getByTestId("clip-tip")).toContainText("Die Erde");
  await expect(clip.getByText(/Richtig|Nicht ganz/)).toHaveCount(0); // nothing is given away before the clip has shown it
  await expect(clip.getByTestId("clip-takeaway")).toHaveCount(0);
  await clip.getByRole("button", { name: "Auflösung" }).click(); // or wait for the end of the clip
  await expect(clip.getByTestId("clip-reveal")).toContainText("Nicht ganz – richtig ist: Der Mond");
  await expect(clip.getByText("Im Clip:")).toBeVisible();
  await clip.getByRole("button", { name: "Weiter" }).click();
  await expect(clip.getByTestId("clip-takeaway")).toBeVisible();
  await expect(clip.getByTestId("clip-guess")).toHaveCount(0); // asked once – the answer counts and is kept
});

test("while the question is open, neither the preview image nor the clip's picture is shown (hint #37)", async ({ page }) => {
  await signIn(page);
  await page.goto("/explore/");
  await page.getByRole("searchbox").fill("Gutenberg");
  const clip = page.getByTestId("feed-clip").filter({ hasText: "Gutenberg: Bücher in Serie statt von Hand" }); // by its heading: it stays after the answer, and the video element only exists once the card is near the screen
  await clip.scrollIntoViewIfNeeded();
  const player = clip.getByTestId("clip-player");
  await expect(clip.getByTestId("clip-guess")).toBeVisible();
  await expect(player).toHaveAttribute("data-status", "ready"); // the clip is loaded, but stays hidden
  await expect(clip.getByTestId("clip-calm")).toBeVisible();
  await expect(player.locator("img")).toHaveCount(0);
  await expect(player.locator("video")).toHaveCSS("opacity", "0");
  await clip.getByTestId("clip-guess").getByRole("button", { name: /^A\s/ }).click();
  await expect(player.locator("video")).toHaveCSS("opacity", "1");
  await expect(clip.getByTestId("clip-calm")).toHaveCount(0);
  await expect(player.locator("img")).toHaveCount(0); // the finished timeline does not flash up either
});

test("an animation stops once to ask what happens next, then shows it", async ({ page }) => {
  await signIn(page);
  await page.goto("/explain/?a=a-zahnraeder"); // opened directly, as from a book
  const player = page.getByTestId("animation-player");
  await expect(player).toHaveAttribute("data-asking", "true", { timeout: 15_000 });
  await expect(player).toHaveAttribute("data-playing", "false");
  const predict = page.getByTestId("predict");
  await expect(predict).toContainText("12 Zähne");
  await predict.getByRole("button", { name: "Zwei Umdrehungen" }).click();
  await expect(predict.getByRole("status")).toContainText("Nicht ganz");
  await predict.getByRole("button", { name: "Weiter" }).click();
  await expect(player).toHaveAttribute("data-asking", "false");
  await expect(player).toHaveAttribute("data-playing", "true");
  await expect(player).toHaveAttribute("data-step", "1");
});

test("a right guess makes way at once – the animation plays on", async ({ page }) => {
  await signIn(page);
  await page.goto("/explain/?a=a-arm");
  const player = page.getByTestId("animation-player");
  await page.getByRole("button", { name: "Schritt 3", exact: true }).click();
  await expect(player).toHaveAttribute("data-asking", "true");
  await page.getByTestId("predict").getByRole("button", { name: "Der Trizeps" }).click();
  await expect(page.getByTestId("predict")).toHaveCount(0);
  await expect(page.getByTestId("predict-right")).toBeVisible();
  await expect(player).toHaveAttribute("data-playing", "true");
});

test("an animation opened on its own can be reported to the editors", async ({ page }) => {
  await signIn(page);
  await page.goto("/explain/?a=a-arm");
  await page.getByTestId("hint-button").click();
  await expect(page.getByTestId("hint-sheet")).toBeVisible();
});

test("the how-to hint shows until it is closed once", async ({ page }) => {
  await signIn(page);
  await page.goto("/explain/?a=a-arm");
  await page.getByTestId("animation-hint").getByRole("button", { name: "Verstanden" }).click();
  await expect(page.getByTestId("animation-hint")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("animation-player")).toBeVisible();
  await expect(page.getByTestId("animation-hint")).toHaveCount(0);
});

test("jumping straight to the step that answers the prediction still asks first – without showing the answer", async ({ page }) => {
  await signIn(page);
  await page.goto("/explain/?a=a-windrad");
  const player = page.getByTestId("animation-player");
  await page.getByRole("button", { name: "Schritt 4", exact: true }).click();
  await expect(player).toHaveAttribute("data-asking", "true");
  await expect(player).toHaveAttribute("data-step", "2"); // the step before, not the one with the answer
  await page.waitForTimeout(600); // a frame already on its way must not move on either
  await expect(player).toHaveAttribute("data-step", "2");
  await expect(page.getByText("doppelter Wind: 8-fache Leistung")).toHaveCount(0);
});

test("riddles: hints come one at a time and never before they are asked for", async ({ page }) => {
  await signIn(page);
  await page.goto("/explore/");
  await page.getByRole("link", { name: /Rätsel/ }).click();
  await expect(page.getByRole("heading", { name: "Rätsel" })).toBeVisible();
  // pin the card by its question – once answered it no longer has hints, so "first card with hints" would move on
  const question = await page.locator("article", { has: page.getByTestId("hints") }).first().locator("h2").textContent();
  const card = page.locator("article", { has: page.getByRole("heading", { name: question!, exact: true }) });
  const hints = card.getByTestId("hints");
  await expect(hints.locator("p")).toHaveCount(0);
  await hints.getByRole("button", { name: /Tipp/ }).click();
  await expect(hints.locator("p")).toHaveCount(1);
  await expect(hints.getByRole("button", { name: /Noch ein Tipp/ })).toContainText("2/");
  await hints.getByRole("button", { name: /Noch ein Tipp/ }).click();
  await expect(hints.locator("p")).toHaveCount(2);
  // answering ends the hints
  await card.locator("button[class*=\"min-h-[3.25rem]\"]").first().click(); // an answer option
  await expect(card.getByTestId("hints")).toHaveCount(0);
});

test("the app is open from 16: a younger person cannot continue, and nothing is stored about them", async ({ page }) => {
  // a new visitor (German, so the texts below match whatever language the test browser reports)
  await page.addInitScript((s) => localStorage.getItem("wunder.demo.state.v3") || localStorage.setItem("wunder.demo.state.v3", JSON.stringify(s)), { state: { settings: seed.state.settings } });
  await page.goto("/");
  await page.getByRole("button", { name: "Los geht's" }).click();
  await expect(page.getByRole("heading", { name: "Wie alt bist du?" })).toBeVisible();
  await expect(page.getByText("6 bis 9 Jahre")).toHaveCount(0); // children's age bands are not offered
  const next = page.getByRole("button", { name: "Weiter" });
  await expect(next).toBeDisabled();
  await page.getByRole("button", { name: "Jünger als 16" }).click();
  await expect(page.getByTestId("too-young")).toContainText("ab 16 Jahren");
  await expect(next).toBeDisabled();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("wunder.demo.state.v3") ?? "{}").state?.ageBand ?? null)).toBeNull();
  await page.getByRole("button", { name: /16 Jahre und älter/ }).click();
  await expect(next).toBeEnabled();
});

test("an account set up for a children's age band is asked for the age again", async ({ page }) => {
  await page.addInitScript((s) => localStorage.setItem("wunder.demo.state.v3", JSON.stringify(s)), { state: { ...seed.state, ageBand: "6-9" } });
  await page.goto("/profile/");
  await expect(page.getByRole("button", { name: "Los geht's" })).toBeVisible();
  await expect(page.locator("nav")).toHaveCount(0);
});

test("interactive: compound interest – guess first, then the sliders change curve and numbers", async ({ page }) => {
  await signIn(page);
  await page.goto("/lab/");
  await expect(page.getByTestId("visual-row")).toHaveCount(23);
  await page.getByRole("button", { name: /Zinseszins/ }).click();
  const card = page.getByTestId("visual-card");
  await expect(card).toHaveAttribute("data-revealed", "false");
  await expect(card.getByTestId("data-kind")).toHaveText("Rechenmodell mit Beispielzahlen");
  await card.getByRole("button", { name: /82\.000/ }).click(); // a wrong guess: the right one is marked, the reason given
  await expect(card.getByTestId("visual-predict").getByRole("status")).toContainText("153.000");
  await expect(card).toHaveAttribute("data-revealed", "true");
  const readout = card.getByTestId("viz-readout");
  await expect(readout).toContainText("41.103 €"); // 100 € a month, 5 %, 20 years
  await card.getByRole("slider", { name: "Laufzeit" }).fill("40");
  await expect(readout).toContainText("152.602 €");
  await expect(readout).toContainText("48.000 €"); // paid in
  await expect(card.getByText("69 % des Endwerts sind Zinsen.")).toBeVisible();
  await card.getByRole("slider", { name: "Zinssatz pro Jahr" }).fill("0");
  await expect(readout).toContainText("0 €");
  await card.getByText("Zahlen als Tabelle zeigen").click();
  await expect(card.getByRole("table")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // the example settings from the texts are one tap each (hint #30)
  const presets = card.getByTestId("viz-presets");
  await presets.getByRole("button", { name: "100 € im Monat · 40 Jahre" }).click();
  await expect(readout).toContainText("152.602 €");
  await expect(presets.getByRole("button", { name: "100 € im Monat · 40 Jahre" })).toHaveAttribute("aria-pressed", "true");
  await presets.getByRole("button", { name: "200 € im Monat · 20 Jahre" }).click();
  await expect(readout).toContainText("82.207 €");

  // coming back later: the guess and the sliders are where they were left (hint #27)
  await page.waitForTimeout(800); // slider values are written once they rest
  await page.reload(); // the address keeps ?v=v-zinseszins, so the same visualisation opens again
  await expect(card).toHaveAttribute("data-revealed", "true");
  await expect(card.getByRole("button", { name: /82\.000/ })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByTestId("viz-readout")).toContainText("82.207 €");
});

test("interactive: chance experiments – by hand once, then a thousand times; the next word follows the temperature", async ({ page }) => {
  await signIn(page);
  const card = page.getByTestId("visual-card");

  await page.goto("/lab/?v=v-ziegen");
  await card.getByRole("button", { name: "Zu Tür 2 wechseln" }).click();
  await expect(card).toHaveAttribute("data-revealed", "true");
  await card.getByRole("button", { name: /^Tür 1/ }).click();
  await expect(card.getByText(/steht eine Ziege. Bleibst du/)).toBeVisible();
  await card.getByRole("button", { name: "Wechseln", exact: true }).click();
  await expect(card.getByText(/Gewonnen|Leider eine Ziege/)).toBeVisible();
  await expect(card.getByTestId("viz-readout")).toContainText(/von 1 gewonnen/);
  await card.getByTestId("viz-simulate").click();
  await expect(card.getByTestId("viz-readout")).toContainText("von 1.001 gewonnen");
  await expect(card.getByTestId("viz-readout")).toContainText("von 1.000 gewonnen");

  await page.goto("/lab/?v=v-geburtstag");
  await card.getByRole("button", { name: "Etwa 70 %" }).click();
  await card.getByRole("slider", { name: "Menschen in der Gruppe" }).fill("30");
  await expect(card.getByTestId("viz-readout")).toContainText("70,6 %");
  await card.getByTestId("viz-simulate").click();
  await expect(card.getByTestId("viz-readout")).toContainText("ausgezählt in 1.000 Gruppen");
  await card.getByRole("button", { name: "Eine Gruppe auslosen" }).click();
  await expect(card.getByTestId("viz-group")).toContainText(/Doppelt|Kein Geburtstag doppelt/);

  await page.goto("/lab/?v=v-muenzwurf");
  await card.getByRole("button", { name: "5 bis 8 Würfe" }).click();
  await card.getByTestId("viz-simulate").click();
  await expect(card.getByTestId("viz-readout")).toContainText("von 1.000 Würfen");

  await page.goto("/lab/?v=v-naechstes-wort");
  await card.getByRole("button", { name: "Fast immer das wahrscheinlichste" }).click();
  await card.getByRole("slider", { name: "Temperatur" }).fill("0.2");
  await expect(card.locator("[data-word=kino]")).toContainText("99 %");
  await card.getByTestId("viz-simulate").click();
  await expect(card.getByTestId("viz-readout")).toContainText("20 Wörter gezogen");
  await expect(card.getByTestId("viz-sentence")).toContainText("Am Wochenende gehen wir ins");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("interactive: planets – real data, a point can be picked, axes and law can be switched", async ({ page }) => {
  await signIn(page);
  await page.goto("/lab/?v=v-kepler");
  const card = page.getByTestId("visual-card");
  await expect(card.getByTestId("data-kind")).toHaveText("Echte Daten");
  await expect(card.locator("[data-point=ceres]")).toHaveCount(0); // only after the prediction
  await card.getByRole("button", { name: "Etwa 4,6 Jahre" }).click();
  await expect(card.locator("[data-point=ceres]")).toHaveCount(1);
  await card.locator("[data-point=jupiter]").click();
  await expect(card.getByTestId("viz-readout")).toHaveText("Jupiter: 5,2 AE von der Sonne, ein Umlauf dauert 11,9 Jahre.");
  await expect(card.getByTestId("viz-law")).toHaveCount(0);
  await card.getByRole("button", { name: "Gesetz einblenden" }).click();
  await expect(card.getByTestId("viz-law")).toHaveCount(1);
  const before = await card.locator("[data-point=earth] circle").last().getAttribute("cx");
  await card.getByRole("button", { name: "gleichmäßige Achsen" }).click();
  await expect(card.getByRole("button", { name: "logarithmische Achsen" })).toHaveAttribute("aria-pressed", "true");
  expect(await card.locator("[data-point=earth] circle").last().getAttribute("cx")).not.toBe(before);
  await expect(card.getByRole("link", { name: /Warum Planeten um die Sonne kreisen/ })).toBeVisible(); // link to the 3D animation
});

test("interactive: supply and demand – the crossing point follows the sliders and the text explains", async ({ page }) => {
  await signIn(page);
  await page.goto("/lab/?v=v-angebot-nachfrage");
  const card = page.getByTestId("visual-card");
  await card.getByRole("button", { name: "Preis und verkaufte Menge steigen" }).click();
  await expect(card.getByTestId("viz-readout")).toContainText("1,5 €");
  await expect(card.getByTestId("viz-explain")).toContainText("im Gleichgewicht");
  const point = card.getByTestId("viz-point");
  const [x0, y0] = [Number(await point.getAttribute("cx")), Number(await point.getAttribute("cy"))];
  await card.getByRole("slider", { name: "Lust auf Eis" }).fill("1");
  await expect(card.getByTestId("viz-explain")).toContainText("Mehr Leute wollen Eis");
  expect(Number(await point.getAttribute("cx"))).toBeGreaterThan(x0); // more is sold …
  expect(Number(await point.getAttribute("cy"))).toBeLessThan(y0); // … at a higher price (up in the picture)
  await card.getByRole("slider", { name: "Lust auf Eis" }).fill("0");
  await card.getByRole("slider", { name: "Kosten der Eisdielen" }).fill("0.5");
  await expect(card.getByTestId("viz-explain")).toContainText("teurer");
  expect(Number(await point.getAttribute("cx"))).toBeLessThan(x0);
  await expect(card.getByTestId("visual-apply")).toContainText("Milch");
});

test("a guessed clip shows its result at the end, and the feed can be scrolled on right away", async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date(2026, 1, 10, 10)); // the feed's chance is drawn from the time: repeatable
  await signIn(page);
  await page.goto("/");
  await expect(async () => {
    await next(page);
    expect(Math.abs(await feedTop(page, "feed-clip"))).toBeLessThanOrEqual(2);
  }).toPass({ timeout: 60_000 });
  const clip = page.getByTestId("feed-clip").first();
  const top = () => clip.evaluate((el) => Math.round(el.closest("section")!.getBoundingClientRect().top - el.closest("[data-testid=snap-feed]")!.getBoundingClientRect().top));
  await clip.getByTestId("clip-guess").getByRole("button", { name: /^A\s/ }).click();
  await expect(clip.getByTestId("clip-reveal")).toBeVisible({ timeout: 40_000 }); // the result comes by itself at the end of the clip
  await clip.getByRole("button", { name: "Weiter" }).click();
  await expect(clip.getByTestId("clip-takeaway")).toBeVisible();
  await next(page);
  await expect.poll(top, { timeout: 5_000 }).toBeLessThan(-200); // the next entry is on screen
});

test("interactive: speed of sound – bars switch to the relative view and can be sorted", async ({ page }) => {
  await signIn(page);
  await page.goto("/lab/?v=v-schall");
  const card = page.getByTestId("visual-card");
  await expect(card.getByTestId("data-kind")).toHaveText("Echte Daten");
  await card.getByRole("button", { name: "Gut viermal so schnell" }).click();
  await card.locator("[data-bar=water]").click();
  await expect(card.getByTestId("viz-readout")).toHaveText("Wasser: 1.484 m/s – 4,3-mal so schnell wie in Luft.");
  await expect(card.locator("[data-bar=steel]")).toContainText("5.920 m/s");
  await card.getByRole("button", { name: "× so schnell wie in Luft" }).click();
  await expect(card.locator("[data-bar=steel]")).toContainText("17 ×");
  await expect(card.locator("[data-bar=air]")).toContainText("1 ×");
  const first = () => card.locator("[data-bar]").first().getAttribute("data-bar");
  expect(await first()).toBe("co2"); // the order of the data: gases, liquids, solids
  await card.getByRole("button", { name: "nach Tempo sortieren" }).click();
  expect(await first()).toBe("steel");
});

test("interactive: timeline – the Moon landing appears after the guess, gaps and spacing can be switched", async ({ page }) => {
  await signIn(page);
  await page.goto("/lab/?v=v-technik-zeitleiste");
  const card = page.getByTestId("visual-card");
  await expect(card.locator("[data-event=moon]")).toHaveCount(0);
  await card.getByRole("button", { name: "66 Jahre" }).click();
  await expect(card.locator("[data-event=moon]")).toHaveCount(1);
  await card.locator("[data-event=flight]").click();
  await expect(card.getByTestId("viz-readout")).toHaveText("Erster Motorflug: 1903");
  await card.getByRole("button", { name: "Jahre dazwischen zeigen" }).click();
  await expect(card.locator("[data-event=moon]")).toContainText("+66");
  const y = () => card.locator("[data-event=bulb] circle").first().getAttribute("cy");
  const scaled = await y();
  await card.getByRole("button", { name: "maßstabsgetreu" }).click();
  await expect(card.getByRole("button", { name: "gleiche Abstände" })).toHaveAttribute("aria-pressed", "true");
  expect(await y()).not.toBe(scaled);
});

test("interactive: a timeline before Christ reads „v. Chr.“ and counts the gaps without a year 0", async ({ page }) => {
  await signIn(page);
  await page.goto("/lab/?v=v-schrift-zeitleiste");
  const card = page.getByTestId("visual-card");
  await expect(card.locator("[data-event=greek]")).toHaveCount(0); // only after the guess
  await card.getByRole("button", { name: "Gut 2.000 Jahre" }).click();
  await expect(card.locator("[data-event=greek]")).toHaveCount(1);
  await card.locator("[data-event=uruk]").click();
  await expect(card.getByTestId("viz-readout")).toHaveText("Bilderschrift in Uruk: 3300 v. Chr.");
  await card.getByRole("button", { name: "Jahre dazwischen zeigen" }).click();
  await expect(card.locator("[data-event=runes]")).toContainText("150 n. Chr.");
  await expect(card.locator("[data-event=runes]")).toContainText("+399"); // 250 BC → AD 150
});

test("3D animations: the playback speed can be chosen and is remembered; the view can be zoomed", async ({ page }) => {
  await signIn(page);
  await page.goto("/explain/?a=a-zahnraeder");
  const speed = page.getByTestId("speed");
  await expect(speed).toHaveText("1×");
  await speed.click();
  await expect(speed).toHaveText("1,5×");
  await page.reload();
  await expect(page.getByTestId("speed")).toHaveText("1,5×");
  const player = page.getByTestId("animation-player");
  if ((await player.getAttribute("data-renderer")) === "three") {
    const stage = page.getByTestId("stage-3d");
    await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
    const zoom = stage.locator("[data-zoom]");
    await expect(zoom).toHaveAttribute("data-zoom", "1");
    await stage.getByRole("button", { name: "Näher heran" }).click();
    await expect(zoom).toHaveAttribute("data-zoom", "0.8");
    await stage.getByRole("button", { name: "Weiter weg" }).click();
    await stage.getByRole("button", { name: "Weiter weg" }).click();
    await expect(zoom).toHaveAttribute("data-zoom", "1.25");
  }
});

test("facts: a page with every fact, filter by area, the explanation on request, reactions", async ({ page }) => {
  await signIn(page);
  await page.goto("/explore/");
  await page.getByTestId("explore-fact").click(); // the fact of the day leads to all facts
  await expect(page.getByRole("heading", { name: "Fakten", exact: true })).toBeVisible();
  const cards = page.getByTestId("fact-card");
  await expect(cards.first()).toBeVisible(); // count only once the cards are drawn
  expect(await cards.count()).toBeGreaterThanOrEqual(39);
  await page.getByRole("button", { name: "Tiere", exact: true }).click();
  await expect(cards.first()).toContainText("Tiere");
  const first = page.locator('[data-testid="fact-card"]:not([data-quiz])').first(); // a plain fact (quiz cards are asked first)
  await expect(first.getByTestId("fact-detail")).toHaveCount(0);
  await first.getByRole("button", { name: "Mehr dazu" }).click();
  await expect(first.getByTestId("fact-detail")).toBeVisible();
  await first.getByRole("button", { name: "Wow!" }).click();
  await expect(first.getByRole("button", { name: "Wow!" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1× „Wow!“")).toBeVisible();
});

const withDaily = (page: Page) => page.addInitScript((s) => localStorage.getItem("wunder.demo.state.v3") || localStorage.setItem("wunder.demo.state.v3", JSON.stringify(s)), { state: { ...seed.state, settings: { ...seed.state.settings, dailyPuzzles: true } } });
/** One of the puzzles of the day: a question is answered with its first option, a grid puzzle is given up. Returns its kind. */
async function passDaily(gate: Locator) {
  const question = gate.getByTestId("exercise");
  await expect(question.or(gate.getByTestId("puzzle"))).toBeVisible();
  if (await question.count()) {
    await question.getByTestId("exercise-option").first().click();
    await expect(question.getByTestId("exercise-result")).toContainText(/Richtig!|Nicht ganz\./);
    return `question:${await question.getAttribute("data-kind")}`;
  }
  const kind = await gate.getByTestId("puzzle").getAttribute("data-kind");
  await gate.getByTestId("puzzle-reveal").click();
  await expect(gate.getByTestId("puzzle-result")).toContainText("Lösung");
  return `grid:${kind}`;
}

test("the three puzzles of the day come before the feed: two questions and a grid puzzle; answering or giving up counts as done", async ({ page }) => {
  await withDaily(page);
  await page.goto("/");
  const gate = page.getByTestId("daily-puzzles");
  await expect(gate).toBeVisible();
  await expect(gate.getByTestId("daily-kinds")).toContainText(/^Heute: .+ · .+ · .+$/);
  const kinds: string[] = [];
  for (let k = 1; k <= 3; k++) {
    await expect(gate.getByRole("status").first()).toContainText(`Rätsel ${k} von 3`);
    kinds.push(await passDaily(gate));
    await gate.getByTestId("daily-next").click();
  }
  expect(kinds.map((k) => k.split(":")[0])).toEqual(["question", "question", "grid"]);
  await expect(page.getByTestId("snap-feed")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("snap-feed")).toBeVisible(); // done for today
  await expect(page.getByTestId("daily-puzzles")).toHaveCount(0);
});

test("the puzzles of the day change from day to day, and a day begun is picked up where it was left", async ({ page }) => {
  await withDaily(page);
  const names: string[] = [];
  for (const day of [10, 11, 12, 13]) {
    await page.clock.setFixedTime(new Date(2026, 1, day, 10));
    await page.goto("/");
    const line = page.getByTestId("daily-kinds");
    await expect(line).toContainText("Heute:");
    names.push((await line.textContent())!);
  }
  // four days: no kind in the same place on two days running
  const parts = names.map((n) => n.replace("Heute: ", "").split(" · "));
  for (let d = 1; d < parts.length; d++) for (const slot of [0, 1, 2]) expect(parts[d][slot], `day ${d}, place ${slot + 1}`).not.toBe(parts[d - 1][slot]);
  // answer the first one, come back: the second is next
  const gate = page.getByTestId("daily-puzzles");
  await passDaily(gate);
  await page.reload();
  await expect(gate.getByRole("status").first()).toContainText("Rätsel 2 von 3");
});

/** The first grid puzzle of a kind on the riddles page – more are loaded until one shows up. */
async function findPuzzle(page: Page, kind: string) {
  const puzzle = page.locator(`[data-testid="puzzle"][data-kind="${kind}"]`).first();
  for (let k = 0; k < 4 && !(await puzzle.count()); k++) await page.getByTestId("more-puzzles").click();
  await expect(puzzle).toBeVisible();
  return puzzle;
}

test("a nearly finished sudoku can be solved by typing the missing numbers", async ({ page }) => {
  await signIn(page);
  await page.goto("/riddles/");
  await expect(page.getByTestId("puzzle").first()).toBeVisible();
  const sudoku = await findPuzzle(page, "sudoku");
  // hints fill one square each – all but the last; the last one is typed with the number pad
  const open = await sudoku.locator('[data-testid="puzzle-cell"][data-open]').count();
  for (let k = 0; k < open - 1; k++) await sudoku.getByTestId("puzzle-hint").click();
  const last = sudoku.locator('[data-testid="puzzle-cell"][data-open]').filter({ hasText: /^$/ }).first();
  await last.click();
  // try the digits in turn; once the right one is in, the pad gives way to the result
  for (let d = 1; d <= 9; d++) {
    await sudoku.getByTestId("puzzle-digit").nth(d - 1).click();
    if (await sudoku.getByTestId("puzzle-result").waitFor({ timeout: 700 }).then(() => true, () => false)) break;
  }
  await expect(sudoku.getByTestId("puzzle-result")).toContainText("Gelöst");
});

/**
 * Finishes a grid puzzle with hints alone. The hint button goes away the moment the puzzle is solved, so a click that
 * comes a moment too late must not wait for it (on a slow machine the result shows up only after the next check).
 */
async function finishWithHints(puzzle: Locator) {
  const result = puzzle.getByTestId("puzzle-result");
  for (let k = 0; k < 150 && !(await result.count()); k++) await puzzle.getByTestId("puzzle-hint").click({ timeout: 2_000 }).catch(() => {});
  await expect(result).toContainText("Gelöst");
}

test("binary puzzle, nonogram and skyscrapers: tapping fills squares, hints finish the puzzle", async ({ page }) => {
  test.slow(); // three puzzles, many taps
  await signIn(page);
  await page.goto("/riddles/");
  await expect(page.getByTestId("puzzle").first()).toBeVisible();
  // binary: a tap goes through 0, 1 and empty
  const binary = await findPuzzle(page, "binary");
  const square = binary.locator('[data-testid="puzzle-cell"][data-open]').first();
  await square.click();
  await expect(square).toHaveText("0");
  await square.click();
  await expect(square).toHaveText("1");
  await square.click();
  await expect(square).toHaveText("");
  // nonogram: a tap fills a square, "×" notes an empty one without filling it
  const nonogram = await findPuzzle(page, "nonogram");
  const field = nonogram.locator('[data-testid="puzzle-cell"][data-open]').first();
  await field.click();
  await expect(field).toHaveAttribute("data-filled", "true");
  await field.click();
  await expect(field).not.toHaveAttribute("data-filled", "true");
  await nonogram.getByTestId("nonogram-mark").click();
  await field.click();
  await expect(field).toHaveText("×");
  await expect(field).not.toHaveAttribute("data-filled", "true");
  // skyscrapers: numbers round the edge, heights from the number pad
  const sky = await findPuzzle(page, "skyscrapers");
  expect(await sky.getByTestId("skyscraper-clue").filter({ hasText: /\d/ }).count()).toBeGreaterThan(8);
  await sky.locator('[data-testid="puzzle-cell"][data-open]').first().click();
  await sky.getByTestId("puzzle-digit").first().click();
  await expect(sky.locator('[data-testid="puzzle-cell"][data-open]').first()).toHaveText("1");
  // every one of them can be finished with hints alone
  for (const puzzle of [binary, nonogram, sky]) await finishWithHints(puzzle);
});

test("exercises come in many kinds, none twice running – and a pattern puzzle shows its drawings", async ({ page }) => {
  await signIn(page);
  await page.goto("/riddles/");
  await expect(page.getByTestId("exercise").first()).toBeVisible();
  for (let k = 0; k < 6; k++) await page.getByTestId("more-exercises").click();
  await expect(page.getByTestId("exercise")).toHaveCount(28);
  const kinds = await page.getByTestId("exercise").evaluateAll((list) => list.map((e) => e.getAttribute("data-kind")));
  expect(new Set(kinds).size).toBeGreaterThanOrEqual(26); // 27 kinds are dealt before any comes again
  kinds.forEach((kind, i) => i && expect(kind, `exercise ${i + 1}`).not.toBe(kinds[i - 1]));
  // the pattern puzzle: a grid of nine fields with one gap, four drawings to choose from
  const pattern = page.locator('[data-testid="exercise"][data-kind="matrix"]').first();
  await pattern.scrollIntoViewIfNeeded();
  await expect(pattern.getByTestId("matrix-grid").locator("svg")).toHaveCount(8);
  await expect(pattern.getByTestId("matrix-gap")).toHaveText("?");
  await expect(pattern.getByTestId("exercise-option").locator("svg")).toHaveCount(4);
  await pattern.getByTestId("exercise-option").first().click();
  await expect(pattern.getByTestId("exercise-result")).toContainText(/Richtig!|Nicht ganz\./);
  await expect(pattern.getByTestId("exercise-result")).toContainText("Es fehlt also:");
  // a logic puzzle with several lines keeps its line breaks
  const code = page.locator('[data-testid="exercise"][data-kind="code"]').first();
  await expect(code.getByRole("heading")).toContainText("Wie lautet der Code?");
  await code.getByTestId("exercise-option").first().click();
  await expect(code.getByTestId("exercise-result")).toContainText("Der Code ist");
});

test("exercises can be narrowed to a family: only logic, and back to the mix", async ({ page }) => {
  await signIn(page);
  await page.goto("/riddles/");
  const chips = page.getByTestId("exercise-groups");
  await expect(chips.getByRole("button")).toHaveText(["Gemischt", "Logik", "Knobeleien", "Rechnen", "Landkarte"]);
  await expect(chips.getByRole("button", { name: "Gemischt" })).toHaveAttribute("aria-pressed", "true");
  const logic = ["knights", "syllogism", "order", "code", "zebra", "conditional", "family", "sufficiency"];
  await chips.getByRole("button", { name: "Logik" }).click();
  await expect(chips.getByRole("button", { name: "Logik" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("exercise")).toHaveCount(4);
  await page.getByTestId("more-exercises").click();
  await expect(page.getByTestId("exercise")).toHaveCount(8);
  const kinds = await page.getByTestId("exercise").evaluateAll((list) => list.map((e) => e.getAttribute("data-kind")!));
  expect(kinds.every((k) => logic.includes(k))).toBe(true);
  expect(new Set(kinds).size).toBe(8); // eight kinds of logic question, each once
  await chips.getByRole("button", { name: "Landkarte" }).click();
  await expect(page.getByTestId("exercise")).toHaveCount(4);
  await expect(page.locator('[data-testid="exercise"][data-kind="map"]')).toHaveCount(4);
});

test("a maths exercise checks the answer at once and shows how it is worked out", async ({ page }) => {
  await signIn(page);
  await page.goto("/riddles/");
  const ex = page.getByTestId("exercise").first();
  await expect(ex).toBeVisible();
  await ex.getByTestId("exercise-option").first().click();
  await expect(ex.getByTestId("exercise-result")).toBeVisible();
  await expect(ex.getByTestId("exercise-result")).toContainText(/Richtig!|Nicht ganz\./);
  await page.getByTestId("more-exercises").click();
  await expect(page.getByTestId("exercise")).toHaveCount(8);
});

test("a look inside: the picture opens after the guess, the line follows drag and arrow keys, labels show where the inside is", async ({ page }) => {
  await signIn(page);
  const card = page.getByTestId("visual-card");
  await page.goto("/lab/?v=v-herz-innen");
  const viz = card.getByTestId("viz-reveal");
  await expect(viz.getByTestId("reveal-locked")).toBeVisible(); // closed until the guess is in
  await expect(viz.locator('[data-testid="reveal-label"][data-shown="true"]')).toHaveCount(0);
  await card.getByRole("button", { name: "Die linke Kammer" }).click();
  const handle = viz.getByRole("slider", { name: "Linie zwischen außen und innen" });
  await expect(handle).toHaveAttribute("aria-valuenow", "50"); // opens halfway by itself
  await expect(viz.locator('[data-testid="reveal-label"][data-shown="true"]')).toContainText(["Linke Kammer"]);
  await expect(viz.locator('[data-testid="reveal-label"][data-shown="true"]').filter({ hasText: "Rechter Vorhof" })).toHaveCount(0);
  // drag the line to the left edge: everything inside shows
  await viz.locator("svg").first().scrollIntoViewIfNeeded();
  const box = (await viz.locator("svg").first().boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.05, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await expect(viz.locator('[data-testid="reveal-label"][data-shown="true"]').filter({ hasText: "Rechter Vorhof" })).toHaveCount(1);
  // keyboard: End closes it, Home opens it all the way
  await handle.focus();
  await page.keyboard.press("End");
  await expect(handle).toHaveAttribute("aria-valuenow", "0");
  await expect(viz.locator('[data-testid="reveal-label"][data-shown="true"]')).toHaveCount(0);
  await page.keyboard.press("Home");
  await expect(handle).toHaveAttribute("aria-valuenow", "100");
});
