# Online-Shop mit Odoo

Die Website zeigt unter **/de/shop/** die Artikel, die in Odoo im Webshop veröffentlicht sind. Name, Artikelnummer, Kurzbeschreibung, Preis, Kategorie, Bild und Lagerstatus kommen live aus Odoo. Ein Klick auf **„Jetzt kaufen“** öffnet die Produktseite im Odoo-Shop. Warenkorb, Kasse und Zahlung laufen dort, und Auftrag, Rechnung und Lieferschein entstehen direkt in Odoo.

```
Besucher → bickers.de/de/shop/ → Worker /api/shop → Odoo (nur lesen, alle 5 Minuten)
         → „Jetzt kaufen“ → axmi-odoo-bickers.odoo.com/shop/… → Warenkorb, Kasse, Zahlung in Odoo
```

## Einrichtung (einmalig)

### 1. API-Schlüssel in Odoo anlegen
1. In Odoo oben rechts auf den eigenen Namen → **Mein Profil** → Reiter **Kontosicherheit** → **Neuer API-Schlüssel**.
2. Einen Namen vergeben, z. B. „Website“, und den Schlüssel kopieren. Er wird nur einmal angezeigt.
3. Den Schlüssel **nicht** per E-Mail oder Chat weitergeben, sondern direkt in Cloudflare eintragen (Schritt 3).

Am besten nehmt ihr einen Benutzer, der nur das Nötige darf. Der Worker liest ausschließlich Produkte und Kategorien.

### 2. Datenbanknamen herausfinden
- **Odoo.sh:** im Odoo.sh-Projekt beim Produktions-Branch. Der Name sieht etwa so aus: `axmi-odoo-bickers-main-1234567`.
- **Odoo Online:** meist der vordere Teil der Adresse, also `axmi-odoo-bickers`.

### 3. In Cloudflare eintragen
Cloudflare → **Workers → bickers-website → Settings → Variables and Secrets** → **Add**:

| Name | Typ | Inhalt |
|---|---|---|
| `ODOO_DB` | Text | Datenbankname aus Schritt 2 |
| `ODOO_LOGIN` | Secret | Anmeldename (E-Mail) des Odoo-Benutzers aus Schritt 1 |
| `ODOO_API_KEY` | Secret | API-Schlüssel aus Schritt 1 |

`ODOO_URL` steht schon in `wrangler.jsonc` unter `vars`. Bitte nicht zusätzlich im Dashboard anlegen.
Optional: `ODOO_WEBSITE_ID`, falls Odoo mehrere Websites hat und nur die Artikel einer davon gezeigt werden sollen.

### 4. Prüfen
`https://www.bickers.de/api/shop` aufrufen. Dort sollte eine Liste der Artikel stehen.
- `nicht-eingerichtet`: Eine der Angaben aus Schritt 3 fehlt.
- `odoo-nicht-erreichbar`: Die Fehlermeldung steht unter Cloudflare → Workers → bickers-website → **Logs**. „Anmeldung abgelehnt“ heißt, dass Datenbankname, Login oder Schlüssel nicht stimmen.

## Artikel pflegen (in Odoo)

- Ein Artikel erscheint auf der Website, wenn er **im Webshop veröffentlicht** ist und **verkauft werden kann** („Kann verkauft werden“).
- **Kategorie-Filter:** die **E-Commerce-Kategorie** am Produkt (Reiter Vertrieb).
- **Beschreibung:** das Feld **Verkaufsbeschreibung**.
- **Lagerstatus:** nur bei Lagerartikeln („Bestand verfolgen“). Angezeigt wird „Auf Lager“ oder „Lieferzeit auf Anfrage“, nie die genaue Menge.
- **Reihenfolge:** wie im Odoo-Shop (Sortierung über die Shop-Reihenfolge, dann nach Name).
- Änderungen sind nach spätestens etwa 6 Minuten auf der Website zu sehen.

## Preise

Angezeigt wird der **Verkaufspreis (Listenpreis)** aus Odoo mit dem Hinweis „zzgl. MwSt. und Versand“. Pflegt ihr Bruttopreise, ändert ihr den Hinweis in `index.html` bei `SHOP_PREIS_HINWEIS`. Kundenspezifische Preislisten und Rabatte sieht der Kunde erst im Odoo-Shop.

## Zahlung (in Odoo)

**Website → Konfiguration → Zahlungsanbieter.** Empfehlung: **Mollie** oder **Stripe** (Karte, Apple Pay, Google Pay, SEPA-Lastschrift, Klarna; PayPal über Mollie). Dazu **Überweisung / Vorkasse** für Geschäftskunden. Danach unter **Versandmethoden** mindestens eine Versandart anlegen.

## Ausfallsicherheit

- Der Worker fragt Odoo höchstens alle 5 Minuten (Cloudflare-Cache).
- Die letzte erfolgreiche Antwort liegt in KV (`shop:letzter-stand`). Ist Odoo kurz nicht erreichbar, zeigt die Website diesen Stand.
- Gibt es gar keine Daten, sieht der Besucher einen Hinweis mit Link zum Anfrageformular.

## Technik

| Datei | Aufgabe |
|---|---|
| `worker/shop.js` | `/api/shop`: Anmeldung an Odoo per JSON-RPC (`/jsonrpc`), Artikel und Kategorien lesen, Cache, Notfallkopie |
| `index.html` | Ansicht `shop` (Suche „viewShop“): Kategorie-Filter, Suche, Produktkarten, Styles mit Präfix `.shp-` |
| `uebersetzung/adressen.js` | Adressen `/de/shop/`, `/en/shop/`, `/es/tienda/`, `/fr/boutique/` |

Produktnamen, Artikelnummern und Preise sind mit `translate="no"` vor der automatischen Übersetzung geschützt. Beschreibungen und Kategorien übersetzt DeepL wie den restlichen Text.
