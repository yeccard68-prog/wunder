// Builds what the two geography minigames need: the map of "Punktlandung", public/map/regions.json = { shapes: { ISO2: path },
// land: path }, and the list of countries for it and for "Flaggenparade", lib/game-countries.json.
// Shapes from Natural Earth (public domain) via the world-atlas package, 1:50m, thinned out: finer where the game looks
// closely (Europe, Central America), coarser elsewhere. Borders are thinned once per shared line, so neighbours still fit.
// Units: 1/50 degree, x from 180° West, y from 90° North; paths use relative steps to stay small.
//   node scripts/build-game-map.mjs
import fs from "node:fs";
import { feature, mergeArcs } from "topojson-client";

const topo = JSON.parse(fs.readFileSync("node_modules/world-atlas/countries-50m.json", "utf8"));
const { scale: [sx, sy], translate: [tx, ty] } = topo.transform;
const fine = (lon, lat) => (lon > -13 && lon < 46 && lat > 33 && lat < 72) || (lon > -119 && lon < -58 && lat > 4 && lat < 34);

/** Douglas–Peucker on one line; the ends stay. */
function thin(pts, tol) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const todo = [[0, pts.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(); let far = 0, at = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      const d = len ? Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
      if (d > far) { far = d; at = i; }
    }
    if (far > tol) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
topo.arcs = topo.arcs.map((arc) => {
  let x = 0, y = 0;
  const pts = arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]);
  return thin(pts, pts.some(([lon, lat]) => fine(lon, lat)) ? 0.05 : 0.16);
});
delete topo.transform; // the lines are in degrees now

// Natural Earth draws who controls a place, not whose it is: Crimea belongs to Ukraine (UN resolution 68/262), Northern Cyprus
// to Cyprus and Somaliland to Somalia.
const geo = topo.objects.countries.geometries, named = (name) => geo.find((g) => g.properties.name === name);
const inside = ([x, y], r) => r.reduce((hit, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
const join = (name, part) => { const g = named(name); Object.assign(g, mergeArcs(topo, [{ type: g.type, arcs: g.arcs }, part])); };
const russia = named("Russia"), at = feature(topo, russia).geometry.coordinates.findIndex((p) => inside([34.3, 45.3], p[0]));
if (at < 0) throw new Error("Crimea is not a part of Russia's shape any more – check the source");
join("Ukraine", { type: "Polygon", arcs: russia.arcs.splice(at, 1)[0] });
for (const [whole, part] of [["Cyprus", "N. Cyprus"], ["Somalia", "Somaliland"]]) {
  const g = named(part); join(whole, { type: g.type, arcs: g.arcs }); geo.splice(geo.indexOf(g), 1);
}

// Natural Earth's names → ISO code, by the names the app already uses, plus what is written differently there
const rows = JSON.parse(fs.readFileSync("content/gen/flags.json", "utf8")).map((q) => [q.countries[0], q.translations.en.options[q.correct_index]]);
const iso = new Map(rows.map(([i, n]) => [n, i]));
const OTHER = {
  "Solomon Is.": "SB", Micronesia: "FM", "Marshall Is.": "MH", "St. Vin. and Gren.": "VC", "St. Kitts and Nevis": "KN", Bahamas: "BS", "Antigua and Barb.": "AG", "Dominican Rep.": "DO",
  "Central African Rep.": "CF", eSwatini: "SZ", Netherlands: "NL", "United States of America": "US", China: "CN", Czechia: "CZ", Macedonia: "MK", "Bosnia and Herz.": "BA", Vatican: "VA", "S. Sudan": "SS",
  Congo: "CG", "Dem. Rep. Congo": "CD", "Eq. Guinea": "GQ", Gambia: "GM", "Côte d'Ivoire": "CI", "Cabo Verde": "CV", "São Tomé and Principe": "ST",
  "South Africa": "ZA", Bolivia: "BO", Switzerland: "CH", Oman: "OM", Denmark: "DK", Kosovo: "XK",
};
const U = 50, X = (lon) => Math.round((lon + 180) * U), Y = (lat) => Math.round((90 - lat) * U);
const area = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0)) / 2;
/** A ring as a path: absolute start, then relative steps ("m90 80l3-2 5 1z"). */
function ringPath(r) {
  let [px, py] = r[0], d = `M${px} ${py}l`, first = true;
  for (const [x, y] of r.slice(1)) {
    const dx = x - px, dy = y - py; if (!dx && !dy) continue;
    d += `${first || dx < 0 ? "" : " "}${dx}${dy < 0 ? "" : " "}${dy}`; first = false; [px, py] = [x, y];
  }
  return d + "z";
}
const shapes = {}, land = [], sizes = {}, boxes = {};
let points = 0;
for (const f of feature(topo, topo.objects.countries).features) {
  if (f.properties.name === "Antarctica") continue;
  const code = iso.get(f.properties.name) ?? OTHER[f.properties.name];
  const rings = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat().map((r) => {
    let shift = 0; // a ring across the date line runs on past the edge instead of jumping to the other side
    return r.map(([lon, lat], i) => { if (i && Math.abs(lon - r[i - 1][0]) > 180) shift += r[i - 1][0] > lon ? 360 : -360; return [X(lon + shift), Y(lat)]; });
  }).map((r) => r.filter(([x, y], i) => !i || x !== r[i - 1][0] || y !== r[i - 1][1])).filter((r) => r.length > 3);
  const big = Math.max(...rings.map(area)), kept = rings.filter((r) => area(r) >= Math.min(big, 40));
  points += kept.reduce((n, r) => n + r.length, 0);
  const d = kept.map(ringPath).join("");
  if (!d) continue; // too small for this scale
  if (!code) { land.push(d); continue; }
  const main = kept.reduce((a, b) => (area(b) > area(a) ? b : a));
  shapes[code] = d;
  sizes[code] = area(main);
  boxes[code] = [0, 1].map((k) => [Math.min(...main.map((p) => p[k])), Math.max(...main.map((p) => p[k]))]);
}
const missing = [...rows.map(([i]) => i), "ZA", "BO", "CH", "OM", "DK"].filter((i) => !shapes[i]);
const out = JSON.stringify({ shapes: Object.fromEntries(Object.entries(shapes).sort()), land: land.join("") });
fs.mkdirSync("public/map", { recursive: true });
fs.writeFileSync("public/map/regions.json", out);
console.log(`${Object.keys(shapes).length} countries, ${land.length} other shapes, ${points} points, ${(out.length / 1024).toFixed(0)} KB; without a shape: ${missing.join(" ") || "none"}`);

// ---------- the countries the two games ask ----------
// [ISO, German, English, flag picture, part of the world, how well known (1–3), map section or 0]
const SHORT = { NL: ["Niederlande", "Netherlands"], CN: ["China", "China"], FM: ["Mikronesien", "Micronesia"], NR: ["Nauru", "Nauru"], CZ: ["Tschechien", "Czechia"], GM: ["Gambia", "The Gambia"], BS: ["Bahamas", "The Bahamas"] };
const PART = { Q46: "E", Q15: "F", Q48: "A", Q49: "N", Q18: "S", Q55643: "O", Q538: "O" };
const DOTS = { SG: "A", LI: "E", BH: "A", TV: "O", TO: "O", WS: "O", PW: "O", NR: "O", FM: "O", MH: "O", KI: "O", VC: "N", LC: "N", KN: "N", GD: "N", AG: "N", DM: "N", MV: "A", AD: "E", MT: "E", MC: "E", VA: "E", SM: "E", BB: "N", KM: "F", CV: "F", MU: "F", ST: "F", SC: "F" };
const KNOWN = [
  "DE FR IT ES GB PT NL BE CH AT PL SE NO FI DK IE IS GR TR RU UA CZ HU HR US CA MX CU JM BR AR CL PE CO AU NZ CN JP IN KR TH VN SA IR EG ZA MA TN KE NG",
  "RO BG RS SK SI EE LV LT LU MT MC VA LI SM AD BY AL BA MK ME MD CY GE AM AZ KZ UZ MN ID MY SG PH PK AF BD NP LK MM KH LA KP IQ SY LB JO AE QA KW YE OM DZ LY SD ET SO GH SN CM CI ML NE TD CD TZ UG RW MG MZ NA ZW ZM AO BW UY PY BO EC VE PA CR GT HN NI DO HT BS TT FJ MV",
].map((s) => new Set(s.split(" ")));
const VIEWS = { E: [-11, 34, 42, 71.2], F: [-19, -36, 53, 38], A: [27, -11, 146, 55], S: [-83, -56, -33, 13.5], N: [-118, 6, -59, 33] }; // west, south, east, north – as in lib/games-world.ts
const MOVED = { KZ: "A", GE: "A", AM: "A", AZ: "A", RU: 0, US: 0, CA: 0 }; // where the section differs from the part of the world; 0 = too easy or cut off by the edge
const continent = JSON.parse(fs.readFileSync("lib/map-countries.json", "utf8"));
const pictures = JSON.parse(fs.readFileSync("content/gen/flags.json", "utf8")).map((q) => ({ iso: q.countries[0], de: q.options[q.correct_index], en: q.translations.en.options[q.correct_index], flag: q.id.slice("wd-flag-".length) }));
const extra = [["ZA", "Südafrika", "South Africa"], ["BO", "Bolivien", "Bolivia"], ["CH", "Schweiz", "Switzerland"], ["OM", "Oman", "Oman"], ["DK", "Dänemark", "Denmark"], ["XK", "Kosovo", "Kosovo"]].map(([i, de, en]) => ({ iso: i, de, en, flag: 0 }));
const biggest = (i) => sizes[i] ?? 0;
/** How much of a country's main part the square section shows, east to west or north to south, whichever is less (viewOf in lib/games-world.ts). */
function shown(iso, [w, s, e, n]) {
  const mid = (s + n) / 2, k = Math.cos((mid * Math.PI) / 180), size = Math.max((e - w) * U * k, (n - s) * U) * 1.02;
  const from = [((w + e) / 2 + 180) * U - size / 2 / k, (90 - mid) * U - size / 2], long = [size / k, size];
  return Math.min(...boxes[iso].map(([lo, hi], a) => (Math.min(hi, from[a] + long[a]) - Math.max(lo, from[a])) / (hi - lo)));
}
const rowsOut = [...pictures, ...extra].map((c) => {
  const part = PART[continent[c.iso]] ?? DOTS[c.iso] ?? { DK: "E", XK: "E" }[c.iso];
  if (!part) throw new Error(`${c.iso}: part of the world?`);
  const home = MOVED[c.iso] ?? (VIEWS[part] ? part : 0), v = VIEWS[home];
  // a finger must be able to find it: at least about two percent of the section's height across, and nearly all of it on the section
  const view = v && c.iso !== "XK" && Math.sqrt(biggest(c.iso)) >= 0.02 * (v[3] - v[1]) * U && shown(c.iso, v) > 0.85 ? home : 0;
  const [de, en] = SHORT[c.iso] ?? [c.de, c.en];
  return [c.iso, de, en, c.flag, part, KNOWN[0].has(c.iso) ? 1 : KNOWN[1].has(c.iso) ? 2 : 3, view];
}).sort((a, b) => (a[0] < b[0] ? -1 : 1));
fs.writeFileSync("lib/game-countries.json", `[\n${rowsOut.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);
for (const v of Object.keys(VIEWS)) console.log(v, [1, 2, 3].map((k) => rowsOut.filter((r) => r[6] === v && r[5] === k).map((r) => r[0]).join(" ")).join(" | "));
console.log("not on the map game:", rowsOut.filter((r) => !r[6]).map((r) => r[0]).join(" "));
