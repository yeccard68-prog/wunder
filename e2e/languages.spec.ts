import { expect, test, type Page } from "@playwright/test";
import { bare, sentenceText, tokens, type Lang, type LanguageState } from "../lib/languages";
import { CONTENT } from "../lib/languages-data";

// "Sprachreise": from "Entdecken" to the route, a whole lesson with and without a voice on the device, repetition, the
// test that skips stops, the extras for advanced learners and the three questions in the feed.
const seed = { onboarded: true, username: "Test", interests: ["science", "history"], ageBand: "16+", settings: { theme: "system", privateProfile: false, muted: true, captions: true, locale: "de", dailyPuzzles: false } };
const signIn = (page: Page, languages?: LanguageState, locale = "de") =>
  page.addInitScript((s) => {
    if (!localStorage.getItem("wunder.demo.state.v3")) localStorage.setItem("wunder.demo.state.v3", JSON.stringify(s));
  }, { state: { ...seed, settings: { ...seed.settings, locale }, ...(languages && { languages }) } });
/** What the device can read aloud; what it is asked to say is kept in window.said. */
const device = (page: Page, tags: string[]) =>
  page.addInitScript((tags) => {
    const said: string[] = ((window as unknown as { said: string[] }).said = []);
    const list = tags.map((lang) => ({ lang, name: lang, voiceURI: lang, localService: true, default: false }));
    Object.defineProperty(window.speechSynthesis, "getVoices", { value: () => list });
    Object.defineProperty(window.speechSynthesis, "speak", { value: (u: { text: string }) => said.push(u.text) });
    Object.assign(window, { SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
  }, tags);
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said);
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("wunder.demo.state.v3")!).state.languages as LanguageState);

const MINUTE = 60_000, { words, sentences } = CONTENT;
/** So many lessons done and words met; the first `due` of them are due again. */
function progress(lessons: number, met = 0, due = 0) {
  const now = Math.round(Date.now() / MINUTE);
  return {
    done: Object.fromEntries(Array.from({ length: lessons }, (_, i) => [`${Math.floor(i / 4) + 1}.${(i % 4) + 1}`, "2026-12-30"])),
    words: Object.fromEntries(words.slice(0, met).map((w, i): [string, [number, number]] => [w.id, i < due ? [1, now - 100 + i] : [3, now + 9000]])),
  };
}

const player = (page: Page) => page.getByTestId("player");
/** Answers the step on the screen – wrongly, if asked to – and goes on. Returns what kind of step it was. */
async function answer(page: Page, lang: Lang, from: Lang, wrong = false) {
  const p = player(page), kind = (await p.getAttribute("data-step"))!, at = (await p.getAttribute("data-at"))!;
  if (kind === "choice" || kind === "hear") await p.locator(`[data-testid=option][data-right=${!wrong}]`).first().click();
  if (kind === "pairs") {
    for (const id of await p.getByTestId("pair-left").evaluateAll((list) => list.map((b) => (b as HTMLElement).dataset.id!))) {
      await p.locator(`[data-testid=pair-left][data-id="${id}"]`).click();
      await p.locator(`[data-testid=pair-right][data-id="${id}"]`).click();
    }
  }
  if (kind === "type") {
    const asked = await p.getByTestId("prompt").innerText();
    await p.getByTestId("typed").fill(wrong ? "xyz" : words.find((w) => w[from][0] === asked)![lang][0]);
    await p.getByTestId("check").click();
  }
  if (kind === "build") {
    const asked = await p.getByTestId("prompt").innerText(), need = tokens(sentences.find((s) => sentenceText(s, from) === asked)![lang][0], lang);
    for (const w of wrong ? need.slice(0, 1) : need) await p.locator("[data-testid=tile]:not([disabled])").getByText(w, { exact: true }).first().click();
    await p.getByTestId("check").click();
  }
  const card = ["new", "friend", "idiom"].includes(kind);
  if (!card) await expect(p.getByTestId("verdict")).toHaveAttribute("data-ok", String(!wrong));
  await page.waitForTimeout(card ? 260 : 300); // a tap right after the answer does not count (double tap)
  await p.getByTestId("next").click();
  await expect(p.locator("xpath=self::*[@data-step='result' or @data-at!='" + at + "']")).toHaveCount(1);
  return kind;
}
/** Goes through a round to its end; `wrong` says which steps to get wrong. Returns the kinds of its steps. */
async function play(page: Page, lang: Lang, from: Lang = "de", wrong: (kind: string, n: number) => boolean = () => false) {
  const kinds: string[] = [];
  for (let n = 0; n < 50 && (await player(page).getAttribute("data-step")) !== "result"; n++) kinds.push(await answer(page, lang, from, wrong((await player(page).getAttribute("data-step"))!, n)));
  return kinds;
}

test("Explore leads to the journey: three languages, ten stops, only the first one open", async ({ page }) => {
  await signIn(page);
  await device(page, []);
  await page.goto("/explore/");
  await page.getByRole("searchbox", { name: "Suche" }).fill("Spanisch");
  await expect(page.getByTestId("explore-languages")).toBeVisible(); // also for someone who searches for it
  await page.getByRole("searchbox", { name: "Suche" }).fill("");
  await expect(page.getByTestId("explore-languages")).toContainText("Spanisch, Französisch oder Englisch");
  await page.getByTestId("explore-languages").click();
  await expect(page.getByRole("heading", { name: "Sprachreise", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Sprache wählen" }).getByRole("button")).toHaveText(["Spanisch", "Französisch", "Englisch"]);
  await expect(page.getByTestId("route").getByRole("listitem")).toHaveCount(10);
  await expect(page.getByTestId("extras")).toHaveCount(0);
  await page.getByTestId("lang-fr").click();
  await expect(page).toHaveURL(/\?l=fr$/);
  await expect(page.getByTestId("stop-1")).toContainText("Paris");
  await expect(page.getByTestId("no-voice")).toContainText("Französisch");
  // a stop that is still closed: its town and the test, but no lesson
  await page.getByTestId("stop-4").click();
  const sheet = page.getByTestId("stop-sheet");
  await expect(sheet.getByTestId("place-fact")).toContainText("Marseille");
  await expect(sheet.getByRole("link", { name: /Quelle: Wikipedia/ })).toHaveAttribute("href", /^https:\/\/de\.wikipedia\.org\/wiki\//);
  for (let i = 1; i <= 4; i++) await expect(sheet.getByTestId(`lesson-${i}`)).toBeDisabled();
  await expect(sheet.getByTestId("test")).toBeEnabled();
});

test("A lesson to its end: words are read out, what was wrong comes again, the result is kept", async ({ page }) => {
  await signIn(page);
  await device(page, ["es-ES"]);
  await page.goto("/languages/?l=es");
  await expect(page.getByTestId("continue")).toContainText("Erste Lektion: Begrüßen");
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("new-word")).toHaveText("hola");
  await expect.poll(() => said(page)).toEqual(["hola"]);
  let missed = 0;
  const kinds = await play(page, "es", "de", (kind) => (kind === "choice" || kind === "type") && missed++ === 0);
  expect(kinds.filter((k) => k === "new")).toHaveLength(6);
  for (const k of ["choice", "hear", "pairs", "build", "type"]) expect(kinds).toContain(k);
  expect(kinds).toHaveLength(18); // seventeen and the one that was wrong
  await expect(page.getByTestId("result")).toContainText("Lektion geschafft");
  await expect(page.getByTestId("result").getByRole("listitem")).toHaveCount(6);
  await expect(page.getByTestId("result").getByLabel("Noch üben")).toHaveCount(1);
  await expect(page.getByTestId("result")).toContainText("Ab jetzt kommen auch im Feed kleine Fragen auf Spanisch");
  await expect(page.getByText("10 XP").first()).toBeVisible();
  const { active, courses } = await stored(page);
  expect(active).toBe("es");
  expect(Object.keys(courses.es!.done)).toEqual(["1.1"]);
  expect(Object.keys(courses.es!.words)).toHaveLength(6);

  // straight on to the second lesson; leaving it in the middle asks first
  await page.getByTestId("result-on").click();
  await expect(player(page)).toHaveAttribute("data-step", "new");
  for (let i = 0; i < 4; i++) await answer(page, "es", "de");
  await page.getByTestId("player-close").click();
  await expect(page.getByText("Lektion beenden?")).toBeVisible();
  await page.getByTestId("player-leave").click();
  await expect(page.getByTestId("stop-1")).toHaveAttribute("data-done", "1");
  await page.reload();
  await expect(page.getByTestId("stop-1")).toHaveAttribute("data-done", "1");
  await expect(page.getByTestId("continue")).toContainText("Minuten dran"); // when the six words come back
});

test("Without a voice, from English: a German lesson with no listening and no sound buttons", async ({ page }) => {
  await signIn(page, undefined, "en");
  await device(page, ["en-GB"]);
  await page.goto("/languages/?l=de");
  await expect(page.getByTestId("lang-de")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("no-voice")).toContainText("German");
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("new-word")).toHaveText("hallo");
  const kinds = await play(page, "de", "en");
  expect(kinds).not.toContain("hear");
  await expect(page.getByTestId("speak")).toHaveCount(0);
  await expect(page.getByTestId("result")).toContainText("Lesson completed");
  expect(await said(page)).toEqual([]);
});

test("Repetition: every answer is kept at once, a wrong word comes back in ten minutes", async ({ page }) => {
  await signIn(page, { active: "fr", courses: { fr: progress(2, 12, 5) } });
  await device(page, ["fr-FR"]);
  await page.goto("/library/");
  await page.getByText("Weiterlernen", { exact: true }).click();
  await expect(page.getByTestId("library-languages")).toContainText("Französisch · 5 Wörter sind wieder dran");
  await page.getByTestId("library-languages").click();
  await expect(page.getByTestId("review")).toContainText("5");
  await page.getByTestId("review").click();
  await answer(page, "fr", "de", true);
  const first = (await stored(page)).courses.fr!.words[words[0].id];
  expect(first[0]).toBe(0); // back to the start: due in ten minutes
  await answer(page, "fr", "de");
  await page.getByTestId("player-close").click(); // no question: nothing would be lost
  await expect(page.getByTestId("review")).toContainText("3");
  await page.getByTestId("review").click();
  await play(page, "fr");
  await expect(page.getByTestId("result")).toContainText("Alles auf Anhieb richtig.");
  await page.getByTestId("result-close").click();
  await expect(page.getByTestId("review")).toHaveCount(0);
  await expect(page.getByTestId("continue")).toBeVisible();
});

test("The test of a stop: passed, it skips everything up to it; a third mistake ends it", async ({ page }) => {
  await signIn(page);
  await device(page, ["es-ES"]);
  await page.goto("/languages/?l=es");
  await page.getByTestId("stop-3").click();
  await page.getByTestId("test").click();
  expect(await play(page, "es", "de", (_, n) => n < 3)).toHaveLength(3);
  await expect(page.getByTestId("result")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("result-close").click();
  await expect(page.getByTestId("stop-3")).toHaveAttribute("data-done", "0");
  await page.getByTestId("stop-3").click();
  await page.getByTestId("test").click();
  expect(await play(page, "es", "de", (_, n) => n < 2)).toHaveLength(12);
  await expect(page.getByTestId("result")).toContainText("Test bestanden");
  await expect(page.getByTestId("place-fact")).toContainText("Valencia");
  await page.getByTestId("result-close").click();
  for (const n of [1, 2, 3]) await expect(page.getByTestId(`stop-${n}`)).toHaveAttribute("data-done", "4");
  await expect(page.getByTestId("start-next")).toHaveCount(1);
});

test("For advanced learners of English: false friends and idioms, to the end of a round", async ({ page }) => {
  await signIn(page, { active: "en", courses: {} });
  await device(page, ["en-GB"]);
  await page.goto("/languages/");
  await expect(page.getByTestId("lang-en")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("extra-f1").click();
  await expect(page.getByTestId("new-word")).toHaveText("to become");
  expect((await play(page, "en")).filter((k) => k === "friend")).toHaveLength(6);
  await expect(page.getByTestId("result")).toContainText("6 falsche Freunde enttarnt");
  await page.getByTestId("result-close").click();
  await page.getByTestId("extra-i1").click();
  expect((await play(page, "en")).filter((k) => k === "idiom")).toHaveLength(6);
  await expect(page.getByTestId("result")).toContainText("6 neue Redewendungen");
  expect(Object.keys((await stored(page)).courses.en!.done).sort()).toEqual(["f1", "i1"]);
});

test("Feed: three questions of one's language and a fact about a town; none without a language or when switched off", async ({ page }) => {
  await signIn(page, { active: "es", courses: { es: progress(4, 24, 24) } });
  await device(page, ["es-ES"]);
  await page.goto("/");
  const feed = page.getByTestId("snap-feed"), card = page.getByTestId("feed-language").first();
  await expect(feed.locator("section[data-feed-entry]").first()).toBeVisible();
  for (let i = 0; i < 80 && !(await card.count()); i++) {
    await feed.evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(60);
  }
  await card.evaluate((el) => el.closest("section")!.scrollIntoView());
  await expect(card).toContainText("Sprachreise: Spanisch");
  const due = (c: LanguageState) => Object.values(c.courses.es!.words).filter(([, at]) => at * MINUTE <= Date.now()).length;
  expect(due(await stored(page))).toBe(24);
  for (let i = 0; i < 3; i++) {
    await card.locator(`[data-testid=option][data-right=${i > 0}]`).first().click();
    await expect(card.getByTestId("verdict")).toHaveAttribute("data-ok", String(i > 0));
    await expect(card.getByTestId("verdict")).toContainText(i ? "Das Wort kommt" : "in zehn Minuten");
    await card.getByTestId("next").click();
  }
  await expect(card.getByTestId("bite-result")).toContainText("2 von 3 richtig");
  await expect(card.getByTestId("place-fact")).toBeVisible();
  expect(due(await stored(page))).toBe(21);

  // switched off at the bottom of the page: no such card any more
  await page.goto("/languages/");
  await page.getByRole("switch", { name: "Kleine Fragen im Feed" }).click();
  expect((await stored(page)).feed).toBe(false);
  await page.goto("/");
  await expect(feed.locator("section[data-feed-entry]").first()).toBeVisible();
  for (let i = 0; i < 25; i++) await feed.evaluate((el) => el.scrollBy(0, el.clientHeight));
  await expect(page.getByTestId("feed-language")).toHaveCount(0);
});

test("the words of a lesson never run off the screen, in any language", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "a question of narrow screens");
  await page.setViewportSize({ width: 320, height: 568 });
  await signIn(page);
  await device(page, ["fr-FR"]);
  await page.goto("/languages/?l=fr");
  await page.getByTestId("continue").click();
  const over = () => player(page).evaluate((el) => Math.max(...[...el.querySelectorAll("*")].map((x) => x.getBoundingClientRect().right)) - innerWidth);
  for (let n = 0; n < 50 && (await player(page).getAttribute("data-step")) !== "result"; n++) {
    expect(await over(), `${await player(page).getAttribute("data-step")}`).toBeLessThanOrEqual(0);
    await answer(page, "fr", "de");
  }
  expect(await over()).toBeLessThanOrEqual(0);
  expect(bare("l’eau", "fr")).toBe("eau");
});
