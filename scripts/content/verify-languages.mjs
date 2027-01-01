// Checks the texts of the "Sprachreise" (content/languages/*.json) against Wiktionary and Wikipedia.
//   node scripts/content/verify-languages.mjs --words    every word: is the translation in the German Wiktionary, is the article right?
//   node scripts/content/verify-languages.mjs --extras   false friends and idioms of the advanced English lessons
//   node scripts/content/verify-languages.mjs --places   the fact about each place: quotes word for word in the article
//   node scripts/content/verify-languages.mjs --write    writes content/languages/stops.json from the batch with the places
// Add --cache <file.json> to keep the pages between runs. What Wiktionary does not confirm is listed, to be looked up by hand.
import fs from "node:fs";
import { politeFetch } from "../polite-fetch.mjs";
import { evidence, places, themes } from "../../content/_batches/2027-01-sprachreise-orte.mjs";

const read = (f) => JSON.parse(fs.readFileSync(`content/languages/${f}.json`, "utf8"));
const has = (flag) => process.argv.includes(flag);
const cacheFile = has("--cache") ? process.argv[process.argv.indexOf("--cache") + 1] : null;
const pages = cacheFile && fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, "utf8")) : {};
const keep = () => cacheFile && fs.writeFileSync(cacheFile, JSON.stringify(pages));

/** Loads the wikitext (Wiktionary) or the plain text (Wikipedia) of many pages, 50 (20) a request; null = no such page. */
async function load(wiki, titles, plain = false) {
  const todo = [...new Set(titles)].filter((t) => pages[`${wiki}|${t}`] === undefined), size = plain ? 1 : 50;
  for (let i = 0; i < todo.length; i += size) {
    const some = todo.slice(i, i + size), params = plain ? "prop=extracts&explaintext=1" : "prop=revisions&rvprop=content&rvslots=main";
    let more = "";
    do {
      const res = await politeFetch(`https://${wiki}.org/w/api.php?action=query&${params}&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(some.join("|"))}${more}`);
      if (!res.ok) throw new Error(`${wiki} answers ${res.status} – run it again later`);
      const j = await res.json(), from = Object.fromEntries([...(j.query?.normalized ?? []), ...(j.query?.redirects ?? [])].map((r) => [r.to, r.from]));
      for (const p of j.query?.pages ?? []) {
        const text = p.missing ? null : plain ? p.extract : p.revisions?.[0]?.slots?.main?.content;
        if (text === undefined) continue;
        for (let t = p.title; t; t = from[t]) { pages[`${wiki}|${t}`] = text; if (from[t] === t) break; }
      }
      more = j.continue ? Object.entries(j.continue).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join("") : "";
    } while (more);
    keep();
  }
  return (t) => pages[`${wiki}|${t}`] ?? null;
}
const DE = "de.wiktionary", EN = "en.wiktionary", WP = "de.wikipedia";
const flat = (s) => s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[¿?¡!.]/g, "").replace(/\s+/g, " ").trim();
const ARTICLE = { de: /^(der|die|das) /i, en: /^(the|an?|to) /i, es: /^(el|la|los|las) /i, fr: /^(les? |la |l['’])/i };
const bare = (s, l) => s.replace(ARTICLE[l], "");
/** The part of a German Wiktionary page about a word of one language. */
const section = (text, language) => (text ?? "").split(/^== /m).filter((s) => s.includes(`{{Sprache|${language}}}`)).join("\n");

if (has("--write")) {
  const stops = themes.map(([name, nameEn, about, aboutEn, lessons], i) => ({
    n: i + 1, name, nameEn, about, aboutEn, lessons,
    places: Object.fromEntries(["es", "fr", "en", "de"].map((l) => { const [city, cityEn, source, fact, factEn] = places[`${l}-${i + 1}`]; return [l, { city, ...(cityEn ? { cityEn } : {}), ...(fact ? { fact } : {}), ...(factEn ? { factEn } : {}), source }]; })),
  }));
  fs.writeFileSync("content/languages/stops.json", `[\n${stops.map((s) => "  " + JSON.stringify(s)).join(",\n")}\n]\n`);
  console.log(`${stops.length} stops written`);
}

if (has("--places")) {
  const norm = (s) => s.normalize("NFC").replace(/\u00ad/g, "").replace(/[„“”"«»]/g, '"').replace(/[‚‘’']/g, "'").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();
  const get = await load(WP, Object.values(evidence).flat().map((q) => q.split("|")[1]), true);
  let bad = 0;
  for (const [id, [city, , source, fact, factEn]] of Object.entries(places)) {
    const quotes = evidence[id] ?? [], problems = [];
    const lang = id.split("-")[0];
    if (lang !== "de" && !fact) problems.push("no German text");
    if (lang !== "en" && !factEn) problems.push("no English text");
    for (const x of [fact, factEn]) if (x.length > 165) problems.push(`${x.length} characters: ${x}`);
    if (!quotes.some((q) => q.split("|")[1] === source)) problems.push("no quote from the source");
    for (const q of quotes) {
      const [, title, ...rest] = q.split("|"), text = get(title);
      if (text === null) problems.push(`no article ${title}`);
      else if (!norm(text).includes(norm(rest.join("|")))) problems.push(`not in ${title}: ${rest.join("|")}`);
    }
    const quoted = quotes.join(" ").replace(/[.,\s]/g, "");
    for (const n of `${fact} ${factEn}`.match(/\d[\d.,]*\d|\d\d+/g) ?? []) if (!quoted.includes(n.replace(/[.,]/g, "")) && n.replace(/[.,]/g, "") !== "2000") problems.push(`number ${n} is not quoted`);
    if (problems.length) { bad++; console.log(`FAIL ${id} ${city}\n  - ${problems.join("\n  - ")}`); }
  }
  console.log(`${Object.keys(places).length - bad} of ${Object.keys(places).length} places confirmed.`);
}

/** Translations of a German word on its page: language → { form → gender } */
function translations(text) {
  const out = { en: {}, es: {}, fr: {} };
  for (const m of section(text, "Deutsch").matchAll(/\{\{Ü[xt]*\|(en|es|fr)\|([^|}]+)(?:\|[^}]*)?\}\}((?:[^{\n;,*]|\{\{[mfnpu]{1,2}\}\})*)/g)) {
    const form = flat(m[2].replace(/\[\[|\]\]/g, "")), gender = [...m[3].matchAll(/\{\{([mfnpu]{1,2})\}\}/g)].map((g) => g[1]).join("");
    out[m[1]][form] = `${out[m[1]][form] ?? ""}${gender}`;
  }
  return out;
}

if (has("--words")) {
  const words = read("words"), titleOf = (f) => bare(f, "de").replace(/[?]/g, "");
  const get = await load(DE, words.flatMap((w) => w.de.map(titleOf)));
  const open = [], extra = [], gender = [];
  let sure = 0;
  for (const w of words) {
    const all = { en: {}, es: {}, fr: {} };
    for (const f of w.de) { const t = translations(get(titleOf(f))); for (const l of ["en", "es", "fr"]) for (const [k, g] of Object.entries(t[l])) all[l][k] = `${all[l][k] ?? ""}${g}`; }
    // the German article
    for (const f of w.de) {
      const a = f.match(ARTICLE.de)?.[1].toLowerCase(), g = section(get(titleOf(f)), "Deutsch").match(/\{\{Wortart\|Substantiv\|Deutsch\}\}[^\n]*?\{\{([mfn]+)\}\}/)?.[1];
      if (a && g && !g.includes({ der: "m", die: "f", das: "n" }[a])) gender.push(`${w.id}: ${f} – Wiktionary: ${g}`);
    }
    for (const l of ["en", "es", "fr"]) w[l].forEach((f, i) => {
      const key = flat(bare(f, l)), found = Object.keys(all[l]).find((k) => k === key || k === flat(f) || flat(bare(k, l)) === key);
      if (!found) (i ? extra : open).push(`${w.id} (${w.de[0]}): ${l} ${f}${i ? "" : `   [${Object.keys(all[l]).slice(0, 6).join(", ")}]`}`);
      else {
        sure += i ? 0 : 1;
        const a = f.match(ARTICLE[l])?.[1]?.trim().toLowerCase(), g = all[l][found], need = { el: "m", la: "f", le: "m" }[a];
        if (l !== "en" && need && g && !g.includes(need)) gender.push(`${w.id}: ${l} ${f} – Wiktionary: ${g}`);
      }
    });
  }
  // the other way round: what the page of the foreign word says it means in German; feminine forms: what they are a form of
  const LANGUAGE = { en: "Englisch", es: "Spanisch", fr: "Französisch" };
  const parse = (x) => { const [id, rest] = [x.slice(0, x.indexOf(" (")), x.slice(x.indexOf("): ") + 3).split("   [")[0]]; return { x, w: words.find((w) => w.id === id), l: rest.slice(0, 2), form: bare(rest.slice(3), rest.slice(0, 2)).replace(/[¿?¡!]/g, "").trim() }; };
  const list = [...open, ...extra].map(parse), back = await load(DE, list.map((e) => e.form));
  const unsure = list.filter((e) => {
    const text = section(back(e.form), LANGUAGE[e.l]), stem = text.match(/Grundformverweis[^|]*\|([^|}]+)/)?.[1];
    return !(text && (e.w.de.some((d) => text.includes(bare(d, "de").replace(/[?]/g, ""))) || (stem && e.w[e.l].some((g) => flat(bare(g, e.l)) === flat(stem)))));
  });
  console.log(`${sure} of ${words.length * 3} first forms confirmed by the page of the German word, ${open.length + extra.length - unsure.length} of the other ${open.length + extra.length} forms by the page of the foreign word.`);
  console.log(`\nto look up by hand (${unsure.length}):\n${unsure.map((e) => `${open.includes(e.x) ? "FIRST FORM " : ""}${e.x}`).join("\n")}\n\narticles to look at (${gender.length}):\n${gender.join("\n")}`);
}

if (has("--extras")) {
  const friends = read("friends"), idioms = read("idioms");
  const word = (s) => bare(s, "en"), de = (s) => bare(s, "de");
  const get = await load(DE, friends.flatMap((f) => [word(f.en), ...f.means.map(de), de(f.trap)]));
  for (const f of friends) {
    const english = section(get(word(f.en)), "Englisch"), trap = translations(get(de(f.trap))).en;
    const back = f.means.filter((m) => Object.keys(translations(get(de(m))).en).some((k) => flat(word(k)) === flat(word(f.en))));
    const means = f.means.filter((m) => english.includes(de(m)));
    const right = f.right.filter((r) => Object.keys(trap).some((k) => flat(word(k)) === flat(word(r))));
    console.log(`${means.length || back.length ? "ok  " : "OPEN"} ${f.en} = ${f.means.join(", ")}  (${[...new Set([...means, ...back])].join(", ") || "–"})   ${right.length ? "ok  " : "OPEN"} ${f.trap} = ${f.right.join(", ")}  (${right.join(", ") || Object.keys(trap).join(", ") || "–"})`);
  }
  // the page of each idiom in the English Wiktionary; its meaning is printed next to ours, to be compared by reading
  const TITLE = {
    "id-rain": "rain cats and dogs", "id-moon": "once in a blue moon", "id-teacup": "storm in a teacup", "id-cloud": "on cloud nine", "id-bird": "the early bird catches the worm", "id-leaf": "turn over a new leaf",
    "id-bag": "let the cat out of the bag", "id-birds": "kill two birds with one stone", "id-butterflies": "have butterflies in one's stomach", "id-pigs": "when pigs fly", "id-curiosity": "curiosity killed the cat", "id-horses": "hold one's horses",
    "id-cake": "piece of cake", "id-tea": "someone's cup of tea", "id-beans": "spill the beans", "id-apple": "apple of someone's eye", "id-plate": "have a lot on one's plate", "id-salt": "take with a pinch of salt",
    "id-leg": "break a leg", "id-ears": "all ears", "id-nail": "hit the nail on the head", "id-arm": "cost an arm and a leg", "id-sack": "hit the sack", "id-perfect": "practice makes perfect",
  };
  const page = await load(EN, Object.values(TITLE));
  for (const i of idioms) console.log(`\n${i.id}: ${i.en.replace(/[[\]]/g, "")} = ${i.means}\n   ${(page(TITLE[i.id]) ?? "").match(/^# .+$/gm)?.slice(0, 3).join("\n   ").slice(0, 420) ?? `no page „${TITLE[i.id]}“`}`);
}
