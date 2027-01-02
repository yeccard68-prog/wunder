// Country outlines for the area comparisons (components/anim/Compare.tsx): public/map/outlines.json = { ISO2: { w, h, a, d } },
// every outline in kilometres in its own equal-area projection (Lambert, centred on the country), so all of them share one
// scale. Shapes from Natural Earth (public domain) via the world-atlas package, 1:50m, simplified. Far-away small parts
// (French Guiana, the Canaries …) are left out of the drawing. The scene sizes each outline by the stated area ("a" is the
// drawn one: lakes and coastal waters count differently from source to source). Countries where the two are more than
// TOLERANCE apart get no outline – the scene then shows squares for that comparison.
//   node scripts/build-outlines.mjs
import fs from "node:fs";
import { feature } from "topojson-client";

const TOLERANCE = 0.2, EARTH = 6371.0088, RAD = Math.PI / 180;
const topo = JSON.parse(fs.readFileSync("node_modules/world-atlas/countries-50m.json", "utf8"));
const world = feature(topo, topo.objects.countries).features;
const polysOf = (f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates);
const named = (name) => { const f = world.find((x) => x.properties.name === name); if (!f) throw new Error(`no shape ${name}`); return f; };

// the countries that occur, with their stated area; ISO codes come with the rows, Natural Earth's numbers from the small map's source
const rows = JSON.parse(fs.readFileSync("content/compare.json", "utf8")).filter((r) => r.kind === "area");
const need = new Map(rows.flatMap((r) => r.items.map((i) => [i.iso, i])));
const inside = ([px, py], r) => r.reduce((c, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax ? !c : c; }, false);

// borders as in scripts/world-shapes.mjs: Crimea belongs to Ukraine (UN resolution 68/262); Somaliland and the north of
// Cyprus are drawn separately by Natural Earth but belong to Somalia and Cyprus
const extra = { UA: [], SO: polysOf(named("Somaliland")), CY: polysOf(named("N. Cyprus")) };
const russia = polysOf(named("Russia"));
const crimea = russia.findIndex(([r]) => inside([34.3, 45.3], r));
if (crimea < 0) throw new Error("Crimea is not a part of Russia's shape any more – check the source");
extra.UA.push(...russia.splice(crimea, 1));
/** The part of a ring north of a latitude. Natural Earth draws Morocco with most of Western Sahara; its recognised border is 27°40′ N. */
const northOf = (r, lat) => r.flatMap((p, i) => {
  const q = r[(i + 1) % r.length], cut = [p[0] + ((q[0] - p[0]) * (lat - p[1])) / (q[1] - p[1] || 1), lat];
  return p[1] >= lat ? (q[1] >= lat ? [p] : [p, cut]) : q[1] >= lat ? [cut] : [];
});

const ringArea = (r) => r.reduce((s, [x1, y1], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x1 * y2 - x2 * y1; }, 0) / 2;
function project(lon0, lat0) {
  const s0 = Math.sin(lat0 * RAD), c0 = Math.cos(lat0 * RAD);
  return ([lon, lat]) => {
    const l = (lon - lon0) * RAD, s = Math.sin(lat * RAD), c = Math.cos(lat * RAD);
    const k = Math.sqrt(2 / (1 + s0 * s + c0 * c * Math.cos(l)));
    return [EARTH * k * c * Math.sin(l), -EARTH * k * (c0 * s - s0 * c * Math.cos(l))];
  };
}
/** Douglas-Peucker */
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], dist = len ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (dist > far) { far = dist; at = i; }
  }
  return far <= eps ? [a, b] : [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)];
}

const numeric = JSON.parse(fs.readFileSync("scripts/iso-numeric.json", "utf8"));
const out = {}, left = [];
for (const [iso, item] of need) {
  const f = world.find((x) => String(x.id).padStart(3, "0") === numeric[iso]);
  if (!f) { left.push(`${iso} (no shape)`); continue; }
  const polys = [...polysOf(f), ...(extra[iso] ?? [])].map((p) => (iso === "MA" ? p.map((r) => northOf(r, 27.667)) : p)).filter((p) => p[0].length > 3);
  // centre on the biggest part; its neighbours within reach stay, small far-away parts go
  const main = polys.map((p) => p[0]).sort((a, b) => b.length - a.length);
  const centre = (r) => {
    const v = r.reduce(([x, y, z], [lon, lat]) => [x + Math.cos(lat * RAD) * Math.cos(lon * RAD), y + Math.cos(lat * RAD) * Math.sin(lon * RAD), z + Math.sin(lat * RAD)], [0, 0, 0]);
    return [Math.atan2(v[1], v[0]) / RAD, Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD];
  };
  const first = project(...centre(main[0]));
  const flat = polys.map((p) => p.map((r) => r.map(first)));
  const size = flat.map((p) => p.reduce((s, r, i) => s + (i ? -1 : 1) * Math.abs(ringArea(r)), 0));
  const total = size.reduce((a, b) => a + b, 0), big = size.indexOf(Math.max(...size));
  const box = (r) => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))];
  const b0 = box(flat[big][0]), reach = size[big] < total * 0.6 ? 3000 : 0.6 * Math.max(b0[2] - b0[0], b0[3] - b0[1]); // a country of many islands keeps them all
  const keep = flat.filter((p, i) => {
    if (i === big) return true;
    const b = box(p[0]), away = Math.max(b0[0] - b[2], b[0] - b0[2], b0[1] - b[3], b[1] - b0[3], 0);
    return size[i] > total * 0.1 || (away < reach && size[i] > total * 0.0008);
  });
  const drawn = keep.reduce((s, p) => s + p.reduce((n, r, i) => n + (i ? -1 : 1) * Math.abs(ringArea(r)), 0), 0);
  if (Math.abs(drawn / item.value - 1) > TOLERANCE) { left.push(`${iso} (${item.de}: drawn ${Math.round(drawn)}, stated ${item.value})`); continue; }
  const all = keep.flat(2), x0 = Math.min(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1]));
  const w = Math.max(...all.map((p) => p[0])) - x0, h = Math.max(...all.map((p) => p[1])) - y0;
  const round = (v) => (Math.max(w, h) < 800 ? Math.round(v * 10) / 10 : Math.round(v));
  const d = keep.flatMap((p) => p.map((r) => {
    const half = r.length >> 1; // a closed ring is simplified in two halves
    const pts = [...simplify(r.slice(0, half + 1), Math.max(w, h) / 260).slice(0, -1), ...simplify(r.slice(half), Math.max(w, h) / 260).slice(0, -1)];
    return pts.length > 2 ? "M" + pts.map(([px, py]) => `${round(px - x0)},${round(py - y0)}`).join("L") + "Z" : "";
  })).join("");
  out[iso] = { w: Math.round(w), h: Math.round(h), a: Math.round(drawn), d };
}
fs.writeFileSync("public/map/outlines.json", JSON.stringify(out));
const whole = rows.filter((r) => r.items.every((i) => out[i.iso])).length;
console.log(`${Object.keys(out).length} outlines, ${(fs.statSync("public/map/outlines.json").size / 1024).toFixed(0)} KB; ${whole} of ${rows.length} comparisons fully outlined. Left out: ${left.join("; ") || "none"}`);
