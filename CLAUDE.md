@AGENTS.md

# Wunder – Regeln für Claude

Lern-App: Next.js (statischer Export), React, Tailwind, Supabase. Mit den Menschen Deutsch sprechen, kurz und ohne Fachjargon; Code-Kommentare Englisch, App-Texte Deutsch und Englisch. Ablauf und Einrichtung: `docs/MITMACHEN.md`. Technik: `docs/BACKEND.md` (groß – gezielt suchen). Aktueller Stand: `docs/STAND.md`.

## Umgebungen

| | Test | Live |
|---|---|---|
| Zweig | `test` | `main` |
| Seite | https://wunder-test.vercel.app | https://wunder-one.vercel.app |
| Datenbank | `wunder-test`, nur Testkonten, holt sich Neues selbst aus `test` | `wunder`, echte Lernende |

- Gearbeitet wird in einem eigenen Zweig ab `origin/test`, danach Pull Request **nach `test`**. Erst dort ausprobieren, dann live.
- Nach `main` kommt etwas nur, wenn der Eigentümer des Repositorys es freigibt. Arbeitest du für jemand anderen: nie nach `main` oder `umbau` pushen.
- `umbau` gehört den täglichen Inhaltsroutinen des Eigentümers und ist immer gleich `main`. Die Routinen folgen ihren eigenen Anweisungen und stellen Inhalte direkt live.
- Nie mit der Live-Datenbank ausprobieren und dort nie Nutzerdaten ändern oder löschen. `npm run dev` nutzt die Testdatenbank, `npm run dev:demo` gar keine.

## Vor jedem Pull Request

- `npm run typecheck`, `npm test`, bei Inhalten `npm run content:check`; passende Browser-Tests aus `e2e/` (Projekte `phone` und `desktop`).
- Ehrlich sagen, was geprüft wurde und was nicht.
- Neue Datenbankänderung = neue Datei `supabase/migrations/<JJJJMMTThhmmss>_<name>.sql`; bereits übernommene Dateien nie ändern. Row Level Security bleibt an, Antworten bleiben für Nutzer unlesbar.

## Nie

- Geheime Schlüssel, Passwörter, private Namen oder E-Mail-Adressen ins Repository: es ist **öffentlich**. Im Browser-Code nur der Publishable Key.
- Dateien mit Lösungen (`content/gen/`) unter `public/` ablegen.
- Fremde Bilder, Töne oder Texte ohne klare Lizenz, Markennamen, Liedtexte; keine Gesundheits-, Ernährungs- oder Anlagetipps.
- Erfundene Quellen, Messwerte oder Testergebnisse. Jede Tatsache braucht eine Quelle; neue Inhalte tragen den Status `ai_checked`.
- Kostenpflichtige Dienste einrichten oder mehr Daten über Nutzer sammeln, ohne den Eigentümer zu fragen.

## Gut zu wissen

- Übersetzungen: der deutsche Text ist der Schlüssel, Englisch steht in `lib/locales/en.json` (neue Einträge ans Ende).
- Inhalte nie direkt in `supabase/seed/` ändern, sondern in `content/` und dann `node scripts/content/import.mjs --update`.
- Wikipedia höchstens 10 Anfragen je Minute (`scripts/polite-fetch.mjs`).
- Nur gezielt `git add <Datei>`; kein Force-Push auf `test`, `umbau` oder `main`.
