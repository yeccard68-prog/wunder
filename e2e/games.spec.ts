import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  BALLOON_BURST, BEATS_GIVEN, BEAT_TAPS, GAMES, GROUPS, SHIP_Y, arrowAnswer, arrowCards, balloonSize, balloons, beatTempos, clockTargets, flightThings, gameOfDay,
  linePlace, lineTasks, lineText, makeMaze, mazeSizes, mazeWay, oddBoards, pairCards, turnCards, type Dir, type GameId,
} from "../lib/games";
import { earlier, timePairs, yearText } from "../lib/games-time";
import { saladTasks } from "../lib/games-words";
import { flagRounds, kmTo, ringsOf, spotPoints, spotTasks, viewOf, within, type Country, type RegionMap, type ViewId } from "../lib/games-world";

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
const score = (page: Page) => page.getByTestId("game-score");

/** Starts a game with the clock standing still: only `page.clock.runFor` moves the time from here on. Returns the seed
 * of the run – with it the test knows the maze, the pairs, the targets as the game does (lib/games.ts). */
async function openStill(page: Page, id: GameId) {
  await page.clock.install();
  await signIn(page);
  await page.goto(`/games/?g=${id}`);
  await expect(page.getByTestId("game")).toHaveAttribute("data-game", id);
  await page.clock.pauseAt(Date.now() + 3_600_000);
  await page.getByTestId("game-start").click();
  for (const n of ["3", "2", "1"]) {
    await expect(page.getByTestId("game-countdown")).toHaveText(n);
    await page.clock.runFor(600);
  }
  return (await page.getByTestId("game-field").getAttribute("data-seed"))!;
}
/** Where something is once it has stopped moving in. */
async function settled(at: Locator) {
  await at.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return (await at.boundingBox())!;
}

test("Explore leads to the minigames: the game of the day on top, all of them below in four groups", async ({ page }) => {
  await signIn(page);
  await page.goto("/explore/");
  await page.getByRole("link", { name: /Minispiele/ }).click();
  await expect(page.getByRole("heading", { name: "Minispiele", exact: true })).toBeVisible();
  await expect(page.getByTestId("game-row")).toHaveCount(GAMES.length);
  await expect(page.getByTestId("game-row").first()).toContainText("Noch nicht gespielt");
  await expect(page.getByTestId("game-group").getByRole("heading")).toHaveText(GROUPS.map(([, name]) => name));
  await page.getByTestId("game-of-the-day").click();
  await expect(page.getByTestId("game")).toBeVisible();
  await expect(page.getByTestId("game")).toContainText("Spiel des Tages");
  await page.getByRole("button", { name: "Alle Minispiele" }).click();
  await expect(page.getByTestId("game-row")).toHaveCount(GAMES.length);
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
  const row = page.getByTestId("game-group").first().getByTestId("game-row").last(); // what is still new comes first in its group
  await expect(row).toContainText("Zahlenjagd");
  await expect(row).toContainText(/Bestwert \d+,\d s/);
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

test("Sternenflug: the rocket follows the finger – onto a star, onto a rock", async ({ page }) => {
  const things = flightThings(2, await openStill(page, "sternenflug"));
  const field = await settled(page.getByTestId("flight-field")), game = page.getByTestId("game");
  const steer = (x: number) => page.mouse.move(field.x + (field.width * x) / 100, field.y + field.height * 0.9);
  const meets = (o: (typeof things)[number]) => Math.round(o.at + (o.fall * (SHIP_Y + 5)) / 110);
  const star = things[0], rock = things.find((o) => o.kind === "rock")!;
  await steer(star.x);
  await page.clock.runFor(meets(star));
  await expect(game).toContainText("Sterne: 1 · Zusammenstöße: 0");
  await steer(rock.x);
  await page.clock.runFor(meets(rock) - meets(star));
  await expect(game).toContainText("Zusammenstöße: 1");
  await page.clock.fastForward(31_000);
  await expect(result(page)).toBeVisible();
  const [, stars, bumps] = (await result(page).textContent())!.match(/Sterne: (\d+) · Zusammenstöße: (\d+)/)!.map(Number);
  const points = Math.max(0, stars - bumps);
  await expect(score(page)).toHaveText(`${points} ${points === 1 ? "Punkt" : "Punkte"}`);
});

test("Irrgarten: the line follows the finger to the flag, through three mazes; the arrow keys work too", async ({ page }) => {
  const seed = await openStill(page, "irrgarten");
  for (const [i, n] of mazeSizes(2).entries()) {
    await expect(page.getByTestId("maze-status")).toHaveText(`Irrgarten ${i + 1} von 3`);
    const way = mazeWay(makeMaze(n, `${seed}-${i}`, i)), maze = await settled(page.getByTestId("maze")), square = maze.width / (n + 0.3);
    await page.clock.runFor(4000);
    if (i < 2) {
      const go = (c: number) => page.mouse.move(maze.x + ((c % n) + 0.65) * square, maze.y + (Math.floor(c / n) + 0.65) * square);
      await go(way[0]);
      await page.mouse.down();
      for (const c of way) await go(c);
      await page.mouse.up();
    } else {
      const key = new Map([[1, "ArrowRight"], [-1, "ArrowLeft"], [n, "ArrowDown"], [-n, "ArrowUp"]]);
      for (let k = 1; k < way.length; k++) await page.keyboard.press(key.get(way[k] - way[k - 1])!);
    }
  }
  await expect(score(page)).toHaveText("12,0 s");
  await expect(result(page)).toContainText("4,0 · 4,0 · 4,0 s");
});

test("Ausreißer: the field that differs counts, any other costs a point", async ({ page }) => {
  const boards = oddBoards(2, await openStill(page, "ausreisser"), 90), fields = page.getByTestId("odd-field"), game = page.getByTestId("game");
  for (let i = 0; i < 5; i++) {
    const { n, odd } = boards[i];
    await expect(fields).toHaveCount(n * n);
    if (i === 3) {
      await fields.nth((odd + 1) % (n * n)).click();
      await expect(game).toContainText("3 richtig · 1 falsch");
    }
    await fields.nth(odd).click();
    await expect(game).toContainText(`${i + 1} richtig · ${i < 3 ? 0 : 1} falsch`);
  }
  await page.clock.fastForward(31_000);
  await expect(score(page)).toHaveText("4 Punkte");
});

test("Pfeilwirbel: swipe with the arrow – and against it when it says “Andersrum!”", async ({ page }) => {
  const cards = arrowCards(2, await openStill(page, "pfeilwirbel"), 300), pad = page.getByTestId("arrow-pad"), game = page.getByTestId("game");
  const box = await settled(pad), x = box.x + box.width / 2, y = box.y + box.height / 2;
  const by: Record<Dir, [number, number]> = { up: [0, -70], right: [70, 0], down: [0, 70], left: [-70, 0] };
  const key: Record<Dir, string> = { up: "ArrowUp", right: "ArrowRight", down: "ArrowDown", left: "ArrowLeft" };
  const swipes = Math.max(4, cards.findIndex((c) => c.reverse) + 1); // at least one of them reversed
  for (let i = 0; i < swipes; i++) {
    await expect(pad).toHaveAttribute("aria-label", cards[i].reverse ? /– Andersrum!$/ : /^Pfeil nach \S+$/);
    const [dx, dy] = by[arrowAnswer(cards[i])];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
    await expect(game).toContainText(`${i + 1} richtig · 0 falsch`); // one swipe, one answer
  }
  await page.keyboard.press(key[arrowAnswer(cards[swipes])]);
  await expect(game).toContainText(`${swipes + 1} richtig · 0 falsch`);
  const next = cards[swipes + 1];
  await page.keyboard.press(key[arrowAnswer({ ...next, reverse: !next.reverse })]);
  await expect(game).toContainText(`${swipes + 1} richtig · 1 falsch`);
  await page.clock.fastForward(31_000);
  await expect(score(page)).toHaveText(`${swipes} Punkte`);
});

test("Ballonpuste: letting go at the ring is a perfect fit, blowing on too long bursts the balloon", async ({ page }) => {
  const list = balloons(2, await openStill(page, "ballonpuste")), pad = page.getByTestId("balloon-pad"), word = page.getByTestId("balloon-word");
  const box = await settled(pad);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (const [i, b] of list.entries()) {
    await expect(page.getByTestId("balloon-status")).toHaveText(`Ballon ${i + 1} von 5`);
    await expect(pad).toHaveAttribute("data-step", "ready");
    await page.mouse.down();
    await expect(pad).toHaveAttribute("data-step", "blow");
    let ms = b.ms;
    if (i === 1) while (balloonSize(b, ms) <= b.ring * BALLOON_BURST) ms++; // the second one is held until it bursts …
    await page.clock.runFor(i === 1 ? ms + 40 : ms);
    if (i === 1) await expect(word).toHaveText("Geplatzt! 0 %"); // … by itself, with the finger still down
    await page.mouse.up();
    await expect(word).toHaveText(i === 1 ? "Geplatzt! 0 %" : "Perfekt! 100 %");
    await page.clock.runFor(1000);
  }
  await expect(score(page)).toHaveText("80 % genau");
  await expect(result(page)).toContainText("100 % · 0 % · 100 % · 100 % · 100 %");
});

test("Zeitgefühl: the clock hides after a second, and the score is how far off the three stops were", async ({ page }) => {
  const targets = clockTargets(2, await openStill(page, "zeitgefuehl")), pad = page.getByTestId("time-pad"), clock = page.getByTestId("time-clock");
  await expect(pad).toContainText(`Stoppe bei ${targets[0]} Sekunden`);
  await pad.click();
  await page.clock.runFor(500);
  await expect(clock).toHaveText("0,5");
  await page.clock.runFor(600);
  await expect(clock).toHaveText("?");
  await page.clock.runFor(targets[0] * 1000 - 1100);
  await pad.click();
  await expect(pad).toContainText("Genau getroffen!");
  for (const [round, off, says] of [[1, -300, "0,30 s zu früh"], [2, 600, "0,60 s zu spät"]] as const) {
    await expect(pad).toContainText(`bis ${targets[round]} Sekunden`);
    await pad.click();
    await expect(pad).toHaveAttribute("data-step", "run");
    await page.clock.runFor(targets[round] * 1000 + off);
    await pad.click();
    await expect(pad).toContainText(says);
  }
  await page.clock.runFor(1500);
  await expect(score(page)).toHaveText("300 ms");
  await expect(result(page)).toContainText(`Deine Zeiten: ${targets[0]},00`);
});

test("Doppelgänger: two different cards turn back, and with the last pair the game is over", async ({ page }) => {
  const cards = pairCards(2, await openStill(page, "doppelgaenger")), card = page.getByTestId("pair-card");
  await expect(card).toHaveCount(20);
  const other = cards.findIndex((c) => c !== cards[0]);
  for (const i of [0, other]) {
    await card.nth(i).click();
    await expect(card.nth(i)).toHaveAttribute("data-up", "true");
  }
  await page.clock.runFor(900);
  for (const i of [0, other]) await expect(card.nth(i)).toHaveAttribute("data-up", "false");
  for (const [i, picture] of [...new Set(cards)].entries()) {
    if (i) await expect(page.getByTestId("pairs-status")).toHaveText(`${i} von 10 Paaren`);
    await card.nth(cards.indexOf(picture)).click();
    await card.nth(cards.lastIndexOf(picture)).click();
  }
  await expect(score(page)).toHaveText("0,9 s");
  await expect(result(page)).toContainText("11 Versuche für 10 Paare");
});

test("Augenmaß: slide to the spot and let go – the closer, the more", async ({ page }) => {
  const tasks = lineTasks(2, await openStill(page, "augenmass"));
  for (const [i, task] of tasks.entries()) {
    await expect(page.getByTestId("line-status")).toHaveText(`Zahl ${i + 1} von 8`);
    await expect(page.getByTestId("line-number")).toHaveText(lineText(task.value, task, "de"));
    const line = await settled(page.getByTestId("line-ends")), right = linePlace(task);
    const place = i ? right : right + (right < 0.5 ? 0.1 : -0.1); // the first one a tenth of the line beside it
    await page.mouse.move(line.x + line.width / 2, line.y - 30);
    await page.mouse.down();
    await page.mouse.move(line.x + line.width * place, line.y - 30, { steps: 4 });
    await expect(page.getByTestId("line-word")).toHaveText("Tippe auf die Linie, schieb, lass los."); // nothing is fixed yet
    await page.mouse.up();
    await expect(page.getByTestId("line-word")).toHaveText(i ? /^Perfekt! (9[7-9]|100)\s%$/ : /^Etwas daneben (59|60|61)\s%$/);
    await page.clock.runFor(1300);
  }
  await expect(score(page)).toHaveText(/^9[2-5] % genau$/);
});

test("Flaggenparade: a wrong flag says whose it is, the right one leads on, and after 30 seconds the points are in", async ({ page }) => {
  const rounds = flagRounds(2, await openStill(page, "flaggenparade"));
  const country = page.getByTestId("flag-country"), flag = (c: Country) => page.locator(`[data-testid="flag-option"][data-iso="${c.iso}"]`);
  await expect(country).toHaveText(rounds[0].answer.de);
  const wrong = rounds[0].options.find((c) => c !== rounds[0].answer)!;
  await flag(wrong).click();
  await expect(flag(wrong)).toHaveText(wrong.de);
  await flag(wrong).click(); // once is enough
  for (const { answer } of rounds.slice(0, 5)) {
    await expect(country).toHaveText(answer.de);
    await flag(answer).click();
  }
  await expect(country).toHaveText(rounds[5].answer.de);
  await page.clock.runFor(30_000);
  await expect(score(page)).toHaveText("4 Punkte");
  await expect(result(page)).toContainText("5 richtig · 1 falsch");
});

/** Where to tap for a country, from 0 to 1 across the map: well inside its biggest part. */
const regions = JSON.parse(readFileSync("public/map/regions.json", "utf8")) as RegionMap;
function middleOf(iso: string, view: ViewId): [number, number] {
  const v = viewOf(view), rings = ringsOf(regions.shapes[iso]), all = rings.flat().filter(([x, y]) => x * v.k > v.x && x * v.k < v.x + v.size && y > v.y && y < v.y + v.size);
  let best: [number, number] = [0, 0], room = -1;
  for (let i = 1; i < 40; i++)
    for (let k = 1; k < 40; k++) {
      const [x0, x1, y0, y1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
      const x = x0 + ((x1 - x0) * i) / 40, y = y0 + ((y1 - y0) * k) / 40;
      if (!within(rings, x, y)) continue;
      const d = Math.min(...all.map((p) => Math.hypot((p[0] - x) * v.k, p[1] - y)));
      if (d > room) [best, room] = [[(x * v.k - v.x) / v.size, (y - v.y) / v.size], d];
    }
  return best;
}

test("Punktlandung: let go on the country, and how far off a miss was", async ({ page }) => {
  const tasks = spotTasks(2, await openStill(page, "punktlandung")), points: number[] = [];
  for (const [i, { country, view }] of tasks.entries()) {
    await expect(page.getByTestId("spot-status")).toHaveText(`Land ${i + 1} von 8`);
    await expect(page.getByTestId("spot-country")).toHaveText(country.de);
    const v = viewOf(view), rings = ringsOf(regions.shapes[country.iso]), off = ([a, b]: [number, number]) => kmTo(rings, (v.x + a * v.size) / v.k, v.y + b * v.size);
    // the first one in the corner of the map that is farthest from the country, the others right on it
    const at = i ? middleOf(country.iso, view) : ([[0.03, 0.03], [0.97, 0.03], [0.03, 0.97], [0.97, 0.97]] as [number, number][]).sort((a, b) => off(b) - off(a))[0];
    const map = (await page.getByTestId("spot-map").boundingBox())!;
    await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
    await page.mouse.down();
    await page.mouse.move(map.x + map.width * at[0], map.y + map.height * at[1], { steps: 4 });
    if (i) await expect(page.getByTestId("spot-over")).toHaveAttribute("data-iso", country.iso); // the country under the pointer is lit, without its name
    await expect(page.getByTestId("spot-word")).toHaveText("");
    await page.mouse.up();
    points.push(spotPoints(off(at), v));
    await expect(page.getByTestId("spot-word")).toHaveText(i ? "Punktlandung!" : /Rund [\d.]+ km daneben · \d+\s%$/);
    await page.clock.runFor(2700);
  }
  await expect(score(page)).toHaveText(`${Math.round(points.reduce((a, b) => a + b, 0) / 8)} % genau`);
});

test("Punktlandung: a lens shows what the finger hides", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs a touch screen");
  const [{ country, view }] = spotTasks(2, await openStill(page, "punktlandung")), [a, b] = middleOf(country.iso, view);
  const map = (await page.getByTestId("spot-map").boundingBox())!, cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await expect(page.getByTestId("spot-word")).toHaveText("Fahr über die Karte und lass los.");
  await touch("touchStart", map.x + map.width * 0.5, map.y + map.height * 0.5);
  await touch("touchMove", map.x + map.width * a, map.y + map.height * b);
  const lens = page.getByTestId("spot-lens");
  await expect(lens).toBeVisible();
  const box = (await lens.boundingBox())!, finger = map.y + map.height * b;
  expect(finger < box.y - 20 || finger > box.y + box.height + 20).toBe(true); // not under the finger
  await touch("touchEnd");
  await expect(lens).toBeHidden();
  await expect(page.getByTestId("spot-word")).toHaveText("Punktlandung!");
});

test("Punktlandung: without a connection the game says so and starts once the map is there", async ({ page }) => {
  await page.route("**/map/regions.json", (r) => r.abort());
  await openStill(page, "punktlandung");
  await expect(page.getByTestId("game-waiting")).toContainText("Das Spiel konnte nicht geladen werden. Bist du online?");
  await page.unroute("**/map/regions.json");
  await page.getByRole("button", { name: "Nochmal versuchen" }).click();
  await expect(page.getByTestId("spot-country")).toBeVisible();
});

test("Zeitreise: the earlier event, then both years; ten pairs", async ({ page }) => {
  const pairs = timePairs(2, await openStill(page, "zeitreise")), event = page.getByTestId("time-event");
  for (const [i, pair] of pairs.entries()) {
    await expect(page.getByTestId("time-pair")).toHaveText(`Paar ${i + 1} von 10`);
    await expect(event).toContainText(pair.map((e) => e.de));
    const first = earlier(pair);
    await event.nth(i === 1 ? 1 - first : first).click(); // the second one wrong
    await expect(page.getByTestId("time-year")).toHaveText(pair.map((e) => yearText(e, "de")));
    await expect(page.getByTestId("time-right")).toHaveText(`${i === 0 ? 1 : i} richtig`);
    if (i % 2) await page.clock.runFor(3100); // it goes on by itself …
    else {
      await page.clock.runFor(500);
      await event.first().click(); // … or with a tap
    }
  }
  await expect(score(page)).toHaveText("9 von 10");
  await expect(result(page)).toContainText(/Kleinster erkannter Abstand: \d+ Jahre/);
});

test("Drehwurm: only turned or mirrored as well, by button or arrow key", async ({ page }) => {
  const cards = turnCards(2, await openStill(page, "drehwurm"), 60);
  await page.getByTestId(cards[0].mirrored ? "turn-turned" : "turn-mirrored").click();
  for (const [i, c] of cards.slice(1, 9).entries())
    if (i % 2) await page.keyboard.press(c.mirrored ? "ArrowRight" : "ArrowLeft");
    else await page.getByTestId(c.mirrored ? "turn-mirrored" : "turn-turned").click();
  await expect(page.getByTestId("game-field")).toContainText("8 richtig · 1 falsch");
  await page.clock.runFor(30_000);
  await expect(score(page)).toHaveText("7 Punkte");
});

test("Taktgefühl: four beats to watch, then eight taps in the same tempo", async ({ page }) => {
  const tempos = beatTempos(2, await openStill(page, "taktgefuehl")), pad = page.getByTestId("beat-pad");
  for (const [i, beat] of tempos.entries()) {
    await expect(page.getByTestId("beat-status")).toHaveText(`Tempo ${i + 1} von 3`);
    await pad.click(); // too early: nothing counts yet
    await expect(pad).toHaveAttribute("data-step", "watch");
    await page.clock.runFor(700 + beat * BEATS_GIVEN);
    await expect(pad).toHaveAttribute("data-step", "tap");
    for (let k = 0; k < BEAT_TAPS; k++) {
      if (k) await page.clock.runFor(i ? beat : beat + 30); // the first tempo a little too slow
      await pad.click();
    }
    await expect(pad).toContainText(i ? "0 ms daneben" : "30 ms daneben");
    await expect(pad).toContainText(i ? "Genau im Tempo" : "Etwas zu langsam");
    await page.clock.runFor(2300);
  }
  await expect(score(page)).toHaveText("10 ms");
  await expect(result(page)).toContainText("30 ms · 0 ms · 0 ms");
});

test("Wortsalat: the letters in the right order, by tap or on the keyboard; a wrong one costs a second", async ({ page }) => {
  const tasks = saladTasks(2, await openStill(page, "wortsalat"), "de"), tile = page.getByTestId("salad-tile");
  await tile.nth(tasks[0].tiles.findIndex((c) => c !== tasks[0].word[0])).click();
  await expect(page.getByTestId("game-field")).toContainText("(+1 s)");
  for (const [i, { word, clue, tiles }] of tasks.entries()) {
    await expect(page.getByTestId("salad-status")).toHaveText(`Wort ${i + 1} von 5`);
    await expect(page.getByTestId("salad-clue")).toHaveText(clue);
    if (i) await expect(page.getByTestId("salad-last")).toHaveText(tasks[i - 1].word);
    const used: number[] = [];
    for (const c of word) {
      const k = tiles.findIndex((x, j) => x === c && !used.includes(j));
      used.push(k);
      if (i === 1 && /[A-Z]/.test(c)) await page.keyboard.press(c.toLowerCase());
      else await tile.nth(k).click();
    }
  }
  await expect(score(page)).toHaveText("1,0 s");
  await expect(result(page)).toContainText("1 falscher Tipp (+1 s)");
});

/** The feed at a card with this game. It comes first on a day on which it is the game of the day, and someone who swipes
 * everything but games away gets it early. */
async function feedCard(page: Page, id: GameId) {
  const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
  const others = ["item", "round", "fact", "clip", "animation", "insight", "visual", "study", "puzzle", "exercise", "day"];
  const kind = { game: { views: 6, dwell: 360, skips: 0 }, ...Object.fromEntries(others.map((k) => [k, { views: 6, dwell: 3, skips: 6 }])) };
  await page.clock.setFixedTime(new Date(`${days.find((d) => gameOfDay(d).id === id)!}T10:00:00`));
  await signIn(page, { signals: { cat: {}, kind } });
  await page.goto("/");
  const feed = page.getByTestId("snap-feed"), card = page.getByTestId("feed-game").first();
  await expect(feed.locator("section[data-feed-entry]").first()).toBeVisible();
  for (let i = 0; i < 40 && !(await card.count()); i++) {
    await feed.evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(50);
  }
  await expect(card).toHaveAttribute("data-game", id);
  await card.evaluate((el) => el.closest("section")!.scrollIntoView({ block: "start" }));
  const shift = () => card.evaluate((el) => Math.abs(Math.round(el.closest("section")!.getBoundingClientRect().top - el.closest("[data-testid=snap-feed]")!.getBoundingClientRect().top)));
  const start = async () => {
    await card.getByTestId("game-start").click();
    await expect(card).toHaveAttribute("data-phase", "play");
  };
  await expect.poll(shift).toBe(0);
  return { feed, card, shift, start };
}

test("Feed: a minigame is played in its card – the card stays where it is, and leaving it ends the run", async ({ page }) => {
  const { feed, card, shift, start } = await feedCard(page, "zahlenjagd");
  await expect(card).toContainText("Spiel des Tages");
  await expect(card).toContainText("Noch nicht gespielt");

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

test("Feed: a game with pictures of its own loads them in the card, and its clock waits for them", async ({ page }) => {
  const { card, shift } = await feedCard(page, "flaggenparade");
  let let_go = () => {};
  const held = new Promise<void>((done) => (let_go = done));
  await page.route("**/img/gen/wd-flag-*", async (r) => { await held; await r.continue(); });
  await card.getByTestId("game-start").click();
  await expect(card.getByTestId("game-waiting")).toBeVisible();
  await expect(card.getByTestId("flag-option")).toHaveCount(0);
  let_go();
  await expect(card.getByTestId("flag-option")).toHaveCount(4);
  expect(await shift()).toBe(0);
});

test("Feed: on a touch screen a swipe in the game plays it, and only there – elsewhere it swipes the feed on", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs a touch screen");
  const { card, shift, start } = await feedCard(page, "pfeilwirbel");
  const cdp = await page.context().newCDPSession(page);
  const swipeUp = async (on: Locator) => {
    const box = await settled(on), x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height * 0.8);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let k = 1; k <= 10; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - k * 15 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const points = card.getByText(/richtig · \d+ falsch$/);
  await start();
  for (let i = 1; i <= 3; i++) {
    await swipeUp(card.getByTestId("arrow-pad"));
    await expect.poll(async () => (await points.textContent())!.match(/\d+/g)!.reduce((a, b) => a + Number(b), 0)).toBe(i); // one swipe, one answer
  }
  await page.waitForTimeout(400);
  expect(await shift()).toBe(0);
  await card.getByRole("button", { name: "Abbrechen" }).click();
  await expect(card).toHaveAttribute("data-phase", "intro");
  await swipeUp(card);
  await expect.poll(shift).toBeGreaterThan(300); // the same swipe on the card at rest leads on to the next entry
});
