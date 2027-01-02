// Content batch (02.01.2027): card formats for the facts of 2027-01-facts-2.mjs – apply that batch first.
//   node scripts/content/verify-evidence.mjs content/_batches/2027-01-facts-formats-2.mjs && node scripts/content/annotate-facts.mjs content/_batches/2027-01-facts-formats-2.mjs

export const annotations = {
  // myth: the popular belief is shown first – it is false
  "f-glueckskeks-japan": { quiz: "myth", myth: "Glückskekse stammen ursprünglich aus China.", mythEn: "Fortune cookies originally come from China." },
  // truths: surprising, but true
  "f-pizza-hawaii-kanada": { quiz: "truth" },
  "f-frisbee-kuchenform": { quiz: "truth" },
  "f-volleyball-mintonette": { quiz: "truth" },
  // figures: the key number counts up
  "f-merkurtag": { quiz: "truth", figure: { value: 176, suffix: " Erdentage" }, figureSuffixEn: " Earth days" },
};

export const evidence = {
  "f-glueckskeks-japan": ["de|Glückskeks|Allerdings stammen die Glückskekse ursprünglich nicht aus China, sondern aus Japan"],
};

export const facts = [];
