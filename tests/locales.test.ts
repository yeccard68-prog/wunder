// The English texts (lib/locales/en.json, German string → English string).  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import en from "../lib/locales/en.json";

test("no German text is listed twice: the later one would silently replace the earlier translation", () => {
  const keys = [...readFileSync("lib/locales/en.json", "utf8").matchAll(/^ {2}("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]) as string);
  assert.equal(keys.length, Object.keys(en).length + (keys.length - new Set(keys).size));
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

test("both versions of a text have the same placeholders, and none is empty", () => {
  const names = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
  for (const [de, text] of Object.entries(en)) {
    assert.ok(text.trim(), de);
    assert.equal(names(text), names(de), de);
  }
});
