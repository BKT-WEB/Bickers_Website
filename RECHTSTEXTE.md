# Impressum und Datenschutzerklärung von eRecht24

Die Seiten **Impressum** und **Datenschutz** holen ihren Text automatisch von eRecht24.
Ändert eRecht24 die Texte, zum Beispiel wegen neuer Rechtsprechung, ist die Website spätestens nach 6 Stunden aktuell.

## So funktioniert es

- Die Seite fragt beim Öffnen `/api/rechtstexte/impressum` bzw. `/api/rechtstexte/datenschutz` ab.
- Der Worker (`worker/rechtstexte.js`) holt den Text über die eRecht24-Rechtstexte-API und speichert ihn im KV-Speicher `UEBERSETZUNG` zwischen.
- Auf `/de/` erscheint der deutsche Text. Auf `/en/`, `/es/` und `/fr/` erscheint die englische Fassung von eRecht24. Rechtstexte werden nicht maschinell übersetzt.
- Ohne API-Schlüssel oder bei einer Störung zeigt die Website den in `index.html` hinterlegten Text. Wurde schon einmal ein Text geholt, bleibt dieser stehen.
- Skripte, Formulare und ähnliche Elemente werden vor der Anzeige aus dem Text entfernt.

## Einrichtung

1. Ein eRecht24-Premium-Konto anlegen.
2. Im eRecht24-Projektmanager ein Projekt für `bickers.de` anlegen.
3. Dort Impressum und Datenschutzerklärung mit den Generatoren erstellen. Dabei Hosting bei Cloudflare, die Übersetzung über DeepL, YouTube-Vorschaubilder nach Einwilligung, Google Maps nach Einwilligung, das Kontaktformular und gegebenenfalls Odoo angeben.
4. Im Projekt über das Zahnrad-Symbol einen **API-Schlüssel** erzeugen.
5. In Cloudflare unter **Workers → bickers-website → Settings → Variables and Secrets** den Schlüssel als Secret `ERECHT24_API_KEY` speichern.
6. Die Seiten `/de/impressum/` und `/de/datenschutz/` öffnen und prüfen, ob der Text von eRecht24 erscheint. Unten steht dann „Stand: …“ mit dem Datum aus eRecht24.

Den Text gleich neu laden: Im KV-Speicher `UEBERSETZUNG` die Einträge `rechtstexte:impressum` und `rechtstexte:datenschutz` löschen.
