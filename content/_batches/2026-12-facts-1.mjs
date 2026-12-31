// Content batch (31.12.2026): 5 facts for the thinnest topics (music, art, culture), routine format:
// every claim has a word-for-word quote from the linked article, checked by scripts/content/verify-evidence.mjs.
//   node scripts/content/verify-evidence.mjs content/_batches/2026-12-facts-1.mjs && node content/_batches/2026-12-facts-1.mjs
import { pathToFileURL } from "node:url";
import { mergeFacts, wiki } from "../../scripts/content/merge-facts.mjs";

export const TODAY = "2026-12-31";
export const verification = "ai_checked";

export const facts = [
  ["f-solmisation", "language", "music", [wiki("Solmisation")], "Das „Do“ in „Do-Re-Mi“ hieß ursprünglich „Ut“.", "Guido von Arezzo (geboren etwa 992) ordnete sechs Tonstufen sechs Silben zu: ut, re, mi, fa, sol, la. Er nahm sie aus einem lateinischen Johannes-Hymnus. Später kam eine siebte Silbe dazu, und „do“ ersetzte das unsangliche „ut“.", "The “do” in “do-re-mi” was originally called “ut”.", "Guido of Arezzo (born around 992) assigned six syllables to six steps of the scale: ut, re, mi, fa, sol, la. He took them from a Latin hymn to John. Later a seventh syllable was added, and “do” replaced the unsingable “ut”."],
  ["f-bayeux-komet", "history", "art", [wiki("Teppich_von_Bayeux")], "Der Teppich von Bayeux ist rund 68 Meter lang – und zeigt den Halleyschen Kometen.", "Die Stickarbeit entstand in der zweiten Hälfte des 11. Jahrhunderts und erzählt in 58 Einzelszenen die Eroberung Englands. Sie enthält die erste bekannte bildliche Darstellung des Halleyschen Kometen. 2007 wurde sie ins UNESCO-Weltdokumentenerbe aufgenommen.", "The Bayeux Tapestry is about 68 metres long – and shows Halley's Comet.", "The embroidery was made in the second half of the 11th century and tells the conquest of England in 58 scenes. It contains the first known picture of Halley's Comet. In 2007 it was added to UNESCO's Memory of the World."],
  ["f-orgel-dichte", "culture", "music", [wiki("Orgel")], "Deutschland hat rund 50.000 Orgeln – so viele Pfeifenorgeln auf seine Fläche wie kein anderes Land.", "Nach Fläche und Einwohnerzahl ist die Dichte weltweit am höchsten. Bekannt sind Orgeln übrigens schon seit der Antike.", "Germany has around 50,000 organs – the highest density of pipe organs of any country.", "Measured by area and population, the density is the highest in the world. Organs, by the way, have been known since antiquity."],
  ["f-didgeridoo", "history", "music", [wiki("Didgeridoo")], "Die ältesten bekannten Hinweise auf das Didgeridoo sind etwa 2500 bis 3500 Jahre alte Felsmalereien.", "Man geht heute davon aus, dass das Instrument zunächst nur im äußersten Norden Australiens gespielt wurde, in Arnhemland.", "The oldest known evidence of the didgeridoo is rock paintings about 2,500 to 3,500 years old.", "Today it is thought that the instrument was at first played only in the far north of Australia, in Arnhem Land."],
  ["f-kuckucksuhr", "curious", "culture", [wiki("Kuckucksuhr")], "Das Gehäuse einer Kuckucksuhr ist meist einem Bahnwärterhäuschen nachempfunden.", "Diese Grundform mit Schrägdach hat sich seit der Mitte des 19. Jahrhunderts durchgesetzt. Gefertigt werden Kuckucksuhren traditionell vor allem im Schwarzwald.", "The case of a cuckoo clock is usually modelled on a railway guard's hut.", "This basic shape with a sloping roof has been the norm since the mid-19th century. Cuckoo clocks are traditionally made mainly in the Black Forest."],
];

export const evidence = {
  "f-solmisation": ["de|Solmisation|Guido von Arezzo (geboren etwa 992), der den sechs Tonstufen des mittelalterlichen Hexachordes sechs Tonsilben zuordnete: ut, re, mi, fa, sol und la", "de|Solmisation|Guido hatte die Tonsilben aus dem lateinischen Johannes-Hymnus gewonnen", "de|Solmisation|über sieben Silben für die sieben Stufen der diatonischen Leiter zu verfügen", "de|Solmisation|begann die Silbe do, an die Stelle des unsanglichen ut zu treten"],
  "f-bayeux-komet": ["de|Teppich_von_Bayeux|auf 68 Metern in 58 Einzelszenen dargestellte Eroberung Englands", "de|Teppich_von_Bayeux|in der zweiten Hälfte des 11. Jahrhunderts entstandene Stickarbeit", "de|Teppich_von_Bayeux|die erste bekannte bildliche Darstellung des Halleyschen Kometen", "de|Teppich_von_Bayeux|2007 wurde der Teppich in das UNESCO-Weltdokumentenerbe aufgenommen"],
  "f-orgel-dichte": ["de|Orgel|Deutschland weist mit rund 50.000 Orgeln weltweit die höchste Dichte an Pfeifenorgeln bezogen auf Fläche und Einwohnerzahl auf", "de|Orgel|Orgeln sind seit der Antike bekannt"],
  "f-didgeridoo": ["de|Didgeridoo|Die ersten derzeit bekannten Hinweise für das Vorkommen des Didgeridoos sind ungefähr 2500–3500 Jahre alte Felsmalereien", "de|Didgeridoo|dass dieses Instrument zunächst nur im äußersten Norden von Australien, in Arnhemland, gespielt wurde"],
  "f-kuckucksuhr": ["de|Kuckucksuhr|Die Grundform des Gehäuses ist seit Mitte des 19. Jahrhunderts meist einem Bahnwärterhäuschen mit Schrägdach nachempfunden", "de|Kuckucksuhr|Sie werden traditionell vor allem im Schwarzwald gefertigt"],
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) mergeFacts(facts, { today: TODAY, verification });
