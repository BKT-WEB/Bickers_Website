# Baukasten und Editor unter /admin

Die Website hat unter **/admin** eine Verwaltung mit Zwei-Faktor-Anmeldung. Damit lassen sich Texte, Bilder, Links, Abschnitte und Positionen auf der echten Website bearbeiten, in allen Sprachen. Besucher sehen den Editor nicht. Suchmaschinen sind für /admin gesperrt.

## Erste Einrichtung (einmalig)

1. `https://<website>/admin/` öffnen und **Einrichtungslink anfordern** klicken.
2. Der Link geht an die hinterlegte Firmenadresse und ist 1 Stunde gültig. Dort Name und Passwort (mindestens 12 Zeichen) festlegen.
3. Den QR-Code mit einer Authenticator-App scannen, z. B. Microsoft Authenticator, Google Authenticator oder 1Password. Dann den 6-stelligen Code eingeben.
4. Die **10 Notfall-Codes** sichern. Jeder Code funktioniert einmal, falls das Handy verloren geht.

**Ohne E-Mail (Einrichtungscode):** In Cloudflare unter Workers → bickers-website → Settings → Variables and Secrets ein Secret `ADMIN_EINRICHTUNGSCODE` anlegen, mindestens 12 Zeichen, frei gewählt. Dann auf /admin unter „Oder mit Einrichtungscode“ eingeben. Nach der Einrichtung kann das Secret wieder gelöscht werden.

Danach ist die Ersteinrichtung gesperrt.

Voraussetzung: Die Firmenadresse ist in Cloudflare Email Routing als Zieladresse bestätigt. Sie steht in `wrangler.jsonc` unter `send_email`.

## Anmeldung und Sicherheit

- **Ein Zugang:** Es gibt genau einen Zugang. Er ist fest an die Firmenadresse gebunden und lässt sich nicht erweitern. Einladungen gibt es nicht.
- **E-Mail-Adresse:** Sie wird in der Verwaltung, in der Authenticator-App und in keiner Serverantwort angezeigt.
- **Anmeldung:** Passwort, danach der Code aus der App oder ein Notfall-Code.
- **Sperre:** Nach 5 Fehlversuchen ist die Anmeldung 15 Minuten gesperrt, je Zugang und je IP-Adresse.
- **Sitzung:** Nach **4 Stunden** wird man automatisch abgemeldet, 5 Minuten vorher erscheint ein Hinweis. Entwürfe bleiben gespeichert. Das Cookie ist HttpOnly, Secure und SameSite=Strict, und Änderungen sind nur von der eigenen Seite aus möglich.
- **Gespeicherte Daten:** Passwörter liegen nur als PBKDF2-Hash vor, Notfall-Codes nur als Hash.

## Bearbeiten

**Auswählen und Text ändern**
- Klick wählt ein Element aus, rechts erscheinen die Eigenschaften.
- Doppelklick bearbeitet einen Text direkt in der Seite. Enter übernimmt, Esc bricht ab.

**Verschieben**
- Ein ausgewähltes Element lässt sich ziehen. Shift beim Ziehen sperrt die Richtung.
- Pfeiltasten verschieben um 1 px, mit Shift um 10 px.
- Verschiebungen gelten je Bildschirmgröße (Desktop, Tablet, Handy).

**Raster** (links unter „Raster“)
- Einblenden und einrasten, wahlweise in beide Richtungen, nur hoch/runter oder nur seitlich.
- Ohne Raster wird pixelgenau verschoben. Die Alt-Taste ignoriert das Raster kurz.

**Abschnitte**
- Über die Leiste am Element: nach oben, nach unten, ausblenden, darunter einfügen.
- Eingefügte Bausteine lassen sich auch duplizieren und löschen.

**Bausteine**
- „+ Abschnitt“ öffnet die Bibliothek: Bickers-Bausteine wie Einstieg, Produkte, Vorteile, Kontakt und Messen sowie klassische Bausteine wie Text, Bild, Tabelle und Abstand.

**Bilder und Links**
- In den Eigenschaften rechts. Bilder kommen aus dem Ordner `img/`.

**Sprachen**
- Deutsch ist die Quelle. Neue oder geänderte deutsche Texte übersetzt DeepL automatisch.
- Um eine Übersetzung zu korrigieren: oben die Sprache wechseln und den Text doppelt anklicken. Die Korrektur gilt dann als „geprüft“ und wird nicht mehr überschrieben.

**Entwurf und Veröffentlichen**
- Alles wird automatisch als Entwurf gespeichert und ist erst nach **Veröffentlichen** live, spätestens nach etwa einer Minute.
- Unter „Verlauf“ lassen sich frühere Versionen laden oder der Entwurf verwerfen.

## Technik

| Datei | Aufgabe |
|---|---|
| `worker/admin.js` | Anmeldung, 2FA (TOTP), Zugänge, Entwurf, Versionen. Durable Object `AdminSpeicher` (Binding `ADMIN`) |
| `admin/` | Oberfläche (`index.html`, `admin.js`, `admin.css`), Bausteine (`bausteine.js`), Bildliste (`bilder.json`), QR-Code (`qrcode.js`, MIT), Editor-Brücke (`bruecke.js`) |
| `uebersetzung/anpassungen.js` | Wendet die veröffentlichten Änderungen im Browser an, vor dem Übersetzer |
| `uebersetzung/bausteine.css` | Aussehen der eingefügten Bausteine (nur innerhalb von `.bkb`) |

- **Veröffentlichte Änderungen** liegen in KV unter `anpassungen:live`. Der Worker schreibt sie als `window.__ANPASSUNGEN` in jede Seite.
- **Editor-Modus:** Mit `?bearbeiten=1` und gültiger Sitzung bekommt die Seite den Entwurf und `admin/bruecke.js`. Ohne Anmeldung passiert dabei nichts.
- **Neue Bilder:** in `img/` ablegen und `admin/bilder.json` ergänzen.
- **Notfall** (alle Admins ausgesperrt): Den Durable Object `AdminSpeicher` in Cloudflare leeren, oder kurzzeitig eine neue Migration mit `deleted_classes` anlegen. Danach ist die Ersteinrichtung wieder möglich.
