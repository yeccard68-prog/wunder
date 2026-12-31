// Wortsalat: put the letters of a word back in order, with a clue. The word lists (own ones, in both languages) and the rules
// as pure functions, apart from lib/games.ts because of the lists.
import { rng } from "./gamification";
import type { Level } from "./games";

type Entry = [word: string, clue: string];
/** Up to nine: 4–6 letters, up to twelve: 6–8, from 13: 8–10. */
export const WORDS: Record<"de" | "en", Record<Level, Entry[]>> = {
  de: {
    0: [
      ["SONNE", "Sie scheint am Tag."], ["REGEN", "Er fällt aus den Wolken."], ["SCHNEE", "Er ist weiß und kalt."], ["FISCH", "Er lebt im Wasser und hat Flossen."],
      ["VOGEL", "Er hat Federn und legt Eier."], ["KATZE", "Sie schnurrt."], ["HUND", "Er bellt."], ["BAUM", "Er hat einen Stamm und viele Äste."],
      ["APFEL", "Er wächst am Baum und ist rot oder grün."], ["WOLKE", "Sie zieht weiß oder grau über den Himmel."], ["INSEL", "Rundherum ist Wasser."], ["PFERD", "Es galoppiert und wiehert."],
      ["BIENE", "Sie macht Honig."], ["AMPEL", "Bei Rot bleibt man stehen."], ["WALD", "Hier stehen viele Bäume."], ["SCHIFF", "Es fährt über das Meer."],
      ["BRIEF", "Er kommt mit der Post."], ["TIGER", "Große Katze mit Streifen."], ["STERN", "Er leuchtet nachts am Himmel."], ["BROT", "Man backt es aus Mehl."],
    ],
    1: [
      ["VULKAN", "Ein Berg, der Lava spuckt."], ["PLANET", "Er kreist um einen Stern."], ["ÄQUATOR", "Er trennt Nord- und Südhalbkugel."], ["GITARRE", "Instrument, meist mit sechs Saiten."],
      ["ELEFANT", "Das größte Landtier der Erde."], ["NASHORN", "Dickhäuter mit Horn auf der Nase."], ["PINGUIN", "Vogel, der nicht fliegt, aber taucht."], ["PAPAGEI", "Bunter Vogel, der Wörter nachahmen kann."],
      ["QUADRAT", "Vier gleich lange Seiten, vier rechte Winkel."], ["KOMPASS", "Seine Nadel zeigt nach Norden."], ["DIAMANT", "Edelstein aus Kohlenstoff."], ["MAGNET", "Er zieht Eisen an."],
      ["THEATER", "Hier spielt man auf einer Bühne."], ["ZITRONE", "Gelb und sehr sauer."], ["RAKETE", "Sie bringt Satelliten ins All."], ["GEMÄLDE", "Ein Bild aus Farbe."],
      ["WÄHRUNG", "Der Yen ist die von Japan."], ["SCHACH", "Brettspiel mit König, Dame und Bauern."], ["KROKODIL", "Reptil mit kräftigem Kiefer."], ["TROMPETE", "Blechblasinstrument mit Ventilen."],
      ["KALENDER", "Er zeigt Monate, Wochen und Tage."], ["ALPHABET", "Es reicht von A bis Z."],
    ],
    2: [
      ["TELESKOP", "Damit sieht man ferne Sterne größer."], ["KOMPONIST", "Denkt sich Musik aus und schreibt sie auf."], ["PYRAMIDE", "Bauwerk, dessen Seiten oben spitz zusammenlaufen."], ["BIBLIOTHEK", "Hier kann man Bücher ausleihen."],
      ["BAROMETER", "Es misst den Luftdruck."], ["HALBINSEL", "Land, das fast ganz von Wasser umgeben ist."], ["GLETSCHER", "Eis, das langsam talwärts fließt."], ["MIKROSKOP", "Es macht winzige Dinge sichtbar."],
      ["ASTRONAUT", "Arbeitet schwerelos."], ["ELEKTRON", "Negativ geladenes Teilchen im Atom."], ["SAUERSTOFF", "Dieses Gas macht gut ein Fünftel der Luft aus."], ["ORCHESTER", "Viele Instrumente, meist mit Dirigent."],
      ["SINFONIE", "Großes Werk für Orchester, oft in vier Sätzen."], ["SKULPTUR", "Kunstwerk, um das man herumgehen kann."], ["ERDBEBEN", "Seismografen zeichnen es auf."], ["REGENWALD", "Hier leben Faultier und Tukan."],
      ["FLEDERMAUS", "Dieses Säugetier kann fliegen."], ["MARATHON", "Lauf über gut 42 Kilometer."], ["HORIZONT", "Dort scheinen sich Himmel und Erde zu berühren."], ["STRATEGIE", "Ein Plan, der ans Ziel führen soll."],
      ["INFLATION", "Preise steigen, Geld verliert an Wert."], ["PARLAMENT", "Hier beschließen Abgeordnete Gesetze."], ["DEMOKRATIE", "Staatsform, in der das Volk wählt."], ["REPUBLIK", "Ein Staat ohne König oder Königin."],
      ["METAPHER", "Sprachbild wie „Mauer des Schweigens“."], ["GRAMMATIK", "Sie regelt, wie man Sätze baut."], ["SPRICHWORT", "„Übung macht den Meister“ ist eins."], ["GLEICHUNG", "Links und rechts vom = steht dasselbe."],
      ["PRIMZAHL", "Nur durch 1 und sich selbst teilbar."], ["DIAGONALE", "Sie verbindet zwei gegenüberliegende Ecken."], ["PROZESSOR", "Er führt im Computer die Befehle aus."], ["GENERATOR", "Er macht aus Bewegung Strom."],
      ["SATELLIT", "Er umkreist einen Planeten."], ["FINSTERNIS", "Der Mond schiebt sich vor die Sonne."], ["LEUCHTTURM", "Er weist Schiffen nachts den Weg."], ["ARCHITEKT", "Entwirft Häuser."],
      ["KATHEDRALE", "Bischofskirche."], ["KARTOFFEL", "Knolle, die aus Südamerika nach Europa kam."], ["SCHOKOLADE", "Sie wird aus Kakaobohnen gemacht."], ["LABYRINTH", "Verschlungene Wege, in denen man sich leicht verirrt."],
      ["HAUPTSTADT", "Paris ist die von Frankreich."], ["KONTINENT", "Afrika ist einer, Grönland nicht."], ["WASSERFALL", "Hier stürzt ein Fluss in die Tiefe."], ["BERNSTEIN", "Harz aus uralten Wäldern."],
      ["ADJEKTIV", "„Schnell“ und „bunt“ sind welche."], ["FALLSCHIRM", "Er bremst den Sprung aus dem Flugzeug."],
    ],
  },
  en: {
    0: [
      ["HOUSE", "You live in it."], ["RAIN", "It falls from the clouds."], ["SNOW", "It is white and cold."], ["FISH", "It lives in water and has fins."],
      ["BIRD", "It has feathers and lays eggs."], ["TREE", "It has a trunk and many branches."], ["APPLE", "It grows on a tree and is red or green."], ["CLOUD", "It drifts across the sky, white or grey."],
      ["ISLAND", "There is water all around it."], ["HORSE", "It gallops and neighs."], ["HONEY", "Bees make it."], ["FOREST", "Many trees grow here."],
      ["SHIP", "It sails across the sea."], ["LETTER", "It comes in the post."], ["TIGER", "A big cat with stripes."], ["STAR", "It shines in the sky at night."],
      ["BREAD", "You bake it from flour."], ["CHEESE", "It is made from milk."], ["FROG", "It croaks and hops."], ["MOON", "It circles the Earth."],
    ],
    1: [
      ["VOLCANO", "A mountain that spits lava."], ["PLANET", "It travels around a star."], ["EQUATOR", "It divides north from south."], ["GUITAR", "An instrument, usually with six strings."],
      ["ELEPHANT", "The largest land animal on Earth."], ["PENGUIN", "A bird that cannot fly but dives."], ["PARROT", "A colourful bird that can copy words."], ["SQUARE", "Four equal sides, four right angles."],
      ["COMPASS", "Its needle points north."], ["DIAMOND", "A gem made of carbon."], ["MAGNET", "It attracts iron."], ["THEATRE", "Plays are performed here on a stage."],
      ["ORANGE", "A fruit and a colour."], ["ROCKET", "It carries satellites into space."], ["PAINTING", "A picture made with colours and a brush."], ["CURRENCY", "The yen is the one used in Japan."],
      ["TRUMPET", "A brass instrument with valves."], ["CALENDAR", "It shows months, weeks and days."], ["ALPHABET", "It runs from A to Z."], ["GLACIER", "Ice that slowly flows downhill."],
      ["KANGAROO", "It hops and carries its young in a pouch."], ["LIBRARY", "You can borrow books here."],
    ],
    2: [
      ["TELESCOPE", "It makes distant stars look bigger."], ["COMPOSER", "Thinks up music and writes it down."], ["DINOSAUR", "A reptile of the distant past."], ["BAROMETER", "It measures air pressure."],
      ["PENINSULA", "Land almost surrounded by water."], ["MICROSCOPE", "It makes tiny things visible."], ["ASTRONAUT", "Works without feeling any weight."], ["ELECTRON", "A particle with a negative charge."],
      ["ORCHESTRA", "Many instruments, usually with a conductor."], ["SYMPHONY", "A large work for orchestra, often in four movements."], ["SCULPTURE", "A work of art you can walk around."], ["EARTHQUAKE", "Seismographs record it."],
      ["RAINFOREST", "Home of the sloth and the toucan."], ["CROCODILE", "A reptile with powerful jaws."], ["BUTTERFLY", "It starts life as a caterpillar."], ["MARATHON", "A run of just over 42 kilometres."],
      ["SNOWFLAKE", "An ice crystal with six arms."], ["STRATEGY", "A plan meant to reach a goal."], ["INFLATION", "Prices rise and money loses value."], ["DEMOCRACY", "The people choose who governs."],
      ["REPUBLIC", "A state without a king or queen."], ["PARLIAMENT", "Laws are debated and passed here."], ["METAPHOR", "A figure of speech such as “a wall of silence”."], ["EQUATION", "Both sides of the = are worth the same."],
      ["DIAGONAL", "It joins two opposite corners."], ["PROCESSOR", "It carries out the commands in a computer."], ["GENERATOR", "It turns motion into electricity."], ["SATELLITE", "It orbits a planet."],
      ["LIGHTHOUSE", "It guides ships at night."], ["ARCHITECT", "Designs buildings."], ["CATHEDRAL", "The main church of a bishop."], ["CHOCOLATE", "It is made from cocoa beans."],
      ["LABYRINTH", "Winding paths in which you easily get lost."], ["CONTINENT", "Africa is one, Greenland is not."], ["WATERFALL", "A river drops into the depths here."], ["TRIANGLE", "Its angles add up to 180 degrees."],
      ["ADJECTIVE", "“Quick” and “colourful” are examples."], ["PARACHUTE", "It slows a jump from an aeroplane."], ["SUBMARINE", "It travels below the surface of the sea."], ["HEMISPHERE", "Half of the globe."],
      ["ISOTOPES", "Atoms of one element with different numbers of neutrons."], ["VOCABULARY", "All the words you know."],
    ],
  },
};

export const SALAD_WORDS = 5;
export const SALAD_PENALTY = 1000; // a wrong letter adds one second
export interface SaladTask {
  word: string;
  clue: string;
  tiles: string[]; // its letters, out of order
}
/** What shuffled letters must not spell by chance, in either language: all that the words of the lists could give (searched for). */
const UGLY = /NEG[ER]|ANUS|PENIS|ARS(CH|E)|HURE|SLUT|SHIT|PISS|RAPE|TITS|WANK|SPERM|FART|CRAP|KOT|MORD/;
/** Out of order: more than half of the letters lie where they don't belong. */
export function scramble(word: string, r: () => number): string[] {
  for (;;) {
    const a = [...word];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (a.filter((c, i) => c !== word[i]).length > word.length / 2 && !UGLY.test(a.join(""))) return a;
  }
}
/** Five different words with a clue each, the short ones first. */
export function saladTasks(level: Level, seed: string, locale: string): SaladTask[] {
  const r = rng(`salat-${seed}`), list = [...WORDS[locale === "de" ? "de" : "en"][level]];
  const picked = Array.from({ length: SALAD_WORDS }, () => list.splice(Math.floor(r() * list.length), 1)[0]);
  return picked.sort((a, b) => a[0].length - b[0].length).map(([word, clue]) => ({ word, clue, tiles: scramble(word, r) }));
}
