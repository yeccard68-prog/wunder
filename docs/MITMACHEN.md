# Mitmachen: einrichten, ausprobieren, live stellen

Für alle, die mit Claude Code an der App arbeiten. Die Regeln für Claude selbst stehen in [CLAUDE.md](../CLAUDE.md).

## So hängt alles zusammen

| | Auf deinem Rechner | Testumgebung | Live |
|---|---|---|---|
| Wozu | bauen | gemeinsam ausprobieren | für alle Nutzer |
| Zweig auf GitHub | dein eigener | `test` | `main` |
| Adresse | http://localhost:3000 | https://wunder-test.vercel.app | https://wunder-one.vercel.app |
| Datenbank | Testdatenbank | Testdatenbank | echte Daten |
| Wer darf ändern | du | alle Mitarbeitenden | nur mit Freigabe des Eigentümers |

Rechner und Testseite zeigen neben dem Namen ein kleines „Test“. Fehlt es, bist du in der echten App. Was live geht, kommt automatisch auch nach `test`.

## Einmal einrichten

1. Einladung auf GitHub annehmen.
2. Claude-Abo ab Pro und die [Claude-App](https://claude.ai/download) (Code-Bereich).
3. [Git](https://git-scm.com/downloads), [Node.js](https://nodejs.org) ab Version 22 und die [GitHub CLI](https://cli.github.com) installieren.
4. In Claude Code einen leeren Ordner öffnen, **nicht** in OneDrive oder iCloud, und einfügen:

> Ich arbeite an der Lern-App Wunder mit und bin auf GitHub als Mitarbeiter eingeladen. Lade https://github.com/yeccard68-prog/wunder in diesen Ordner, wechsle auf den Zweig `test` und lies CLAUDE.md und docs/MITMACHEN.md. Prüfe, ob Git, Node.js und die GitHub CLI bereit sind, und hilf mir beim Anmelden. Stelle als Commit-Adresse meine noreply-Adresse von GitHub ein. Installiere dann die Pakete, starte die App mit `npm run dev` und zeig sie mir. Ändere noch nichts.

Mehr Zugänge braucht es nicht: kein Supabase, kein Vercel, keine Schlüssel.

## Eine Änderung machen

1. Claude sagen, was du möchtest. Claude legt einen eigenen Zweig ab `test` an, baut und prüft.
2. Auf dem eigenen Rechner ansehen.
3. „Mach einen Pull Request nach `test`.“ GitHub prüft alles noch einmal, das dauert etwa 15 Minuten.
4. Ist die Prüfung grün: zusammenführen. Nach wenigen Minuten ist es auf der Testseite. Neue Datenbankdateien und Inhalte holt sich die Testdatenbank alle fünf Minuten selbst; `npm run test-db` zeigt den Stand und Fehler.
5. Auf der Testseite ausprobieren, am besten am Handy. Dann dem Eigentümer Bescheid geben oder einen Pull Request von `test` nach `main` öffnen.

Sprecht euch ab, wer gerade woran arbeitet, und haltet Änderungen klein.

## Live stellen (nur der Eigentümer, mit seinem Claude)

Auftrag: „Stell den Stand von `test` live.“ Claude geht so vor:

1. `git fetch`; `git log origin/main..origin/test` lesen und dem Eigentümer zusammenfassen. Enthält `test` nicht alles aus `main`, zuerst `main` nach `test` holen und dort neu prüfen.
2. Prüfung von `test` auf GitHub grün, `npm run test-db` ohne Fehler, Testseite angesehen.
3. Neue Dateien in `supabase/migrations/` **zuerst** in der Live-Datenbank anwenden (nur ergänzen, nie Nutzerdaten anfassen), danach die Sicherheitsprüfung.
4. `git push origin origin/test:main origin/test:umbau`. Beide müssen mit: die täglichen Routinen arbeiten auf `umbau`. Nicht den Merge-Knopf auf GitHub benutzen, sonst laufen die Zweige auseinander.
5. Warten, bis die Seite live ist, dann neue Inhalte in die Live-Datenbank laden. Seiten prüfen und Ergebnis melden.

Zurück: den Commit mit `git revert` rückgängig machen und genauso live stellen.

## Wenn etwas hakt

- **Prüfung rot:** Claude den Link zum Pull Request geben: „Die Prüfung ist rot, finde und behebe den Fehler.“
- **Datenbankdatei scheitert in der Testumgebung:** `npm run test-db` nennt den Fehler. Eine gescheiterte Datei darf korrigiert werden, sie wird von selbst noch einmal versucht. Lief sie schon durch, braucht es eine neue Datei.
- **„Test follows live“ ist rot:** `main` und `test` widersprechen sich. Claude bitten, `origin/main` in einem eigenen Zweig mit `test` zusammenzuführen.
- **Testdatenbank antwortet nicht:** Supabase pausiert kostenlose Projekte, wenn sie länger ungenutzt sind. Der Eigentümer weckt sie im Dashboard.

## Einmalig für den Eigentümer: Live absichern

Ohne Regel kann jeder Mitarbeitende direkt nach `main` schreiben. GitHub → Settings → Rules → Rulesets → New ruleset → Import a ruleset → Datei `.github/rulesets/live.json` wählen. Vor „Create“ nachsehen, dass unter „Bypass list“ „Repository admin“ steht – sonst kommen die täglichen Routinen nicht mehr durch. Danach braucht `main` eine Freigabe und eine grüne Prüfung; der Eigentümer und seine Routinen sind ausgenommen.
