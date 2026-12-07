# Online-Shop: bickers.de mit Odoo im Hintergrund

Kunden erledigen alles auf **bickers.de**: Kundenkonto beantragen, anmelden, Preise sehen und bestellen. Odoo 18 (`axmi-odoo-bickers.odoo.com`) arbeitet nur im Hintergrund. Besucher sehen keine Odoo-Links, keine Weiterleitungen und keine Bildadressen von Odoo.

Es gibt **keinen Odoo-API-Schlüssel** und keinen API-Zugriff. Daten fließen ausschließlich über Webhooks:

```
Odoo ──(Automatisierungsregeln „Webhook-Benachrichtigung senden“)──▶  POST https://www.bickers.de/api/odoo/eingang/<Token>
        Artikel, Kategorien, Preislisten, Preisregeln, Webshop-Kunden, Auftragsstatus

bickers.de ──(Bestellung, nach Zuordnung des Kunden)──▶  Odoo-Regel „Bei Webhook“ ──▶ unbestätigtes Angebot
```

Grundregeln:
- Die Website **legt in Odoo nie Kunden an** und ändert keine. Jedes Konto ordnet das Team in **/admin → Shop** einem vorhandenen Odoo-Kunden über die **Kundennummer** (Odoo-Feld „Referenz“, `ref`) zu.
- Bestellungen werden in Odoo zu **unbestätigten Angeboten**. Es gibt keine Online-Zahlung; die Zahlungsart ist „Bestellung auf Rechnung“.
- **Verbindliche Preise rechnet Odoo.** Die Website sendet keine Preise; der Odoo-Code setzt keine Preise und übernimmt keine von der Website.
- Gäste sehen keine Preise. Angemeldete Kunden sehen Listenpreis oder Preislistenpreis mit „zzgl. MwSt. und Versand“.

Inhalt: [Ablauf](#ablauf-für-kunden) · [Odoo einrichten](#odoo-einrichten-schritt-für-schritt) · [Cloudflare](#cloudflare-secrets-und-variablen) · [Testlauf](#erster-testlauf-mit-echtem-odoo) · [Team-Ablauf in /admin](#team-ablauf-in-admin) · [Datenschutz](#datenschutz-und-recht) · [Technik](#technik) · [Lokaler Test](#lokaler-test) · [Go-live-Checkliste](#go-live-checkliste)

---

## Ablauf für Kunden

| Seite | Adresse (DE) | Inhalt |
|---|---|---|
| Katalog | `/de/shop/` | Artikel mit Bild, Filter nach Shop-Kategorie, Suche. Preise nur für angemeldete Kunden. |
| Artikel | `/de/shop/artikel/<id>/` | Einzelseite mit eigener Adresse, Titel und Beschreibung aus Odoo (für Suchmaschinen). |
| Warenkorb | `/de/shop/warenkorb/` | Liegt nur im Browser (`localStorage`: Artikel-ID und Menge, keine Kundendaten). |
| Kasse / Anfrage | `/de/shop/kasse/` | Kunde: Bestellung mit Lieferadresse, Bemerkung, eigener Bestellnummer. Gast: ein Formular „Bestellung anfragen“ mit Kundenkonto-Antrag (der Gast wählt dabei sein Passwort). AGB-Zustimmung bei jeder Bestellung. |
| Bestätigung | `/de/shop/bestaetigung/` | Bestell-ID (z. B. `BK261207-AB2CD`) und Zusammenfassung zum Ausdrucken. |
| Anmelden | `/de/konto/anmelden/` | E-Mail und Passwort. |
| Mein Konto | `/de/konto/` | Firma und Kundennummer, Bestellungen mit Status, „Erneut bestellen“, Passwort ändern, Abmelden. |
| Passwort setzen | `/de/konto/passwort/` | Über einen Link aus /admin (oder per E-Mail, wenn ein E-Mail-Dienst eingerichtet ist). |

Die Adressen gibt es auch auf Englisch, Spanisch und Französisch (`/en/shop/item/…`, `/es/tienda/…`, `/fr/boutique/…`; vollständige Liste in `uebersetzung/adressen.js`). Auf den Shop-Seiten stehen im Kopf Warenkorb-Symbol mit Anzahl und „Anmelden“ bzw. „Mein Konto“, auch auf dem Handy. Auf allen anderen Seiten sind die beiden Knöpfe ausgeblendet; dort erreicht man den Shop über den Menüpunkt „Shop“. Katalog und Artikelseiten sind indexierbar; Warenkorb, Kasse, Bestätigung und Konto-Seiten haben `noindex`.

**Gast:** Er füllt „Bestellung anfragen“ aus. Die Anfrage wird **auf der Website gespeichert** (nicht in Odoo) und per E-Mail an sales@bickers.de gemeldet. Erst wenn das Team in /admin den Antrag einem Odoo-Kunden zuordnet, geht die Bestellung als Angebot an Odoo und das Konto wird freigeschaltet.

**Kunde:** Die Bestellung geht sofort als Angebot an Odoo. Odoo legt eine Aktivität für den Vertrieb an und schickt dem Kunden die Eingangsbestätigung über eine E-Mail-Vorlage. Bestätigt oder storniert das Team das Angebot in Odoo, sieht der Kunde den neuen Status in „Mein Konto“.

**Status in „Mein Konto“:** „Eingegangen“ (gespeichert bzw. als Angebot in Odoo, mit Angebotsnummer sobald Odoo sie meldet), „Bestätigt“ (Odoo-Status `sale`), „Storniert“ (`cancel` oder in /admin verworfen).

---

## Odoo einrichten (Schritt für Schritt)

Alle Regeln liegen unter **Einstellungen → Technisch → Automatisierung → Automatisierungsregeln** (Entwicklermodus einschalten: Einstellungen → ganz unten „Entwicklermodus aktivieren“).

### 0. Vorbereitung

1. **Token erzeugen.** Ein langes Zufallsgeheimnis für die Eingangsadresse, mindestens 24 Zeichen, nur Buchstaben und Ziffern. Zum Beispiel im Terminal:
   ```bash
   openssl rand -hex 24
   ```
   Daraus wird die Eingangsadresse `https://www.bickers.de/api/odoo/eingang/<Token>`. Diese Adresse ist geheim: wer sie kennt, kann Artikeldaten einspielen.
2. **Zweites Geheimnis** für die Gegenrichtung (Website → Odoo) auf dieselbe Weise erzeugen. Es kommt in Odoo in den Systemparameter `bickers.bestell_secret` und in Cloudflare in `ODOO_BESTELL_SECRET`.
3. **Schlagwort „Webshop“** anlegen: Kontakte → Konfiguration → Kontakt-Schlagwörter → Neu → Name genau `Webshop`.
4. Jedem Kunden, der im Shop bestellen darf, das Schlagwort **Webshop** geben und eine **Kundennummer** im Feld **Referenz** (Reiter „Verkauf & Einkauf“) eintragen. Die Kundennummer muss eindeutig sein.
5. Wer eine eigene **Preisliste** bekommt: im Kontakt, Reiter „Verkauf & Einkauf“, Feld **Preisliste**.
6. **Zahlungsart „auf Rechnung“:** Es gibt keine Online-Zahlung, die Website verlangt keinen Zahlungsanbieter. Die Zahlungsbedingung (z. B. „30 Tage netto“) kommt wie gewohnt aus dem Kunden oder wird im Angebot gesetzt. Der Odoo-Code schreibt „Zahlungsart: Bestellung auf Rechnung“ in die Notiz.
7. **Automatische Rechnung aus:** Vertrieb → Konfiguration → Einstellungen → Abschnitt „Rechnungsstellung“: Rechnungsrichtlinie **„Gelieferte Mengen fakturieren“**, und falls die App „E-Commerce“ installiert ist, dort **„Automatische Rechnung“ ausschalten**. Angebote von der Website werden nie automatisch bestätigt oder abgerechnet.

### 1. Regeln Odoo → Website

Für jede Regel gilt:
- **Aktion:** „Webhook-Benachrichtigung senden“
- **URL:** `https://www.bickers.de/api/odoo/eingang/<Token>` (bei Löschregeln mit Zusatz, siehe Tabelle)
- **Felder:** genau die genannten Felder. `id` sendet Odoo ohnehin mit. Mehr Felder schaden nicht, die Website verwirft alles, was sie nicht kennt. Bei Kunden werden **bewusst keine** Adressen und E-Mail-Adressen gesendet.
- **Auslöserfelder** leer lassen, dann löst jede Änderung aus. Wer weniger Webhooks will, trägt genau die genannten Felder ein.

Odoo sendet je Datensatz einen POST mit `{"_model": …, "_id": …, "_action": …, Felder …}`, wartet höchstens 1 Sekunde und **wiederholt nicht**. Geht ein Aufruf verloren (z. B. Website kurz nicht erreichbar), hilft der [manuelle Abgleich](#manueller-abgleich).

| Nr. | Name | Modell | Auslöser | Bedingungen | Felder | URL-Zusatz |
|---|---|---|---|---|---|---|
| 1a | Website: Artikel | Produkt (`product.template`) | Bei Erstellung und Aktualisierung | keine (auch unveröffentlichte senden, damit die Website sie ausblendet) | `name`, `default_code`, `description_sale`, `list_price`, `is_published`, `sale_ok`, `active`, `public_categ_ids`, `website_sequence`, `write_date`, `categ_id` | – |
| 1b | Website: Artikel gelöscht | Produkt (`product.template`) | Bei Löschung | – | `name` | `?loeschen=1` |
| 2a | Website: Shop-Kategorien | E-Commerce-Kategorie (`product.public.category`) | Bei Erstellung und Aktualisierung | – | `name`, `sequence` | – |
| 2b | Website: Shop-Kategorie gelöscht | E-Commerce-Kategorie | Bei Löschung | – | `name` | `?loeschen=1` |
| 3a | Website: Preislisten | Preisliste (`product.pricelist`) | Bei Erstellung und Aktualisierung | – | `name`, `active`, `currency_id` | – |
| 3b | Website: Preisliste gelöscht | Preisliste | Bei Löschung | – | `name` | `?loeschen=1` |
| 4a | Website: Preisregeln | Preislistenregel (`product.pricelist.item`) | Bei Erstellung und Aktualisierung | – | `pricelist_id`, `applied_on`, `categ_id`, `product_tmpl_id`, `product_id`, `min_quantity`, `date_start`, `date_end`, `compute_price`, `fixed_price`, `percent_price`, `base`, `base_pricelist_id`, `active` | – |
| 4b | Website: Preisregel gelöscht | Preislistenregel | Bei Löschung | – | `pricelist_id` | `?loeschen=1` |
| 5a | Website: Webshop-Kunden | Kontakt (`res.partner`) | Bei Erstellung und Aktualisierung | **Anwenden auf:** Schlagwörter enthält „Webshop“ | `ref`, `name`, `property_product_pricelist`, `active` | – |
| 5b | Website: Webshop-Kunde entfernt | Kontakt (`res.partner`) | Bei Erstellung und Aktualisierung | **Vor-Aktualisierungs-Domain:** Schlagwörter enthält „Webshop“; **Anwenden auf:** Schlagwörter enthält **nicht** „Webshop“ | `ref`, `name` | `?entfernt=1` |
| 5c | Website: Webshop-Kunde gelöscht | Kontakt (`res.partner`) | Bei Löschung | **Anwenden auf:** Schlagwörter enthält „Webshop“ | `ref` | `?entfernt=1` |
| 6 | Website: Auftragsstatus | Verkaufsauftrag (`sale.order`) | Bei Erstellung und Aktualisierung | **Anwenden auf:** Herkunft (`origin`) = `bickers.de`; Auslöserfelder: `state`, `name` | `name`, `state`, `client_order_ref` | – |

Hinweise:
- **Archivieren** eines Kunden (aktiv = nein) wirkt wie „entfernt“: die Website nimmt ihn aus der Kundenliste, zugeordnete Konten können nicht mehr bestellen.
- **Preisregeln:** Die Website zeigt Preise für einfache Regeln an: gültig für alle Artikel, eine Produktkategorie oder einen Artikel; „Festpreis“ oder „Rabatt in %“ auf den Verkaufspreis; Mindestmenge (Staffel) und Gültigkeitszeitraum. **Formeln** und Regeln mit anderer Basis (andere Preisliste, Kosten) kann die Website nicht nachrechnen. Dann zeigt sie den Listenpreis mit „Ihr Preis wird im Angebot bestätigt“, und /admin warnt unter „Daten aus Odoo“. Verbindlich ist immer der Preis im Odoo-Angebot.
- **Produktkategorien** (`product.category`, Lager/Buchhaltung) braucht die Website nur, wenn Preisregeln für Kategorien mit Unterkategorien gelten. Dann zusätzlich eine Regel „Website: Produktkategorien“ auf `product.category` mit den Feldern `name`, `parent_id`. Ohne diese Regel gelten Kategorie-Regeln nur für Artikel genau dieser Kategorie; bei Unklarheit zeigt die Website den Hinweis „im Angebot bestätigt“.
- **Varianten:** Der Shop unterstützt Artikel ohne Varianten. Ein Artikel mit mehreren Varianten wird in Odoo abgelehnt (Fehler im Protokoll, Bestellung bleibt auf der Website, /admin zeigt den Fehler).
- **Bilder** lädt die Website selbst unter `/api/shop/bild/<id>` nach (Quelle: `ODOO_URL/web/image/product.template/<id>/image_512`) und speichert sie im Cache. Das funktioniert, weil Odoo Bilder **veröffentlichter** Artikel öffentlich ausliefert. Die Website liefert nur Bilder veröffentlichter Artikel aus.

### 2. Regel Website → Odoo: „Bestellung von bickers.de“

1. Automatisierungsregeln → **Neu**
   - Name: `Bestellung von bickers.de`
   - Modell: **Unternehmen** (`res.company`)
   - Auslöser: **Bei Webhook**
   - **Datensatz-Getter:** `model.env.company` (die Regel braucht einen vorhandenen Datensatz; mit diesem Getter läuft sie auf dem eigenen Unternehmen)
   - Option „Aufrufe protokollieren“ (`log_webhook_calls`) für den ersten Test **einschalten**, danach wieder aus.
2. Aktion hinzufügen: **Code ausführen**. Den gesamten Inhalt von [`odoo/bestellung-empfangen.py`](odoo/bestellung-empfangen.py) einfügen.
3. Speichern. Odoo zeigt die **Webhook-URL** (`https://axmi-odoo-bickers.odoo.com/web/hook/<uuid>`). Diese URL ist geheim und kommt in Cloudflare in `ODOO_BESTELL_URL`.
4. **Systemparameter** anlegen (Einstellungen → Technisch → Parameter → Systemparameter):

| Schlüssel | Wert |
|---|---|
| `bickers.bestell_secret` | das zweite Geheimnis aus Schritt 0 (mind. 24 Zeichen); gleicher Wert wie `ODOO_BESTELL_SECRET` in Cloudflare |
| `bickers.bestell_vorlage` | Name der E-Mail-Vorlage (Standard: `Webshop: Eingangsbestätigung`) |
| `bickers.bestell_verantwortlich` | Login (E-Mail) des Benutzers, der die Aktivität bekommt, falls weder Verkäufer noch Verkaufsteam des Auftrags jemanden nennen |

Was der Code tut:
1. prüft das Geheimnis (Vergleich ohne frühen Abbruch);
2. prüft die Bestell-ID und sucht ein vorhandenes Angebot mit dieser ID in „Kundenreferenz“. Gibt es eins, legt er nichts an und meldet Erfolg (**Doppel-Schutz** bei Wiederholungen);
3. **sucht** den Kunden über Kundennummer, aktiv und Schlagwort „Webshop“, **legt nie einen an**;
4. nimmt nur veröffentlichte, verkaufbare, aktive Artikel an, ermittelt die Variante, begrenzt Mengen (1–9999) und Positionen (höchstens 60);
5. setzt **keine Preise**: Odoo rechnet über die Preisliste des Kunden;
6. legt das Angebot an, **ohne es zu bestätigen**: Kundenreferenz `BK… / eigene Bestellnummer`, Herkunft `bickers.de`, Notiz mit Lieferadresse, Bemerkung und „Bestellung auf Rechnung“;
7. legt eine Aktivität „Webshop-Bestellung prüfen und bestätigen“ an;
8. schickt die Eingangsbestätigung über die E-Mail-Vorlage.

Bei jedem Fehler antwortet Odoo mit HTTP 500. Die Website behält die Bestellung, wiederholt sie automatisch (nach 1, 5, 15, 60 Minuten, 3, 12, 24 Stunden) und zeigt den Fehler in /admin. Den genauen Grund schreibt Odoo ins Protokoll (Einstellungen → Technisch → Protokollierung, bzw. Odoo.sh-Logs).

### 3. E-Mail-Vorlage „Webshop: Eingangsbestätigung“

Einstellungen → Technisch → E-Mail → Vorlagen → **Neu**:
- Name: `Webshop: Eingangsbestätigung` (genau wie im Systemparameter)
- Angewendet auf: **Verkaufsauftrag** (`sale.order`)
- Von: `sales@bickers.de` (fest eintragen, siehe unten)
- An: Empfänger = `{{ object.partner_id.id }}` (Feld „An (Partner)“)
- Betreff: `Ihre Bestellung {{ object.client_order_ref }} ist eingegangen`
- Inhalt, Vorschlag:

  > Guten Tag,
  >
  > vielen Dank für Ihre Bestellung über bickers.de. Wir haben sie unter der Nummer **{{ object.name }}** erfasst und prüfen Preise und Liefertermin. Sie erhalten Ihre Auftragsbestätigung in Kürze.
  >
  > Ihre Bestell-ID: {{ object.client_order_ref }}
  >
  > Zahlungsart: Rechnung. Alle Preise zzgl. MwSt. und Versand; verbindlich sind die Preise in unserer Auftragsbestätigung.
  >
  > Mit freundlichen Grüßen
  > Ihr Team von Bickers Klebetechnik

Die Vorlage sendet keine Preise mit. Das Angebot wird erst nach Prüfung bestätigt.

### Manueller Abgleich

Webhooks gehen bei Änderungen raus. Für den **ersten Abgleich** und nach Ausfällen braucht es einen manuellen Weg:

1. Einstellungen → Technisch → Aktionen → **Serveraktionen** → Neu:
   - Name: `Website: Artikel erneut senden`, Modell: Produkt (`product.template`)
   - Typ: **Webhook-Benachrichtigung senden**, URL und Felder wie Regel 1a
   - Oben **„Kontextaktion erstellen“** klicken.
2. Dasselbe für Shop-Kategorien, Preislisten, Preisregeln und Kontakte (für Kontakte die URL ohne Zusatz und **nur Kontakte mit Schlagwort Webshop** auswählen).
3. Abgleich: Listenansicht öffnen (z. B. Vertrieb → Produkte), Filter entfernen, auch **Archivierte** einblenden, alle auswählen → **Aktion → Website: Artikel erneut senden**.

Reihenfolge beim ersten Mal: Shop-Kategorien → (Produktkategorien) → Preislisten → Preisregeln → Artikel → Webshop-Kunden. /admin → Shop → „Daten aus Odoo“ zeigt danach je Bereich Anzahl und Zeit der letzten Daten.

---

## Cloudflare: Secrets und Variablen

Cloudflare → **Workers & Pages → bickers-website → Settings → Variables and Secrets**:

| Name | Typ | Inhalt | Pflicht |
|---|---|---|---|
| `ODOO_EINGANG_TOKEN` | Secret | Token aus Schritt 0 (mind. 24 Zeichen), gleicher Wert wie in den Odoo-Regel-URLs | ja |
| `ODOO_BESTELL_URL` | Secret | Webhook-URL der Regel „Bestellung von bickers.de“ | ja |
| `ODOO_BESTELL_SECRET` | Secret | gleicher Wert wie Systemparameter `bickers.bestell_secret` | ja |
| `MAIL_ANBIETER` | Text | `resend`, `postmark`, `brevo` oder `mailgun` | nein |
| `MAIL_API_KEY` | Secret | API-Schlüssel des gewählten E-Mail-Dienstes | nein |
| `MAIL_ABSENDER` | Text | z. B. `shop@bickers.de` (Domain beim Dienst bestätigt) | nein |
| `MAIL_DOMAIN`, `MAIL_REGION` | Text | nur bei Mailgun (Domain; `eu` oder `us`) | nein |

- `ODOO_URL` steht in `wrangler.jsonc` unter `vars` und wird nur für Produktbilder gebraucht. Nicht zusätzlich im Dashboard anlegen.
- Die alten Variablen `ODOO_DB`, `ODOO_LOGIN`, `ODOO_API_KEY` werden **nicht mehr verwendet**. Falls vorhanden: in Cloudflare löschen und den API-Schlüssel in Odoo (Mein Profil → Kontosicherheit) widerrufen.
- **E-Mails an Kunden** (Konto freigeschaltet, Ablehnung eines Antrags, „Passwort vergessen“) gehen nur raus, wenn ein E-Mail-Dienst eingerichtet ist. Ohne Dienst erzeugt /admin den Link zum Kopieren, und das Team schickt ihn selbst. Die Meldung neuer Anfragen an sales@bickers.de läuft unabhängig davon über das vorhandene Cloudflare-Email-Routing (`FORMULAR`). Der Dienst ist austauschbar (`worker/shop-mail.js`); ein weiterer Anbieter ist dort ein kleiner Zusatz.
- **Speicher:** Der Durable Object `ShopSpeicher` (Binding `SHOP`, Migration `v3`) wird beim Deploy automatisch angelegt.

---

## Erster Testlauf mit echtem Odoo

Das echte Webhook-Format und der Python-Code in Odoo wurden nur gegen eine Nachbildung getestet (siehe [Lokaler Test](#lokaler-test)). Beim ersten Einrichten deshalb einmal bewusst durchspielen. Am besten auf einer Vorschau-Version der Website (Cloudflare Preview / Branch-Deploy) oder vor der Verlinkung des Shops:

1. Einen Test-Artikel veröffentlichen und speichern. In /admin → Shop → **Daten aus Odoo** muss „Artikel“ eine neue Zeit zeigen. Die Spalte **„Felder im letzten Webhook“** zeigt, welche Felder angekommen sind. Fehlt dort ein Feld, ist es in der Regel nicht ausgewählt.
2. Kommt nichts an: in Odoo die Regel öffnen, „Aufrufe protokollieren“ einschalten, erneut speichern und unter Einstellungen → Technisch → Protokollierung nachsehen. Antwort 403 = Token falsch, 415 = kein JSON, 413 = zu groß.
3. Eine Preisliste mit einer einfachen Rabattregel und einen Test-Kunden mit Schlagwort „Webshop“ und Kundennummer anlegen. Die Kundennummer muss in /admin unter „Anträge → Zuordnen“ auffindbar sein.
4. Als Gast eine Bestellanfrage mit Kontowunsch schicken, in /admin dem Test-Kunden zuordnen. In Odoo muss ein **Angebot** mit Herkunft `bickers.de`, Notiz, Aktivität und versendeter Eingangsbestätigung entstehen. Preise prüfen: Sie kommen aus der Preisliste des Kunden.
5. Mit dem Konto anmelden und den angezeigten Preis mit dem Angebot vergleichen.
6. Das Angebot in Odoo bestätigen. In „Mein Konto“ muss der Status „bestätigt“ erscheinen.
7. In /admin → Bestellungen eine Bestellung „Erneut übertragen“: In Odoo darf **kein zweites** Angebot entstehen.
8. Danach „Aufrufe protokollieren“ wieder ausschalten und die Test-Daten löschen.

Unsichere Stellen im Odoo-Code sind dort mit **UNSICHER** markiert (u. a. ob die E-Mail-Vorlage im sudo-Kontext des öffentlichen Benutzers ohne Rechtefehler rendert; falls nicht, den Absender in der Vorlage fest eintragen).

---

## Team-Ablauf in /admin

Nach der Anmeldung (mit der bestehenden Zwei-Faktor-Anmeldung) zeigt /admin zuerst eine **Übersicht „Was möchten Sie tun?“**:

| Kachel | öffnet |
|---|---|
| Website bearbeiten | den Baukasten (Texte, Bilder, Seiten, Übersetzungen, Veröffentlichen) |
| Shop testen | den Testmodus (siehe unten) |
| Anträge und Bestellungen | neue Anträge (die Zahl an der Kachel zeigt neue Anträge und nicht übertragene Bestellungen) |
| Kundenkonten | die Kontenverwaltung |
| Odoo-Anbindung | Einrichtungsprüfung, zuletzt empfangene Daten, Warnungen |

Zurück zur Übersicht geht es über das **B-Logo** oben links im Baukasten oder über **Schließen** im Shop-Bereich. Die Shop-Kacheln sieht nur die Rolle **Admin**; andere Zugänge landen direkt im Baukasten.

### Shop testen (ohne Odoo)

Unter **Shop testen** → **Testdaten laden** legt die Website die **mechanischen Klebepistolen** (Exakt VE-192, VE-212, VE-230, Super-306, MS-250) und **alle Klebesticks** (17 Typen, 27 Artikel in Ø 11,3 und 18,3 mm) aus dem Sortiment der Website an: Namen, Artikelnummern und Bilder wie auf der Website, Preise als **Testpreise**. Dazu kommen drei Shop-Kategorien, eine Testpreisliste (−10 %, Klebestick 040 gelblich Ø 11,3 mm ab 10 Stück 11,00 €) und zwei Testkunden: `TEST-1001` (Listenpreise) und `TEST-1002` (Testpreisliste). Damit lässt sich alles auf bickers.de durchspielen: Gast-Anfrage mit Kontoantrag, Zuordnen in /admin, Anmelden, Preise, Bestellen, „Mein Konto“.

- Bestellungen von Testkunden gehen **nicht an Odoo**; die Website tut so, als hätte Odoo ein Angebot angelegt (Angebotsnummer `TEST-…`). Unter „Bestellungen“ spielen **Test: bestätigen** und **Test: stornieren** die Statusänderung aus Odoo nach.
- Testartikel zeigen die Bilder der Website, stehen nicht in der Sitemap und sind `noindex`. Sobald Odoo angebunden ist, vor dem ersten Abgleich **Testdaten entfernen**: Die echten Artikel kommen dann mit Odoo-IDs und echten Preisen. Für Besucher sind sie aber im Shop sichtbar, solange der Testmodus an ist.
- Der Katalog wird bis zu 30 Sekunden zwischengespeichert; nach dem Laden oder Entfernen ggf. kurz warten und neu laden.
- **Testdaten entfernen** löscht Testartikel, Testkunden, Testbestellungen sowie Anträge und Konten, die zu Testkunden oder Testbestellungen gehören. Echte Daten aus Odoo bleiben unberührt (Testdaten haben IDs ab 990000).

### Shop-Bereiche

**Anträge** (Filter: neu / zugeordnet / abgelehnt / alle; die Zahl am Reiter zeigt neue Anträge)
1. Neue Anfrage kommt per E-Mail an sales@bickers.de und erscheint unter „Anträge → Neu“.
2. Kunde prüfen. Existiert er in Odoo noch nicht: in Odoo anlegen, Kundennummer (Referenz), Schlagwort „Webshop“ und ggf. Preisliste setzen. Kurz warten, bis der Webhook da ist.
3. In der Kundensuche die Kundennummer oder den Firmennamen eingeben. Hat der Antrag eine Kundennummer angegeben und passt sie genau, ist der Kunde schon vorausgewählt.
4. **„Zuordnen und freigeben“**: Das Konto wird aktiv (der Kunde meldet sich mit dem Passwort aus seinem Antrag an), die angefragte Bestellung geht als Angebot an Odoo. Ist ein E-Mail-Dienst eingerichtet, bekommt der Kunde eine Mail „Kundenkonto freigeschaltet“; sonst informiert das Team ihn selbst.
5. **„Ablehnen“** mit Begründung, optional mit Benachrichtigung. Die Bestellung wird verworfen. Abgelehnte Anträge werden nach **30 Tagen automatisch gelöscht**; vorher über den Papierkorb sofort löschbar.

**Bestellungen**: Status je Bestellung (wartet auf Zuordnung, wird gesendet, Fehler mit nächstem Versuch, gesendet mit Odoo-Angebotsnummer und Status). Aktionen: **Jetzt senden**, **Erneut übertragen** (Odoo legt dank Doppel-Schutz nichts doppelt an), **Verwerfen**.

**Konten**: **Sperren/Entsperren**, **anderem Odoo-Kunden zuordnen**, **Link zum Zurücksetzen des Passworts** erzeugen (72 Stunden gültig, nur einmal verwendbar). Klickt ein Kunde „Passwort vergessen“, bekommt er den Link per E-Mail, wenn ein E-Mail-Dienst eingerichtet ist; sonst geht eine Meldung an sales@bickers.de, und das Team erzeugt den Link hier, **Konto löschen** (DSGVO-Löschung; Bestellungen in Odoo bleiben unberührt). /admin warnt, wenn der zugeordnete Odoo-Kunde das Schlagwort verloren hat oder archiviert ist.

**Daten aus Odoo**: Prüfung der Einrichtung (Secrets vorhanden), Warnungen (z. B. nicht unterstützte Preisregeln, Kunden ohne Kundennummer), je Bereich Anzahl, Zeit der letzten Daten und die zuletzt empfangenen Felder.

Kontostatus: **beantragt** → (Zuordnen) → **aktiv** ⇄ **gesperrt**. Anmeldung: Passwort mind. 10 Zeichen, PBKDF2-Hash, Sperre nach 5 Fehlversuchen für 15 Minuten je Konto und je IP-Adresse. Sitzungscookie `bk_kunde`: HttpOnly, Secure, SameSite=Lax, 30 Tage.

---

## Datenschutz und Recht

Die Website speichert für den Shop: Anträge (Firma, Ansprechpartner, E-Mail, Telefon, USt-IdNr., Adressen, Bemerkung, Bestellpositionen), Kundenkonten (E-Mail, Name, Firma, Passwort-Hash, Zuordnung zur Odoo-Kundennummer), Bestellungen (Positionen, Lieferadresse, Bemerkung, Status), Sitzungen und Anmeldeversuche (IP-Hash, kurzzeitig). Aus Odoo kommen nur Kundennummer, Name, Preisliste und Aktiv-Status von Webshop-Kunden, keine Adressen und keine E-Mail-Adressen. Speicherort: Cloudflare Durable Object.

Bei jeder Bestellung muss der Kunde den AGB zustimmen; das Formular enthält einen Hinweis zur Datenverarbeitung mit Link zur Datenschutzerklärung.

**In der Datenschutzerklärung anzupassen** (der Rechtstext selbst ist nicht Teil dieser Umsetzung, bitte rechtlich prüfen lassen):
1. **Kundenkonto und Online-Bestellung:** Zweck, Rechtsgrundlage (Art. 6 Abs. 1 lit. b DSGVO, Vertragsanbahnung/-erfüllung), Daten, Speicherdauer (Konto bis zur Löschung; abgelehnte Anträge 30 Tage).
2. **Weitergabe an Odoo** (Odoo S.A. als Auftragsverarbeiter, Hosting-Standort) für Angebot, Auftrag und Rechnung.
3. **Cloudflare** als Hoster und Speicherort der Shop-Daten (Durable Objects), inkl. E-Mail-Weiterleitung an sales@bickers.de.
4. **E-Mail-Dienst** für Kunden-E-Mails, falls eingerichtet (Name des Anbieters, Auftragsverarbeitung).
5. **Technisch notwendiges Cookie** `bk_kunde` (Anmeldung) und **localStorage** `bk-warenkorb` (nur Artikel-IDs und Mengen); auch in den **Cookie-Richtlinien** ergänzen.
6. **Betroffenenrechte:** Löschung eines Kontos erfolgt durch das Team in /admin.

Außerdem: **AGB** für Online-Bestellungen prüfen (Vertragsschluss erst mit Auftragsbestätigung, Zahlung auf Rechnung, nur gewerbliche Kunden), **Impressum** unverändert.

---

## Technik

| Datei | Inhalt |
|---|---|
| `worker/shop.js` | Durable Object `ShopSpeicher` (Speicher für Odoo-Daten, Anträge, Konten, Bestellungen; Wiederholungen per Alarm), HTTP-Routen `/api/shop*`, `/api/konto*`, `/api/odoo/eingang/<Token>`, `/admin/api/shop/*` |
| `worker/shop-preise.js` | Preisberechnung aus Listenpreis und einfachen Preislistenregeln (Reihenfolge wie Odoo: Artikel vor Kategorie vor global, höhere Mindestmenge zuerst) |
| `worker/shop-mail.js` | austauschbare E-Mail-Dienste, nur aktiv mit `MAIL_API_KEY` |
| `odoo/bestellung-empfangen.py` | Code für die Odoo-Regel „Bestellung von bickers.de“ |
| `index.html` | Shop-Seiten (Katalog, Artikel, Warenkorb, Kasse/Anfrage, Bestätigung, Anmelden, Passwort, Mein Konto), Kopf mit Warenkorb und Konto |
| `admin/shop.js` | Bereich „Shop“ in /admin |
| `uebersetzung/adressen.js` | Adressen DE/EN/ES/FR, `NOINDEX`, Artikel-Adressen mit ID |
| `test/` | Odoo-Nachbildung und Ende-zu-Ende-Test (wird nicht ausgeliefert, `.assetsignore`) |

**Eingang `/api/odoo/eingang/<Token>`:** nur POST, Token-Vergleich in konstanter Zeit, nur `Content-Type: application/json`, höchstens 256 KB, je Modell nur bekannte Felder (alles andere wird verworfen). Akzeptiert einen Datensatz im Odoo-Format, eine Liste oder `{"records": [...]}`. Gelöscht wird bei `?loeschen=1` oder einer Lösch-Aktion in `_action`; `?entfernt=1` (oder `active: false`) nimmt Kunden heraus.

**Ausgang zu Odoo:** Bestellung zuerst speichern, dann senden. JSON:
```json
{ "geheimnis": "…", "bestell_id": "BK261207-AB2CD", "kundennummer": "20077",
  "positionen": [{ "produkt_id": 12, "menge": 3 }], "lieferadresse": "…", "bemerkung": "…",
  "kunden_bestellnummer": "PO-4711", "herkunft": "bickers.de" }
```
Odoo antwortet 200 `{"status":"ok"}` oder 500 `{"status":"error"}`. Bei Fehlern plant der Durable Object einen neuen Versuch per Alarm.

**Übersetzung:** Die Seiten sind auf Deutsch geschrieben und laufen durch die bestehende DeepL-Übersetzung. Produktnamen, Kundennummern, Artikelnummern und Preise tragen `translate="no"`.

---

## Lokaler Test

Voraussetzung: Node 20+, Python 3, Playwright mit Chromium, wrangler 4.

1. `.dev.vars` im Projektordner anlegen (nicht einchecken, steht in `.gitignore`):
   ```
   ODOO_EINGANG_TOKEN=test-eingang-token-0123456789abcdef
   ODOO_BESTELL_URL=http://127.0.0.1:8070/web/hook/bestellung
   ODOO_BESTELL_SECRET=test-bestell-geheimnis-0123456789abcdef
   ADMIN_EINRICHTUNGSCODE=lokaler-einrichtungscode
   ADMIN_TESTMAIL=1
   ```
2. Odoo-Nachbildung starten. Sie führt den echten Code aus `odoo/bestellung-empfangen.py` mit einer kleinen ORM-Nachbildung und eingeschränkten Builtins wie Odoos `safe_eval` aus und sendet Webhooks im Odoo-Format:
   ```bash
   python3 test/odoo-mock.py --port 8070 --website http://127.0.0.1:8787 --token test-eingang-token-0123456789abcdef
   ```
3. Website starten (frischer Speicher):
   ```bash
   npx wrangler dev --port 8787 --ip 127.0.0.1 --var ODOO_URL:http://127.0.0.1:8070 --persist-to /tmp/bickers-shop-test
   ```
4. Test laufen lassen. Er braucht einen **leeren Speicher**; vor jedem Lauf den Ordner aus Schritt 3 löschen und wrangler neu starten:
   ```bash
   node test/shop-test.mjs
   ```
5. Testmodus ohne Odoo (wie live, ohne Odoo-Secrets): wrangler mit einer `.dev.vars`, die nur `ADMIN_EINRICHTUNGSCODE` und `ADMIN_TESTMAIL=1` enthält, auf Port 8788 mit frischem Speicher starten, dann:
   ```bash
   node test/testmodus-test.mjs http://127.0.0.1:8788
   ```

Der Test spielt durch: Gast mit Kontoantrag, Zuordnung in /admin, Angebot in der Nachbildung (Kunde, Preisliste, Positionen, Notiz, Aktivität, E-Mail-Vorlage), Listen- und Preislistenpreis, Staffelpreis, Statusänderung in „Mein Konto“, doppelte Bestell-ID, falsches Token, Kunde ohne Schlagwort „Webshop“, nicht unterstützte Preisregel, Fehler und Wiederholung, Passwort-Link, Sperren, Anmeldesperre, noindex, keine Odoo-Adressen im Browser, keine Kundendaten im Browser-Speicher, Handy-Ansicht und Konsolenfehler. Screenshots landen in `test/screenshots/` (nicht eingecheckt).

---

## Go-live-Checkliste

- [ ] Schlagwort „Webshop“ angelegt; alle Shop-Kunden haben Schlagwort und eindeutige Kundennummer (Referenz)
- [ ] Preislisten an den Kunden hinterlegt; /admin zeigt keine Warnung zu nicht unterstützten Preisregeln (oder sie ist bewusst akzeptiert)
- [ ] Alle Regeln aus [Abschnitt 1](#1-regeln-odoo--website) angelegt, URL mit dem echten Token
- [ ] Regel „Bestellung von bickers.de“ mit Code, Datensatz-Getter und Systemparametern angelegt
- [ ] E-Mail-Vorlage „Webshop: Eingangsbestätigung“ angelegt und mit einem Test-Angebot geprüft
- [ ] Automatische Rechnung aus; Angebote werden nicht automatisch bestätigt
- [ ] Cloudflare-Secrets `ODOO_EINGANG_TOKEN`, `ODOO_BESTELL_URL`, `ODOO_BESTELL_SECRET` gesetzt; alte `ODOO_DB`, `ODOO_LOGIN`, `ODOO_API_KEY` gelöscht und API-Schlüssel in Odoo widerrufen
- [ ] Optional E-Mail-Dienst (`MAIL_*`) eingerichtet, Absender-Domain bestätigt
- [ ] Manueller Abgleich aller Bereiche gelaufen; /admin → Daten aus Odoo zeigt Artikel, Kategorien, Preislisten, Regeln und Kunden
- [ ] [Erster Testlauf](#erster-testlauf-mit-echtem-odoo) vollständig durchgespielt, „Aufrufe protokollieren“ wieder aus
- [ ] Datenschutzerklärung, Cookie-Richtlinien und AGB angepasst (siehe [Datenschutz](#datenschutz-und-recht))
- [ ] Team-Mitglieder mit Admin-Rolle und Zwei-Faktor-Anmeldung in /admin
- [ ] Branch `claude/odoo-shop` geprüft und nach `main` übernommen (erst dann geht es live)
