import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { LIVE_DB, TEST_DB, stageOf } from "../lib/stage";
import { builds } from "../scripts/vercel-ignore.mjs";

type Rule = { source: string; has?: { type: string; value: string }[]; headers: { key: string; value: string }[] };
const hosting = JSON.parse(fs.readFileSync("vercel.json", "utf8")) as { ignoreCommand: string; headers: Rule[] };
const header = (r: Rule, key: string) => r.headers.find((h) => h.key === key)?.value;

test("only the live database counts as live", () => {
  assert.equal(stageOf(`https://${LIVE_DB}.supabase.co`), "live");
  assert.equal(stageOf(`https://${TEST_DB}.supabase.co`), "test");
  assert.equal(stageOf("https://backend.test"), "test");
  assert.equal(stageOf(""), "demo");
  assert.equal(stageOf(undefined), "demo");
});

test("each site may only talk to its own database", () => {
  const all = hosting.headers.filter((r) => r.source === "/(.*)");
  const [live, trial] = all;
  assert.equal(all.length, 2);
  assert.equal(live.has, undefined, "the live rule holds without any condition");
  const csp = header(live, "Content-Security-Policy")!;
  assert.ok(csp.includes(LIVE_DB) && !csp.includes(TEST_DB));
  assert.equal(header(trial, "Content-Security-Policy"), csp.replaceAll(LIVE_DB, TEST_DB), "otherwise the two are the same");
  assert.match(header(trial, "X-Robots-Tag")!, /noindex/);
  assert.equal(header(live, "X-Robots-Tag"), undefined);
  const host = new RegExp(`^${trial.has![0].value}$`);
  for (const h of ["wunder-test.vercel.app", "wunder-test-wunder3.vercel.app", "wunder-test-git-test-wunder3.vercel.app"]) assert.match(h, host);
  for (const h of ["wunder-one.vercel.app", "wunder-pwm0j0fp3-wunder3.vercel.app"]) assert.doesNotMatch(h, host);
});

test("main builds the live site, test builds the test site", () => {
  assert.equal(hosting.ignoreCommand, "node scripts/vercel-ignore.mjs");
  assert.ok(builds({ branch: "main" }) && !builds({ branch: "test" }) && !builds({ branch: "umbau" }));
  assert.ok(builds({ stage: "test", branch: "test" }) && !builds({ stage: "test", branch: "main" }));
  assert.ok(builds({}), "unknown branch: rather build once too often");
});

test("npm run dev uses the test database and no secret key", () => {
  const env = fs.readFileSync(".env.development", "utf8");
  assert.ok(env.includes(`https://${TEST_DB}.supabase.co`) && !env.includes(LIVE_DB));
  assert.doesNotMatch(env, /sb_secret|service_role=|eyJ/);
});
