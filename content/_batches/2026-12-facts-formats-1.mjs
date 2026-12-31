// Content batch (31.12.2026): new card formats for existing facts – surprising truths and counting figures.
// Figures repeat a number already in the checked fact text. Check, then apply:
//   node scripts/content/verify-evidence.mjs content/_batches/2026-12-facts-formats-1.mjs && node scripts/content/annotate-facts.mjs content/_batches/2026-12-facts-formats-1.mjs

export const annotations = {
  "f-satie-vexations": { quiz: "truth", figure: { value: 840, suffix: " Mal" }, figureSuffixEn: " times" },
  "f-papua-sprachen": { figure: { value: 800, suffix: " Sprachen" }, figureSuffixEn: " languages" },
  "f-vangogh-werk": { figure: { value: 900, suffix: " Gemälde" }, figureSuffixEn: " paintings" },
  "f-gagarin-108": { figure: { value: 108, suffix: " Minuten" }, figureSuffixEn: " minutes" },
  "f-nachtwache-verkleinert": { quiz: "truth" },
  "f-olympia-1900": { quiz: "truth" },
};

export const evidence = {};

export const facts = [];
