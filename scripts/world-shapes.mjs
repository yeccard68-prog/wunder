// The country shapes of the small world map (public/map/world.json), drawn from Natural Earth (public domain) via the
// world-atlas package, 1:110m. Used by scripts/build-map.mjs.
import fs from "node:fs";
import { feature } from "topojson-client";

export const W = 1000, TOP = 84, BOTTOM = -58; // equirectangular, without Antarctica
export const H = Math.round((W * (TOP - BOTTOM)) / 360);
export const x = (lon) => Math.round(((lon + 180) / 360) * W * 10) / 10;
export const y = (lat) => Math.round(((TOP - lat) / (TOP - BOTTOM)) * H * 10) / 10;

const topo = JSON.parse(fs.readFileSync("node_modules/world-atlas/countries-110m.json", "utf8"));
const world = feature(topo, topo.objects.countries);

// What Wikidata doesn't list as a sovereign state, or not under this number – without them the map had holes that looked like
// sea (Denmark!). They are drawn, but the map quiz does not ask for them. Kosovo has no official code (XK is in general use).
const ALSO = { 208: "DK", 304: "GL", 732: "EH", 630: "PR", 540: "NC", 238: "FK", 260: "TF", Kosovo: "XK", Somaliland: "SO", "N. Cyprus": "CY" };
// Natural Earth draws who controls a place, not whose it is: Crimea belongs to Ukraine (UN resolution 68/262).
const polygons = (name) => world.features.find((f) => f.properties.name === name).geometry.coordinates;
const hit = ([px, py], r) => r.reduce((c, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax ? !c : c; }, false);
{
  const at = polygons("Russia").findIndex(([r]) => hit([34.3, 45.3], r)), ukraine = world.features.find((f) => f.properties.name === "Ukraine");
  if (at < 0) throw new Error("Crimea is not a part of Russia's shape any more – check the source");
  const [crimea] = polygons("Russia").splice(at, 1);
  ukraine.geometry = { type: "MultiPolygon", coordinates: [...(ukraine.geometry.type === "Polygon" ? [ukraine.geometry.coordinates] : ukraine.geometry.coordinates), crimea] };
}

const ring = (pts) => {
  let d = "", last = "";
  pts.forEach(([lon, lat], i) => {
    const p = `${x(lon)},${y(Math.max(BOTTOM, lat))}`;
    if (p === last) return;
    d += (i ? "L" : "M") + p;
    last = p;
  });
  return d + "Z";
};
/** The shapes by country; `codeOf` gives the ISO code for a number, for the countries Wikidata lists as sovereign states. */
export function draw(codeOf) {
  const paths = {}, wrap = {}, states = new Set();
  for (const f of world.features) {
    const state = codeOf(String(f.id).padStart(3, "0")), iso = state ?? ALSO[f.id ?? f.properties.name];
    if (!iso) continue; // Antarctica
    if (state) states.add(iso);
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    // A ring that crosses the date line (Russia's mainland, a Fiji island) would draw a stripe across the map: it is made
    // continuous past ±180° and drawn twice – on the country's own side, running past the map edge, and as a copy past the
    // other edge (`wrap`, drawn but not used to frame the zoomed view). The map frame cuts both.
    // (Until 29.10.2026 such rings were left out – Russia showed only a few islands.)
    const all = polys.flat(2);
    const east = all.reduce((s, [lon]) => s + lon, 0) / all.length > 0;
    const own = [], copy = [];
    for (const r of polys.flat()) {
      if (!r.some(([lon], i) => i && Math.abs(lon - r[i - 1][0]) > 180)) { own.push(ring(r)); continue; }
      let shift = 0;
      const flat = r.map(([lon, lat], i) => {
        if (i && Math.abs(lon - r[i - 1][0]) > 180) shift += r[i - 1][0] > lon ? 360 : -360;
        return [lon + shift, lat];
      });
      const mean = flat.reduce((s, [lon]) => s + lon, 0) / flat.length;
      const side = flat.map(([lon, lat]) => [lon + (east === mean > 0 ? 0 : east ? 360 : -360), lat]);
      own.push(ring(side));
      copy.push(ring(side.map(([lon, lat]) => [lon + (east ? -360 : 360), lat])));
    }
    paths[iso] = (paths[iso] ?? "") + own.join("");
    if (copy.length) wrap[iso] = copy.join("");
  }
  return { paths, wrap, states };
}
