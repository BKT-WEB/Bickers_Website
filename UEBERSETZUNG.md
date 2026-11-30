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

## Texte von der Übersetzung ausschließen

- Begriffe: in `nichtUebersetzen` eintragen (z. B. Produktnamen).
- Bereiche: im HTML `translate="no"` oder `class="notranslate"` setzen, oder einen CSS-Selektor in `nichtUebersetzenBereiche` eintragen.
- Ganze Unterseiten: Namen (Teil nach `#`) in `nurDeutschSeiten` eintragen.

## Glossar

Unter `glossar` je Sprache: `"Deutscher Begriff": "Übersetzung"`. Bei einer Änderung legt der Worker automatisch ein neues DeepL-Glossar an. Schon gespeicherte Übersetzungen bleiben unverändert. Wer sie neu übersetzen lassen möchte, löscht in Cloudflare KV den Eintrag `woerterbuch:<sprache>`. Das kostet erneut DeepL-Zeichen.

## Bilder und PDFs je Sprache

Unter `medien`, z. B. `"pdf/TAPEJET-DE.pdf": { alle: "pdf/TAPEJET-EN.pdf" }`. Gilt für alle Fremdsprachen, einzelne Sprachen können abweichen (`{ alle: "…", fr: "…" }`).

## Übersetzungen korrigieren

Bis der Editor kommt: In Cloudflare → Storage & Databases → KV → `UEBERSETZUNG` den Eintrag `woerterbuch:en` (bzw. `es`, `fr`) öffnen und die Übersetzung beim deutschen Text ändern. Platzhalter wie `<g0>…</g0>` (Link oder Fettdruck), `<v0/>` (Bild oder Icon) und `<n0/>` (Zahl) müssen erhalten bleiben.
