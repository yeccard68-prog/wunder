// The content scripts ask Wikipedia with a neutral name and wait when the server asks for a pause.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { politeFetch, UA } from "../scripts/polite-fetch.mjs";

test("polite fetch: waits as long as the server asks, then returns the good answer", async () => {
  const seen: { at: number; name?: string }[] = [];
  const server = createServer((req, res) => {
    seen.push({ at: Date.now(), name: req.headers["user-agent"] });
    if (seen.length === 1) res.writeHead(429, { "retry-after": "1" }).end("too many requests");
    else res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  try {
    const res = await politeFetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(seen.length, 2);
    assert.ok(seen[1].at - seen[0].at >= 1000, `only ${seen[1].at - seen[0].at} ms between the requests`);
    assert.ok(seen.every((s) => s.name === UA));
  } finally {
    server.close();
  }
});

test("polite fetch: no address in the client name the code sends by itself", () => {
  if (!process.env.CONTENT_UA) assert.doesNotMatch(UA, /@|https?:/);
});
