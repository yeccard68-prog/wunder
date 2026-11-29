// Content batch (28.11.2026): new card formats for existing facts – truth quizzes (guess first, then the fact) and
// counting figures; each figure repeats a number already in the checked fact text. Check, then apply:
//   node scripts/content/verify-evidence.mjs content/_batches/2026-11-facts-formats-10.mjs && node scripts/content/annotate-facts.mjs content/_batches/2026-11-facts-formats-10.mjs

export const annotations = {
  // truths: surprising, but true – the fact itself is shown first
  "f-krake-herzen": { quiz: "truth" },
  "f-faultier-algen": { quiz: "truth" },
  "f-baertierchen": { quiz: "truth" },
  "f-webcam-kaffee": { quiz: "truth" },
  // figures: the key number counts up
  "f-papier-mond": { quiz: "truth", figure: { value: 42, suffix: "-mal falten" }, figureSuffixEn: " folds" },
  "f-olympia-antike": { figure: { value: 2700, suffix: " Jahre" }, figureSuffixEn: " years" },
};

export const evidence = {};

export const facts = [];
