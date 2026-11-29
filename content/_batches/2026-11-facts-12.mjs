// Content batch (28.11.2026): 5 facts for thin topics (earth, technology, language), routine format:
// every claim has a word-for-word quote from the linked article, checked by scripts/content/verify-evidence.mjs.
//   node scripts/content/verify-evidence.mjs content/_batches/2026-11-facts-12.mjs && node content/_batches/2026-11-facts-12.mjs
import { pathToFileURL } from "node:url";
import { mergeFacts, wiki } from "../../scripts/content/merge-facts.mjs";

export const TODAY = "2026-11-28";
export const verification = "ai_checked";

export const facts = [
  ["f-gruenland", "nature", "earth", [wiki("Grönland")], "Grönland heißt wörtlich „Grünland“ – dabei ist das Innere der Insel von einem Eisschild bedeckt.", "Der Eisschild macht vier Fünftel der Landesfläche aus. Den Namen gab Erik der Rote dem Land im späten 10. Jahrhundert.", "Greenland literally means “Green Land” – yet the interior of the island is covered by an ice sheet.", "The ice sheet makes up four fifths of the country's area. Erik the Red gave the land its name in the late 10th century."],
  ["f-island-wald", "nature", "earth", [wiki("Island")], "Island war einmal viel grüner: Zur Zeit der Besiedlung waren etwa 20 % des Landes bewaldet.", "Es waren vor allem ausgedehnte Birkenwälder. Rodungen für Weideland, Brennholz und Holzkohle ließen sie verschwinden. Heute fällt Besuchern aus Mitteleuropa der Mangel an Wäldern auf.", "Iceland used to be much greener: when people settled there, about 20% of the land was forested.", "They were mainly extensive birch forests. Clearing for pasture, firewood and charcoal made them disappear. Today visitors from central Europe notice the lack of forests."],
  ["f-drais-schreibmaschine", "tech", "technology", [wiki("Karl_Drais")], "Der Erfinder Karl Drais baute 1825 eine „Schnellschreibmaschine“ mit nur vier mal vier Tasten.", "Drais tüftelte an vielen Dingen: 1833 entwarf er zum Beispiel einen „Holzsparherd“.", "The inventor Karl Drais built a “high-speed typewriter” with only four times four keys in 1825.", "Drais tinkered with many things: in 1833, for example, he designed a “wood-saving stove”."],
  ["f-kompass-sued", "tech", "technology", [wiki("Kompass")], "Auf chinesischen Kompassen ist nicht Norden, sondern Süden die Hauptrichtung.", "Seit dem 11. Jahrhundert nutzten Chinesen eine schwimmende, nasse Kompassnadel, die Südweiser hieß.", "On Chinese compasses the main direction is not north but south.", "Since the 11th century the Chinese used a floating, wet compass needle called the “south pointer”."],
  ["f-telefon-reis", "language", "technology", [wiki("Telefon")], "Das Wort „Telefon“ hat Philipp Reis geprägt.", "Es stammt aus dem Altgriechischen und setzt sich zusammen aus „fern“ und „Laut, Ton, Stimme“.", "The word “telephone” was coined by Philipp Reis.", "It comes from ancient Greek and combines “far” with “sound, tone, voice”."],
];

export const evidence = {
  "f-gruenland": ["de|Grönland|das wörtlich übersetzt „Grünland“ bedeutet", "de|Grönland|Das gesamte grönländische Inland ist von einem Eisschild bedeckt", "de|Grönland|Er macht vier Fünftel der Landesfläche aus", "de|Grönland|Erik der Rote hatte das Land bei seiner Ankunft in Südgrönland im späten 10. Jahrhundert so genannt"],
  "f-island-wald": ["de|Island|Noch zur Zeit der Landnahme waren etwa 20 % des Landes bewaldet", "de|Island|Hauptsächlich fand man ausgedehnte Birkenwälder vor", "de|Island|Durch Rodungen zur Weidelandgewinnung, für Brennholz und zur Holzköhlerei verschwanden diese Wälder", "de|Island|Auffallend für Mitteleuropäer ist der Mangel an Wäldern"],
  "f-drais-schreibmaschine": ["de|Karl_Drais|eine „Schnellschreibmaschine“ mit (nur) vier Mal vier Tasten (1825)", "de|Karl_Drais|ein „Holzsparherd“ (1833)"],
  "f-kompass-sued": ["de|Kompass|Tatsächlich ist auf dem chinesischen Kompass die Südrichtung als Hauptrichtung markiert", "de|Kompass|Die Chinesen benutzten seit dem 11. Jahrhundert n. Chr. eine schwimmende, nasse Kompassnadel, die Südweiser genannt wurde"],
  "f-telefon-reis": ["de|Telefon|Begriff geprägt von Philipp Reis", "de|Telefon|(von altgriechisch τῆλε tēle „fern“ und", "de|Telefon|„Laut, Ton, Stimme, Sprache“"],
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) mergeFacts(facts, { today: TODAY, verification });
