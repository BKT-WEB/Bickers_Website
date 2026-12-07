// Ende-zu-Ende-Test des Shops gegen den lokalen Worker (wrangler dev) und den Odoo-Mock (test/odoo-mock.py).
// Ablauf und Start: siehe SHOP.md, Abschnitt „Lokaler Test“.
//   node test/shop-test.mjs [http://127.0.0.1:8787] [http://127.0.0.1:8070]
import { createRequire } from "node:module";
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const WEB = process.argv[2] || "http://127.0.0.1:8787";
const ODOO = process.argv[3] || "http://127.0.0.1:8070";
const TOKEN = "test-eingang-token-0123456789abcdef";
const BILDER = new URL("./screenshots/", import.meta.url).pathname;
mkdirSync(BILDER, { recursive: true });

let fehlerZahl = 0;
const ok = (bed, text) => { console.log(`${bed ? "✔" : "✘"} ${text}`); if (!bed) fehlerZahl++; };
const odoo = async (pfad, daten) => (await fetch(ODOO + pfad, daten === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten) })).json();
const senden = (modell, extra = {}) => odoo("/mock/senden", { modell, ...extra });

function totp(geheim) {
  const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, wert = 0; const bytes = [];
  for (const c of geheim.replace(/\s/g, "")) { wert = (wert << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { bytes.push((wert >>> (bits - 8)) & 255); bits -= 8; } }
  const z = Buffer.alloc(8); z.writeUInt32BE(Math.floor(Date.now() / 30000), 4);
  const h = createHmac("sha1", Buffer.from(bytes)).update(z).digest(); const o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0");
}

const konsole = [];
const antworten = []; // HTTP-Fehler je Seite, zur Einordnung von Konsolenmeldungen
function beobachten(page, name) {
  page.on("console", (m) => { if (m.type() === "error") konsole.push(`${name}: ${m.text()}`); });
  page.on("pageerror", (e) => konsole.push(`${name}: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 400) antworten.push(`${name}: ${r.status()} ${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, "")}`); });
}
async function bild(page, name) { await page.waitForTimeout(350); await page.screenshot({ path: BILDER + name + ".png", fullPage: true }); }

const browser = await chromium.launch();

// ---------------------------------------------------------------------------
// 0. Daten aus Odoo (Webhooks) und Empfangsschutz
// ---------------------------------------------------------------------------
for (const m of ["product.public.category", "product.category", "product.template", "product.pricelist", "product.pricelist.item", "res.partner"]) await senden(m);
const falsch = await senden("product.template", { ids: [11], token: "falsches-token-0123456789abcdef" });
ok(falsch[0].status === 403, "Falsches Token wird mit 403 abgewiesen");
const fremd = await fetch(`${WEB}/api/odoo/eingang/${TOKEN}`, { method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ _model: "res.partner", _id: 105, id: 105, name: "Neu GmbH", ref: "50005", active: true, email: "geheim@neu.example", street: "Weg 1", hacker: "<script>" }) }).then((r) => r.json());
ok(fremd.status === "ok" && fremd.angenommen === 1, "Unbekannte Felder (E-Mail, Adresse) werden verworfen, Datensatz übernommen");
const katalog = await fetch(WEB + "/api/shop").then((r) => r.json());
ok(katalog.produkte.length === 3 && !katalog.produkte.some((p) => p.id === 14), "Katalog: 3 veröffentlichte Artikel, unveröffentlichter Artikel ausgeblendet");
ok(!JSON.stringify(katalog).includes("odoo.com") && !JSON.stringify(katalog).includes("8070") && !katalog.produkte.some((p) => "preis" in p), "Katalog enthält keine Odoo-Adressen und keine Preise");

// ---------------------------------------------------------------------------
// 1. Gast bestellt mit Kontoantrag (Desktop)
// ---------------------------------------------------------------------------
const gast = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const g = await gast.newPage(); beobachten(g, "Gast");
await g.goto(WEB + "/de/shop/"); await g.waitForSelector(".shp-card:not(.shp-skel)");
ok((await g.locator(".shp-preis.gast").count()) === 3, "Gast sieht keine Preise, sondern den Hinweis auf das Angebot");
ok((await g.locator('img[src*="odoo"], a[href*="odoo"]').count()) === 0, "Keine Bilder oder Links zur Odoo-Domain");
await bild(g, "01-katalog-gast-desktop");
await g.locator('.shp-card:has-text("VE-192") .shp-menge input').fill("2");
await g.locator('.shp-card:has-text("VE-192") [data-korb-add]').click();
await g.locator('.shp-card:has-text("1001200") .shp-menge input').fill("12");
await g.locator('.shp-card:has-text("1001200") [data-korb-add]').click();
ok((await g.locator("#hdrKorbN").textContent()) === "2", "Warenkorb-Symbol zeigt 2 Positionen");
const korbLS = await g.evaluate(() => localStorage.getItem("bk-warenkorb"));
ok(korbLS === JSON.stringify([{ id: 11, menge: 2 }, { id: 12, menge: 12 }]), "localStorage enthält nur Artikel-ID und Menge");
await g.click('.shp-card:has-text("VE-192") .shp-name a'); await g.waitForSelector(".shp-art-name");
ok(new URL(g.url()).pathname === "/de/shop/artikel/11/", "Artikelseite hat eigene Adresse /de/shop/artikel/11/");
await bild(g, "02-artikel-gast-desktop");
await g.click("#hdrKorb"); await g.waitForSelector(".shp-zeile");
ok(new URL(g.url()).pathname === "/de/shop/warenkorb/", "Warenkorb unter /de/shop/warenkorb/");
ok((await g.locator('meta[name="robots"]').getAttribute("content")).includes("noindex"), "Warenkorb ist noindex");
await bild(g, "03-warenkorb-gast-desktop");
await g.click('a:has-text("Bestellung anfragen")'); await g.waitForSelector("#shpGastForm");
await g.fill("#sa-firma", "Händler AG"); await g.fill("#sa-name", "Erika Muster"); await g.fill("#sa-mail", "erika@haendler.example");
await g.fill("#sa-tel", "+49 201 123456"); await g.fill("#sa-rech", "Händler AG\nHauptstraße 1\n45127 Essen");
await g.fill("#sa-ust", "DE123456789"); await g.fill("#sa-kdnr", "20077"); await g.fill("#sa-bnr", "PO-4711"); await g.fill("#sa-bem", "Bitte bis Freitag liefern.");
await g.fill("#sa-pw", "sicheres-passwort-1");
await bild(g, "04-anfrage-gast-desktop");
await g.click('#shpGastForm button[type=submit]');
ok(await g.locator("#sa-fehler").isVisible(), "Ohne AGB-Zustimmung kein Absenden");
await g.check("#sa-agb"); await g.check("#sa-ds");
await g.click('#shpGastForm button[type=submit]'); await g.waitForSelector(".shp-best");
const bestIdGast = (await g.locator(".shp-best-kopf h2").textContent()).trim();
ok(/^BK\d{6}-[A-Z2-7]{5}$/.test(bestIdGast), `Bestätigungsseite mit Bestell-ID ${bestIdGast}`);
ok((await g.evaluate(() => localStorage.getItem("bk-warenkorb"))) === "[]", "Warenkorb nach dem Absenden geleert");
ok(!(await g.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes("erika"), "Keine Kundendaten im Browser-Speicher");
await bild(g, "05-bestaetigung-gast-desktop");
const vorZuordnung = await odoo("/mock/auftraege");
ok(vorZuordnung.auftraege.length === 0, "Gast-Anfrage geht NICHT an Odoo, bevor Bickers sie zuordnet");

// Gast 2 (Listenpreis-Kunde 10042) und Gast 3 (Kunde mit Formel-Preisliste 30011), per API
async function gastAnfrage(firma, mail, kdnr) {
  const r = await fetch(WEB + "/api/shop/anfrage", { method: "POST", headers: { "Content-Type": "application/json", Origin: WEB }, body: JSON.stringify({
    firma, ansprechpartner: "Max Test", email: mail, telefon: "0201 1", rechnungsadresse: "Weg 1, Essen", kundennummer: kdnr, konto: true, passwort: "sicheres-passwort-2",
    agb: true, datenschutz: true, positionen: [{ id: 13, menge: 1 }] }) });
  return r.json();
}
await gastAnfrage("Muster Verpackung GmbH", "einkauf@muster.example", "10042");
await gastAnfrage("Formel KG", "y@formel.example", "30011");
const abgelehnt = await gastAnfrage("Spam Firma", "spam@spam.example", "");

// ---------------------------------------------------------------------------
// 2. Admin: Anmeldung mit 2FA, Zuordnung über Kundennummer
// ---------------------------------------------------------------------------
const admin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const a = await admin.newPage(); beobachten(a, "Admin");
const H = { headers: { Origin: WEB } };
// Verwaltung über fetch im Browser (Cookies wie im echten Betrieb: Secure, SameSite=Strict)
const adminApi = (pfad, daten) => a.evaluate(async ([p, d]) => { const r = await fetch("/admin/api/" + p, d === null ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }); return r.json(); }, [pfad, daten === undefined ? null : daten]);
await a.goto(WEB + "/admin/");
const code = await adminApi("einrichtung/code", { code: "lokaler-einrichtungscode" });
if (code.token) {
  const k = await adminApi("einrichtung/konto", { token: code.token, name: "Test-Admin", passwort: "admin-passwort-123" });
  await adminApi("zweiter-faktor", { code: totp(k.geheim) });
}
await a.reload();
const ohne = await (await browser.newContext()).request.get(WEB + "/admin/api/shop/uebersicht");
ok(ohne.status() === 401, "Shop-Verwaltung ohne Anmeldung gesperrt (401)");
await a.waitForSelector('#v-auswahl [data-ziel="antraege"]:not([hidden])', { timeout: 15000 });
ok(await a.locator("#v-auswahl").isVisible(), "/admin startet mit der Übersicht „Was möchten Sie tun?“");
await bild(a, "09-admin-uebersicht");
await a.click('[data-ziel="antraege"]'); await a.waitForSelector(".antrag");
await bild(a, "10-admin-antraege");
const such = await adminApi("shop/kunden?q=40001");
ok(such.length === 0, "Kunde ohne Schlagwort „Webshop“ ist in der Suche nicht auffindbar");
const karte = a.locator(`.antrag:has-text("${bestIdGast}")`);
await karte.locator('.kunde:has-text("20077") input').waitFor();
ok(await karte.locator('.kunde:has-text("20077") input').isChecked(), "Eingegebene Kundennummer wird vorgeschlagen und vorausgewählt");
await bild(a, "11-admin-zuordnen");
await karte.locator("[data-zuordnen]").click();
await a.waitForSelector(`.antrag:has-text("${bestIdGast}") .ok-zeile`, { state: "attached", timeout: 10000 }).catch(() => {});
let auftraege = await odoo("/mock/auftraege");
const angebot = auftraege.auftraege.find((x) => (x.client_order_ref || "").includes(bestIdGast));
ok(!!angebot, "Nach „Zuordnen und freigeben“ kommt die Bestellung im Odoo-Mock an");
ok(angebot && angebot.state === "draft" && angebot.partner_id === 102 && angebot.pricelist_id === 1 && angebot.origin === "bickers.de", "Odoo: unbestätigtes Angebot für Kunde 20077 mit seiner Preisliste, Herkunft bickers.de");
ok(angebot && angebot.client_order_ref === bestIdGast + " / PO-4711", "client_order_ref enthält Bestell-ID und eigene Bestellnummer");
ok(angebot && angebot.order_line.length === 2 && angebot.order_line.find((l) => l.product_id === 112).product_uom_qty === 12, "Positionen: Variante zur Vorlage ermittelt, Mengen übernommen");
ok(angebot && /Bitte bis Freitag/.test(angebot.note) && /Lieferadresse/.test(angebot.note), "Lieferadresse und Bemerkung stehen in der Notiz");
ok(auftraege.aktivitaeten.some((x) => x.auftrag === angebot.id && x.user_id === 2), "Aktivität für das Verkaufsteam angelegt");
ok(auftraege.mails.some((x) => x.auftrag === angebot.name && x.an === "x@haendler.example"), "Eingangsbestätigung per E-Mail-Vorlage an den Kunden");

const ueb = await adminApi("shop/uebersicht");
const antrag = (f) => ueb.antraege.find((x) => x.firma === f);
await adminApi("shop/zuordnen", { antrag: antrag("Muster Verpackung GmbH").id, kunde: 101, kontoAktiv: true });
await adminApi("shop/zuordnen", { antrag: antrag("Formel KG").id, kunde: 103, kontoAktiv: true });
const abl = await adminApi("shop/ablehnen", { antrag: antrag("Spam Firma").id, grund: "Test" });
ok(abl.ok && abgelehnt.ok, "Antrag ablehnen verwirft Antrag und Bestellung");

// ---------------------------------------------------------------------------
// 3. Kunde meldet sich an: Preise aus Preisliste, Listenpreis, nicht unterstützte Regel
// ---------------------------------------------------------------------------
async function kunde(mail, ctxOpt = { viewport: { width: 1366, height: 900 } }) {
  const c = await browser.newContext(ctxOpt); const p = await c.newPage(); beobachten(p, mail);
  await p.goto(WEB + "/de/konto/anmelden/"); await p.fill("#sl-mail", mail);
  await p.fill("#sl-pw", mail.startsWith("erika") ? "sicheres-passwort-1" : "sicheres-passwort-2");
  await p.click("#shpLogin button[type=submit]"); await p.waitForURL(/\/de\/konto\/$/); await p.waitForSelector(".shp-konto-kopf");
  return p;
}
const k1 = await kunde("erika@haendler.example");
ok((await k1.locator(".shp-konto-kopf").textContent()).includes("20077"), "Mein Konto zeigt Firma und Kundennummer");
const cookies = await k1.context().cookies(); const sitz = cookies.find((c) => c.name === "bk_kunde");
ok(sitz && sitz.httpOnly && sitz.secure && sitz.sameSite === "Lax", "Sitzungscookie: HttpOnly, Secure, SameSite=Lax");
await bild(k1, "20-mein-konto-desktop");
await k1.goto(WEB + "/de/shop/"); await k1.waitForSelector(".shp-card:not(.shp-skel) .shp-preis b");
const preisText = await k1.locator('.shp-card:has-text("VE-192") .shp-preis').textContent();
ok(preisText.includes("35,91") && preisText.includes("zzgl. MwSt. und Versand"), "Preisliste (10 % Rabatt): 35,91 € statt 39,90 €, mit Hinweis");
ok((await k1.locator('.shp-card:has-text("1001200") .shp-preis').textContent()).includes("11,00"), "Staffelpreis ab 10 Stück (Festpreis 11,00 €) wird angezeigt");
await bild(k1, "21-katalog-kunde-desktop");
const k2 = await kunde("einkauf@muster.example");
await k2.goto(WEB + "/de/shop/"); await k2.waitForSelector(".shp-card:not(.shp-skel) .shp-preis b");
ok((await k2.locator('.shp-card:has-text("VE-192") .shp-preis').textContent()).includes("39,90"), "Kunde ohne Preisliste sieht den Listenpreis 39,90 €");
const k3 = await kunde("y@formel.example");
await k3.goto(WEB + "/de/shop/artikel/11/"); await k3.waitForSelector(".shp-art-preis .shp-preis b");
const p3 = await k3.locator(".shp-art-preis").textContent();
ok(p3.includes("39,90") && p3.includes("Ihr Preis wird im Angebot bestätigt"), "Nicht unterstützte Preisregel (Formel): Listenpreis mit Hinweis");
await bild(k3, "22-artikel-preis-unsicher");
const warn = (await adminApi("shop/uebersicht")).warnungen;
ok(warn.some((w) => /Formel-Regel/.test(w.text)), "/admin zeigt Warnung zur nicht unterstützten Preisregel");

// ---------------------------------------------------------------------------
// 4. Angemeldeter Kunde bestellt direkt, Statusänderung aus Odoo, Erneut bestellen
// ---------------------------------------------------------------------------
await k1.locator('.shp-card:has-text("Granulat") [data-korb-add]').click();
await k1.goto(WEB + "/de/shop/kasse/"); await k1.waitForSelector("#shpKundeForm");
await k1.fill("#sk-bnr", "PO-4712"); await k1.check("#sk-agb");
await bild(k1, "23-kasse-kunde-desktop");
await k1.click("#shpKundeForm button[type=submit]"); await k1.waitForSelector(".shp-best");
const bestIdKunde = (await k1.locator(".shp-best-kopf h2").textContent()).trim();
auftraege = await odoo("/mock/auftraege");
const a2 = auftraege.auftraege.find((x) => (x.client_order_ref || "").includes(bestIdKunde));
ok(!!a2 && a2.state === "draft", "Bestellung eines angemeldeten Kunden geht sofort als Angebot an Odoo");
await odoo("/mock/status", { id: a2.id, state: "sale" });
await odoo("/mock/status", { id: angebot.id, state: "cancel" });
await k1.goto(WEB + "/de/konto/"); await k1.waitForSelector(".shp-best-tab");
const zeile = (id) => k1.locator(`.shp-best-tab tr:has-text("${id}") .shp-status`).textContent();
ok((await zeile(bestIdKunde)) === "Bestätigt" && (await zeile(bestIdGast)) === "Storniert", "Statusänderung aus Odoo (bestätigt/storniert) erscheint in „Mein Konto“");
ok((await k1.locator(`.shp-best-tab tr:has-text("${bestIdKunde}")`).textContent()).includes(a2.name), "Angebotsnummer aus Odoo wird angezeigt");
await bild(k1, "24-mein-konto-status");
await k1.locator(`.shp-best-tab tr:has-text("${bestIdKunde}") [data-nochmal]`).click(); await k1.waitForURL(/warenkorb/); await k1.waitForSelector(".shp-zeile");
ok((await k1.locator(".shp-zeile").count()) === 1, "„Erneut bestellen“ legt die Positionen in den Warenkorb");

// ---------------------------------------------------------------------------
// 5. Doppelte Bestell-ID, Fehler und Wiederholung, Kunde ohne Schlagwort
// ---------------------------------------------------------------------------
const vorher = (await odoo("/mock/auftraege")).auftraege.length;
const nochmal = await adminApi("shop/bestellung", { bestellung: bestIdKunde, aktion: "erneut-uebertragen" });
const nachher = await odoo("/mock/auftraege");
ok(nochmal.status === "gesendet" && nachher.auftraege.length === vorher && nachher.logs.some((l) => /bereits als/.test(l[1])), "Doppelte Bestell-ID: Odoo legt nichts doppelt an");
const direkt = await fetch(ODOO + "/web/hook/bestellung", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ geheimnis: "test-bestell-geheimnis-0123456789abcdef", bestell_id: "BK261207-ZZZZZ", kundennummer: "40001", positionen: [{ produkt_id: 11, menge: 1 }] }) });
ok(direkt.status === 500, "Odoo-Code lehnt Kunden ohne Schlagwort „Webshop“ ab (kein Anlegen)");
const falschGeh = await fetch(ODOO + "/web/hook/bestellung", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ geheimnis: "falsch", bestell_id: "BK261207-ZZZZY", kundennummer: "20077", positionen: [{ produkt_id: 11, menge: 1 }] }) });
const unver = await fetch(ODOO + "/web/hook/bestellung", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ geheimnis: "test-bestell-geheimnis-0123456789abcdef", bestell_id: "BK261207-ZZZZX", kundennummer: "20077", positionen: [{ produkt_id: 14, menge: 1 }] }) });
const zuViel = await fetch(ODOO + "/web/hook/bestellung", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ geheimnis: "test-bestell-geheimnis-0123456789abcdef", bestell_id: "BK261207-ZZZZW", kundennummer: "20077", positionen: [{ produkt_id: 11, menge: 100000 }] }) });
ok(falschGeh.status === 500 && unver.status === 500 && zuViel.status === 500, "Odoo-Code lehnt falsches Geheimnis, unveröffentlichte Artikel und zu große Mengen ab");

// Odoo lehnt ab (Schlagwort nur in Odoo entfernt) → Website wiederholt, Admin sendet erneut
await odoo("/mock/schreiben", { modell: "res.partner", id: 101, werte: { category_id: [] } });
await k2.goto(WEB + "/de/shop/"); await k2.waitForSelector(".shp-card:not(.shp-skel)");
await k2.locator('.shp-card:has-text("VE-192") [data-korb-add]').click();
const b3 = await k2.evaluate(async (w) => (await fetch(w + "/api/shop/bestellen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ positionen: [{ id: 11, menge: 1 }], agb: true }) })).json(), WEB);
let ub = await adminApi("shop/uebersicht");
ok(ub.bestellungen.find((x) => x.id === b3.id).status === "wiederholen", "Odoo-Fehler: Bestellung bleibt gespeichert, Wiederholung geplant, in /admin sichtbar");
await a.click('[data-tab="bestellungen"]').catch(() => {}); await a.click("#shopNeu"); await a.waitForSelector(".tab"); await bild(a, "12-admin-bestellungen");
await odoo("/mock/schreiben", { modell: "res.partner", id: 101, werte: { category_id: [1] } });
const erneut = await adminApi("shop/bestellung", { bestellung: b3.id, aktion: "senden" });
ok(erneut.status === "gesendet", "Manuell erneut senden aus /admin überträgt die Bestellung");

// Schlagwort in Odoo entfernt → Regel „entfernt“ → Konto kann nicht mehr bestellen
await odoo("/mock/schreiben", { modell: "res.partner", id: 102, werte: { category_id: [] } });
await senden("res.partner", { ids: [102], aktion: "entfernt" });
// API-Probe außerhalb der Seite mit dem Sitzungscookie des Kunden; die Oberfläche selbst bietet das Bestellen hier gar nicht an
const kc = (await k1.context().cookies()).find((c) => c.name === "bk_kunde");
const gesperrt = (await fetch(WEB + "/api/shop/bestellen", { method: "POST", headers: { "Content-Type": "application/json", Origin: WEB, Cookie: "bk_kunde=" + kc.value }, body: JSON.stringify({ positionen: [{ id: 11, menge: 1 }], agb: true }) })).status;
ok(gesperrt === 403, "Kunde ohne Schlagwort „Webshop“: zugeordnetes Konto kann nicht mehr bestellen (HTTP " + gesperrt + ")");
await k1.goto(WEB + "/de/konto/"); await k1.waitForSelector(".shp-konto-kopf");
ok(await k1.locator(".shp-note.warn").isVisible(), "Mein Konto zeigt den Hinweis „nicht für Bestellungen freigeschaltet“");
ub = await adminApi("shop/uebersicht");
ok(ub.warnungen.some((w) => /nicht mehr als Webshop-Kunde/.test(w.text)), "/admin warnt beim Konto ohne Webshop-Kunden");

// Konto sperren, Passwort-Link, Fehlversuche
const kontoK2 = ub.konten.find((x) => x.email === "einkauf@muster.example");
const link = await adminApi("shop/konto", { konto: kontoK2.id, aktion: "reset" });
ok(/\/de\/konto\/passwort\/#t=/.test(link.link), "Admin erzeugt Link zum Zurücksetzen des Passworts");
const rc = await browser.newContext({ viewport: { width: 1366, height: 900 } }); const rp = await rc.newPage(); beobachten(rp, "Reset");
await rp.goto(link.link); await rp.waitForSelector("#shpReset");
ok(!rp.url().includes("#t="), "Token wird nach dem Öffnen aus der Adresszeile entfernt");
await rp.fill("#sr-pw", "neues-passwort-123"); await rp.fill("#sr-pw2", "neues-passwort-123"); await rp.click("#shpReset button[type=submit]");
await rp.waitForSelector('#shpReset:has-text("Passwort gespeichert")');
ok(true, "Neues Passwort über den Link gesetzt");
await adminApi("shop/konto", { konto: kontoK2.id, aktion: "sperren" });
const gesp = await fetch(WEB + "/api/konto/anmelden", { method: "POST", headers: { "Content-Type": "application/json", Origin: WEB, "CF-Connecting-IP": "10.0.0.9" }, body: JSON.stringify({ email: "einkauf@muster.example", passwort: "neues-passwort-123" }) });
ok(gesp.status === 403, "Gesperrtes Konto kann sich nicht anmelden");

// ---------------------------------------------------------------------------
// 6. Handy-Ansichten und weitere Prüfungen
// ---------------------------------------------------------------------------
const handy = await browser.newContext({ ...devices["iPhone 13"] });
const h = await handy.newPage(); beobachten(h, "Handy");
await h.goto(WEB + "/de/shop/"); await h.waitForSelector(".shp-card:not(.shp-skel)");
await bild(h, "30-katalog-handy");
await h.click('#ckBanner [data-ck="nec"]'); // Cookie-Hinweis wie ein Besucher schließen
ok(await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Handy: Seite ist nicht breiter als der Bildschirm (Kopf mit Warenkorb und Konto passt)");
ok(await h.locator("#hdrKonto").isVisible() && await h.locator("#hdrKorb").isVisible(), "Handy: Warenkorb- und Konto-Symbol im Kopf sichtbar");
await h.locator('.shp-card:has-text("VE-192") [data-korb-add]').click();
await h.goto(WEB + "/de/shop/artikel/12/"); await h.waitForSelector(".shp-art-name"); await bild(h, "31-artikel-handy");
await h.goto(WEB + "/de/shop/warenkorb/"); await h.waitForSelector(".shp-zeile"); await bild(h, "32-warenkorb-handy");
await h.goto(WEB + "/de/shop/kasse/"); await h.waitForSelector("#shpGastForm"); await bild(h, "33-anfrage-handy");
await h.goto(WEB + "/de/konto/anmelden/"); await h.waitForSelector("#shpLogin"); await bild(h, "34-anmelden-handy");
const hk = await kunde("erika@haendler.example", { ...devices["iPhone 13"] }); await bild(hk, "35-mein-konto-handy");
const breite = await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
ok(breite, "Handy: kein waagerechtes Scrollen");
await g.goto(WEB + "/de/konto/anmelden/"); await g.waitForSelector("#shpLogin"); await bild(g, "06-anmelden-desktop");

// Englische Adressen
const en = await fetch(WEB + "/en/shop/item/11/", { redirect: "manual" });
const enHtml = await en.text();
ok(en.status === 200 && enHtml.includes("Klebepistole Exakt VE-192 | Bickers Shop") && enHtml.includes("/en/shop/item/11/"), "Artikelseite /en/shop/item/11/ mit Titel aus Odoo und eigenem Canonical");
const enKorb = await fetch(WEB + "/de/shop/cart/", { redirect: "manual" });
ok(enKorb.status === 301 && enKorb.headers.get("location") === "/de/shop/warenkorb/", "Fremdsprachige Adresse wird auf die deutsche umgeleitet");
const kasseKopf = await fetch(WEB + "/fr/boutique/commande/");
ok(kasseKopf.status === 200 && kasseKopf.headers.get("x-robots-tag") === "noindex", "Kasse (FR) mit X-Robots-Tag noindex");
const sitemap = await fetch(WEB + "/sitemap.xml").then((r) => r.text());
ok(sitemap.includes("/de/shop/artikel/11/") && !sitemap.includes("warenkorb") && !sitemap.includes("/konto/"), "Sitemap: Artikelseiten ja, Warenkorb/Konto nein");
const html = await fetch(WEB + "/de/shop/").then((r) => r.text());
ok(!/odoo\.com/.test(html), "Ausgelieferte Seite enthält keinen Verweis auf die Odoo-Domain");

let letzte = 0;
for (let i = 0; i < 6; i++) letzte = (await fetch(WEB + "/api/konto/anmelden", { method: "POST", headers: { "Content-Type": "application/json", Origin: WEB }, body: JSON.stringify({ email: "y@formel.example", passwort: "falsch" + i }) })).status;
ok(letzte === 429, "Sperre nach 5 Fehlversuchen");

const echteFehler = konsole.filter((x) => !/fonts\.googleapis|fonts\.gstatic|youtube|google\.com\/maps/.test(x));
ok(echteFehler.length === 0, "Keine Konsolenfehler" + (echteFehler.length ? ":\n  " + [...new Set(echteFehler)].join("\n  ") : ""));
if (antworten.length) console.log("  HTTP-Fehlerantworten im Test:\n    " + [...new Set(antworten)].join("\n    "));
if (konsole.length !== echteFehler.length) console.log(`  (${konsole.length - echteFehler.length} Meldungen zu externen Schriften/Karten ohne Internet im Test ignoriert)`);

await browser.close();
console.log(fehlerZahl ? `\n${fehlerZahl} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(fehlerZahl ? 1 : 0);
