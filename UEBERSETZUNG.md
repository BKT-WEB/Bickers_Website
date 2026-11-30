# Automatische Übersetzung (DeepL)

Die Website erscheint unter `/de/`, `/en/`, `/es/` und `/fr/`. Deutsch ist die Ausgangssprache. Alle anderen Sprachen werden automatisch mit DeepL übersetzt. Jeder Text wird nur einmal übersetzt und dann in Cloudflare KV gespeichert.

## Einrichtung (einmalig)

1. **DeepL-Konto:** Unter deepl.com/pro-api „DeepL API Free“ anlegen und den API-Schlüssel kopieren. Er endet auf `:fx`.
2. **Schlüssel bei Cloudflare hinterlegen:** Cloudflare → Workers & Pages → `bickers-website` → Settings → Variables and Secrets → Add. Typ **Secret**, Name `DEEPL_API_KEY`, als Wert den Schlüssel eintragen.
3. **Bereitstellen:** `npx wrangler deploy` (bzw. wie bisher über GitHub). Der Speicher `UEBERSETZUNG` (KV) wird beim ersten Deploy automatisch angelegt.

## Wie es funktioniert

| Teil | Datei |
|---|---|
| Einstellungen (Sprachen, Ausschlüsse, Glossar, Medien, Monatslimit) | `worker/uebersetzung-einstellungen.js` |
| Sprach-Adressen, Weiterleitung, SEO-Angaben, DeepL-Anbindung | `worker/uebersetzung.js` |
| Übersetzung der Seite im Browser | `uebersetzung/client.js`, `uebersetzung/kern.js` |
| Sprachumschalter | `index.html` (Suche nach „Sprachumschalter“) |

- **Startadresse `/`:** Beim ersten Besuch wird anhand der Browsersprache auf `/en/`, `/es/` oder `/fr/` weitergeleitet. Andere Fremdsprachen landen auf Englisch, Deutsch bleibt auf `/`. Eine im Sprachumschalter gewählte Sprache wird ein Jahr lang gespeichert (Cookie `sprache`). Suchmaschinen werden nie umgeleitet.
- **SEO:** Jede Sprachversion bekommt `lang`, übersetzten Titel und Beschreibung, eigenes Canonical, `hreflang`-Verweise, übersetzte strukturierte Daten (Schema.org) und einen Eintrag in `/sitemap.xml`.
- **Formulare:** Die Auswahlwerte bleiben deutsch. Anfragen kommen also wie gewohnt an und werden richtig zugeordnet.
- **Kosten:** Erst- und Neuübersetzungen zählen gegen das DeepL-Kontingent. `monatsLimitZeichen` stoppt vorher (Standard 480.000 Zeichen, DeepL Free erlaubt 500.000).

## Seitenadressen

Jede Unterseite hat in jeder Sprache eine eigene, übersetzte Adresse, z. B. `/de/klebeplotter/gluejet/`, `/en/glue-plotters/gluejet/`, `/es/plotters-de-encolado/gluejet/`, `/fr/traceurs-d-encollage/gluejet/`. Die Adressen stehen in `uebersetzung/adressen.js`. Alte Links mit `#` (z. B. `/de/#gluejet`) und deutsche Adressen unter einer anderen Sprache werden automatisch auf die richtige Adresse umgeleitet. Sitemap, Canonical und hreflang nutzen diese Adressen.

## Texte von der Übersetzung ausschließen

- Begriffe: in `nichtUebersetzen` eintragen (z. B. Produktnamen).
- Bereiche: im HTML `translate="no"` oder `class="notranslate"` setzen, oder einen CSS-Selektor in `nichtUebersetzenBereiche` eintragen.
- Ganze Unterseiten: Namen (Teil nach `#`) in `nurDeutschSeiten` eintragen.

## Glossar

Unter `glossar` je Sprache: `"Deutscher Begriff": "Übersetzung"`. Das Glossar ist **verbindlich**: Ändert ihr es, prüft der Worker beim nächsten Aufruf alle gespeicherten Übersetzungen. Wenn ein Text den deutschen Begriff enthält, die Übersetzung aber nicht den Zielbegriff, wird er verworfen und automatisch neu übersetzt. Dasselbe gilt für Begriffe aus `nichtUebersetzen`. Das kostet nur die Zeichen dieser Texte.

Alle Sprachen teilen sich **ein** mehrsprachiges DeepL-Glossar, weil DeepL API Free nur wenige Glossare erlaubt. Der Worker legt es automatisch an und löscht alte Bickers-Glossare.

## Bilder und PDFs je Sprache

Unter `medien`, z. B. `"pdf/TAPEJET-DE.pdf": { alle: "pdf/TAPEJET-EN.pdf" }`. Gilt für alle Fremdsprachen, einzelne Sprachen können abweichen (`{ alle: "…", fr: "…" }`).

## Übersetzungen korrigieren

Feste Korrekturen stehen in `worker/uebersetzung-korrekturen.js` und haben immer Vorrang vor DeepL. Links steht der deutsche Text so, wie er gespeichert ist, rechts die Übersetzung. Platzhalter müssen erhalten bleiben:

- `<g0>…</g0>`: Link, Fettdruck oder Einheit (z. B. „€“ neben einem Eingabefeld)
- `<v0/>`: Bild oder Icon
- `<z0/>`: Zahl
- `&amp;`: das Zeichen &

## Automatische Nachbearbeitung

`worker/uebersetzung-bereinigen.js` korrigiert typische DeepL-Eigenheiten bei jeder Auslieferung:

- Leerzeichen neben Zahlen und Markennamen
- Groß- und Kleinschreibung am Satzanfang wie im Original
- zerteilte Links und Fettdrucke
- „Bickers’“ → „Bickers“ und „programme“ → „program“ (Englisch)
- „l'GLUEJET“ → „le GLUEJET“ (Französisch)
- Zahlenformat je Sprache: Englisch „3,000 mm / 2.0 m/s“, Französisch „3 000 mm / 2,0 m/s“, Spanisch wie Deutsch

## Wichtig für Änderungen an der Website

- Inhalte, die nie übersetzt werden sollen (Namen, Adressen, Telefonnummern), im HTML mit `translate="no"` markieren.
- Zahlen werden beim Übersetzen gesondert behandelt, damit z. B. der Rechner bei jeder Eingabe dieselbe Übersetzung nutzt.
