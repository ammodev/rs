# RS-Trainer

Web-App zum Lernen für die Rettungssanitäterprüfung in Nordrhein-Westfalen.

- **Lernen** nach Thema oder gemischt, mit Auflösung und Erklärung direkt nach jeder Frage
- **Prüfung simulieren** mit 30 oder 40 Fragen aus frei gewählten Themen, auf Wunsch mit Zeitlimit
- **Fragetypen**: Single Choice, Multiple Choice, Freitext, Bilder beschriften
- **Wiederholung**: Falsches kommt sofort wieder, Gewusstes erst nach 1, 3, 7, 16, 35 und 90 Tagen
- **Kein Login**: Es genügt ein Name. Wer denselben Namen eingibt, sieht denselben Lernstand.

Die Themen folgen dem Rahmenlehrplan der RettAPrVO NRW. Der Prüfungsmodus „Wie in NRW“ hält sich an
§ 15: höchstens die Hälfte Auswahlfragen, davon ist jeweils nur eine Antwort richtig. Die Grenze von
60 % für „bestanden“ ist eine Annahme der App, die Verordnung verlangt nur die Note „ausreichend“.

Die Fragen sind selbst geschrieben und keine offiziellen Prüfungsfragen. Im Zweifel gelten die
Unterlagen deiner Schule und die Vorgaben (SAA/BPR) deines Rettungsdienstbereichs.

## Mit Coolify hosten

1. Neue Ressource aus diesem Git-Repository anlegen, Build Pack **Docker Compose**.
2. Beim Dienst `app` die Domain mit Port eintragen, zum Beispiel `https://rs.example.de:3000`.
   Der Port sagt Coolify nur, wohin es intern weiterleitet; erreichbar ist die App unter der normalen Adresse.
3. Für den MCP die Umgebungsvariable `MCP_TOKEN` setzen (`openssl rand -hex 32`). Ohne sie ist der MCP aus.
4. Deployen.

Datenbank und Lernstände liegen im Volume `daten` und überstehen neue Deployments. Wer lieber das
Build Pack **Dockerfile** nimmt, muss selbst einen dauerhaften Speicher auf `/daten` einbinden, sonst
sind die Lernstände nach jedem Deployment weg. Bitte nur eine Instanz betreiben, SQLite ist eine einzelne Datei.

## MCP: Fragen auswerten und nachlegen

```sh
claude mcp add --transport http rs-trainer https://rs.example.de/api/mcp --header "Authorization: Bearer <MCP_TOKEN>"
```

| Werkzeug | Zweck |
|---|---|
| `uebersicht` | Themen, Zahl der Fragen, Antworten und Meldungen |
| `auswertung` | Trefferquote je Frage, sortierbar nach schwierig, leicht, gemeldet, selbst korrigiert |
| `fragen_suchen`, `frage_lesen` | Fragen finden; Details mit Antwortverteilung |
| `fragen_anlegen`, `frage_aendern` | Neue Fragen, Korrekturen, aus dem Umlauf nehmen |
| `meldungen`, `meldungen_erledigen` | Hinweise aus „Frage melden“ |

Namen der Lernenden gibt der MCP nicht heraus. Neue Bildfragen brauchen eine Zeichnung und kommen deshalb über das Repository.

## Fragen im Repository

Der Grundkatalog liegt in `data/fragen/*.txt` und `data/bilder.json`, das Format beschreibt
[data/FORMAT.md](data/FORMAT.md). Bei jedem Start gleicht die App ihn mit der Datenbank ab. Was über den MCP
geändert wurde, bleibt dabei erhalten.

## Entwicklung

Next.js, Tailwind, shadcn/ui und das in Node eingebaute SQLite. Nötig sind Node ab 22.18 und pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:3000, Datenbank in var/rs.db
pnpm test
pnpm typecheck
```
