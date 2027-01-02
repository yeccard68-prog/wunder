// The state of the test database, which keeps itself up to date with the branch test (supabase/test-environment/sync.sql).
//   npm run test-db                 → commit, contents and the last steps
//   npm run test-db -- --wait SHA   → waits until the database has arrived at that commit (10 minutes at most)
import fs from "node:fs";

const env = Object.fromEntries(fs.readFileSync(new URL("../.env.development", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = env;
const waitFor = process.argv[2] === "--wait" ? process.argv[3] : null;
const time = (s) => (s ? new Date(s).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "nie");

async function status() {
  const res = await fetch(`${url}/rest/v1/rpc/sync_status`, { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} – ist das Projekt „wunder-test“ bei Supabase pausiert?`);
  return res.json();
}

let s = await status();
for (const end = Date.now() + 600_000; waitFor && !s.commit?.startsWith(waitFor) && s.log?.[0]?.ok !== false && Date.now() < end; s = await status()) await new Promise((r) => setTimeout(r, 20_000));
console.log(`Testdatenbank: Commit ${s.commit?.slice(0, 7) ?? "–"}, übernommen ${time(s.changed_at)}, zuletzt nachgesehen ${time(s.checked_at)}`);
console.log(`${s.questions} veröffentlichte Fragen, ${s.migrations} Migrationen`);
for (const l of s.log ?? []) console.log(`${l.ok ? "ok    " : "FEHLER"} ${time(l.at)}  ${l.commit?.slice(0, 7) ?? ""}  ${l.what}${l.message ? ` – ${l.message}` : ""}`);
process.exit((waitFor && !s.commit?.startsWith(waitFor)) || s.log?.[0]?.ok === false ? 1 : 0);
