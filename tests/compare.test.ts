// Size comparisons (lib/compare.ts): data rules, texts and the feed order.  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { compareRows, comparisonAnimation, comparisonsFor, withComparisons } from "../lib/compare";
import { animationsFor } from "../lib/animations";

test("comparisons: four distinct items, the small one still visible, every item linked to Wikidata", () => {
  assert.ok(compareRows.length >= 150);
  for (const row of compareRows) {
    assert.equal(row.items.length, 4, row.id);
    assert.equal(new Set(row.items.map((i) => i.de)).size, 4, row.id);
    const v = row.items.map((i) => i.value);
    assert.ok(v.every((x) => x > 0), row.id);
    assert.ok(Math.max(...v) <= Math.min(...v) * (row.kind === "area" ? 25 : row.kind === "peak" ? 6 : 12), row.id);
    assert.ok(row.items.every((i) => /^Q\d+$/.test(i.qid)), row.id);
    if (row.kind === "peak") assert.equal(new Set(row.items.map((i) => i.qid)).size, 4, row.id);
  }
});

test("comparisons: the prediction's answer is the largest, the last step names it, one step per item", () => {
  for (const locale of ["de", "en"]) {
    for (const row of compareRows) {
      const a = comparisonAnimation(row, locale);
      const v = a.compare!.values;
      assert.equal(a.predict!.correct, v.indexOf(Math.max(...v)), row.id);
      assert.equal(a.steps.length, 6, row.id);
      assert.equal(a.labels.length, 9, row.id);
      // the steps go from the smallest to the largest
      const order = v.map((_, i) => i).sort((x, y) => v[x] - v[y] || x - y);
      order.forEach((i, s) => assert.ok(a.steps[s + 1].text.includes(a.labels[i]) && a.steps[s + 1].text.includes(a.labels[4 + i]), `${row.id}: step ${s + 1}`));
      assert.ok(a.steps[5].text.includes(a.predict!.options[a.predict!.correct]) || row.kind === "peak", row.id);
      assert.equal(a.sources.length, 4, row.id);
    }
  }
  const de = comparisonAnimation(compareRows.find((r) => r.kind === "area")!, "de");
  assert.match(de.steps[1].text, /km²$/);
  assert.match(de.steps[5].text, /^Am größten: .+ – rund [\d,]+-mal so viel Fläche/);
});

test("country outlines: almost every area comparison has all four, and the drawn area fits the stated one", async () => {
  const fs = await import("node:fs");
  const outlines = JSON.parse(fs.readFileSync("public/map/outlines.json", "utf8")) as Record<string, { w: number; h: number; a: number; d: string }>;
  const areas = compareRows.filter((r) => r.kind === "area");
  assert.ok(areas.every((r) => r.items.every((i) => /^[A-Z]{2}$/.test(i.iso ?? ""))));
  assert.ok(areas.filter((r) => r.items.every((i) => outlines[i.iso!])).length >= areas.length * 0.95);
  for (const r of areas) for (const i of r.items) {
    const o = outlines[i.iso!];
    if (!o) continue;
    assert.ok(Math.abs(o.a / i.value - 1) <= 0.2, `${i.de}: ${o.a} / ${i.value}`);
    // the path really has that area, in square kilometres (islands add up, lakes and enclaves take away – within a few per cent)
    const rings = o.d.split("Z").filter(Boolean).map((ring) => [...ring.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]));
    const sum = rings.reduce((s, pts) => s + Math.abs(pts.reduce((n, [x, y], j) => { const [x2, y2] = pts[(j + 1) % pts.length]; return n + x * y2 - x2 * y; }, 0) / 2), 0);
    assert.ok(Math.abs(sum / o.a - 1) < 0.08, `${i.de}: path ${Math.round(sum)}, area ${o.a}`);
  }
});

test("comparisons in the feed: hand-made and comparisons alternate, the learner's country comes first", () => {
  const hand = animationsFor("de", "16+");
  const cmp = comparisonsFor("de", "16+");
  const mixed = withComparisons(hand, cmp, "DE", "s1");
  assert.equal(mixed.length, hand.length + cmp.length);
  assert.equal(mixed[0].id, hand[0].id);
  assert.ok(mixed[1].scene === "compare" && mixed[2].scene === "compare");
  const own = cmp.filter((a) => a.countries?.includes("DE")).length;
  assert.ok(own >= 1);
  const firstCmp = mixed.filter((a) => a.compare).slice(0, own);
  assert.ok(firstCmp.every((a) => a.countries?.includes("DE")));
});

test("country portraits: map, flag and capital always; the capital question has its answer; names only before a colon", async () => {
  const { portraitRows, portraitAnimation } = await import("../lib/portraits");
  assert.ok(portraitRows.length >= 100);
  for (const row of portraitRows) {
    for (const locale of ["de", "en"]) {
      const a = portraitAnimation(row, locale);
      assert.deepEqual(a.portrait!.steps.slice(0, 3), ["map", "flag", "capital"], row.id);
      assert.equal(a.steps.length, a.portrait!.steps.length, row.id);
      assert.equal(a.predict!.options[a.predict!.correct], locale === "de" ? row.capital.de : row.capital.en, row.id);
      assert.equal(a.labels.length, 11, row.id);
      assert.ok(!a.steps.some((s) => / von [A-ZÄÖÜ]/.test(s.text)), row.id);
    }
    assert.match(row.flag.url, /^\/img\/gen\/.+\.webp$/);
  }
});
