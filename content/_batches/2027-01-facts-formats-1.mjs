// Content batch (01.01.2027): new card formats – surprising truths and counting figures.
// Figures repeat a number already in the checked fact text. Apply after 2027-01-facts-1:
//   node scripts/content/verify-evidence.mjs content/_batches/2027-01-facts-formats-1.mjs && node scripts/content/annotate-facts.mjs content/_batches/2027-01-facts-formats-1.mjs

export const annotations = {
  "f-kanaren-hunde": { quiz: "truth" },
  "f-testaccio": { quiz: "truth" },
  "f-diolkos": { quiz: "truth" },
  "f-plattenmuenze": { quiz: "truth", figure: { value: 19.75, digits: 2, suffix: " kg" }, figureSuffixEn: " kg" },
  "f-salar-uyuni": { figure: { value: 10582, suffix: " km²" }, figureSuffixEn: " km²" },
};

export const evidence = {};

export const facts = [];
