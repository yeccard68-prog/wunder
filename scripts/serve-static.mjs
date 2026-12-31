// Minimal static file server for the exported app (browser tests, local check of a build).
//   node scripts/serve-static.mjs <folder> <port>
// Supports byte ranges, which video elements need for seeking.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";

const root = path.resolve(process.argv[2] ?? "out");
const port = Number(process.argv[3] ?? 4173);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain" };
// pipeline() closes the file as well when the browser breaks a download off (it does that all the time with videos); with
// pipe() every one of them stayed open.
const send = (file, range, res) => pipeline(fs.createReadStream(file, range), res, () => {});

const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  // Next's static export stores prefetch data as __next.<page>/__PAGE__.txt but requests __next.<page>.__PAGE__.txt
  if (!fs.existsSync(file)) file = file.replace(/(__next.[^.\/]+).([^\/]+.txt)$/, "$1/$2");
  if (!fs.existsSync(file)) return res.writeHead(404, { "Content-Type": "text/plain" }).end("not found");
  const size = fs.statSync(file).size;
  const head = { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Accept-Ranges": "bytes" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (m) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    res.writeHead(206, { ...head, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
    return send(file, { start, end }, res);
  }
  res.writeHead(200, { ...head, "Content-Length": size });
  send(file, {}, res);
});
server.keepAliveTimeout = 0; // the browser decides how long a connection is kept, so it needs fewer new ones
// Once the browser has closed a connection it is dropped at once instead of being closed politely: Windows keeps politely
// closed ones for a while, and many test runs in a row use up the 16,384 ports that all programs on the computer share.
server.on("connection", (socket) => socket.prependListener("end", () => socket.resetAndDestroy()));
server.listen(port, "127.0.0.1", () => console.log(`serving ${root} on http://127.0.0.1:${port}`));
