// fetch() for Wikipedia, Wikidata and Commons: one neutral client name, and never more requests than Wikimedia allows.
// No personal contact in the code (the repository is public). Without a contact in the client name Wikimedia allows 10 API
// requests a minute, with one 200 (https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits, read on 31.12.2026).
// To send a contact, set CONTENT_UA yourself, for example "my-checker/1.0 (https://example.org)".
export const UA = process.env.CONTENT_UA || "learning-content-check/1.0";

const PER_MINUTE = /https?:\/\/|@/.test(UA) ? 150 : 10;
const MINUTE = 61_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sent = []; // when the requests of the last minute went out
let closedUntil = 0; // the server asked for a pause until then

async function turn() {
  for (;;) {
    const now = Date.now();
    while (sent.length && now - sent[0] >= MINUTE) sent.shift();
    const wait = Math.max(closedUntil - now, sent.length < PER_MINUTE ? 0 : sent[0] + MINUTE - now);
    if (wait <= 0) return void sent.push(now);
    await sleep(wait);
  }
}

/** Like fetch(), but waits for its turn, and after "too many requests" for as long as the server asks. */
export async function politeFetch(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    await turn();
    const res = await fetch(url, { ...init, headers: { "User-Agent": UA, ...init.headers } });
    if ((res.status !== 429 && res.status !== 503) || attempt === 8) return res;
    const asked = Number(res.headers.get("retry-after")); // seconds; without it wait at least five (same page)
    closedUntil = Math.max(closedUntil, Date.now() + (asked > 0 ? asked : 5 * attempt) * 1000 + 250);
  }
}
