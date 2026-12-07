// Test des Testmodus in /admin: Shop ohne Odoo durchspielen (keine Odoo-Secrets, kein Odoo-Mock).
// Start: wrangler dev mit .dev.vars nur mit ADMIN_EINRICHTUNGSCODE=lokaler-einrichtungscode und ADMIN_TESTMAIL=1,
// frischer Speicher, dann:  node test/testmodus-test.mjs [http://127.0.0.1:8788]
import { createRequire } from "node:module";
import { createHmac } from "node:crypto";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const WEB = process.argv[2] || "http://127.0.0.1:8788";
let fehlerZahl = 0;
const ok = (bed, text) => { console.log(`${bed ? "✔" : "✘"} ${text}`); if (!bed) fehlerZahl++; };
const konsole = [];
const beobachten = (page, name) => { page.on("console", (m) => { if (m.type() === "error") konsole.push(`${name}: ${m.text()}`); }); page.on("pageerror", (e) => konsole.push(`${name}: ${e.message}`)); };
function totp(geheim) {
  const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, wert = 0; const bytes = [];
  for (const c of geheim.replace(/\s/g, "")) { wert = (wert << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { bytes.push((wert >>> (bits - 8)) & 255); bits -= 8; } }
  const z = Buffer.alloc(8); z.writeUInt32BE(Math.floor(Date.now() / 30000), 4);
  const h = createHmac("sha1", Buffer.from(bytes)).update(z).digest(); const o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0");
}

const browser = await chromium.launch();

// 1. Kopf: Anmelden und Warenkorb nur auf Shop-Seiten
const g = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage(); beobachten(g, "Gast");
await g.goto(WEB + "/de/faq/"); await g.waitForTimeout(500);
ok(!(await g.locator("#hdrKorb").isVisible()) && !(await g.locator("#hdrKonto").isVisible()), "FAQ-Seite: kein Anmelden und kein Warenkorb im Kopf");
await g.click('#ckBanner [data-ck="nec"]').catch(() => {});
await g.click('nav.main a[data-nav="shop"]'); await g.waitForURL(/\/de\/shop\/$/);
ok(await g.locator("#hdrKorb").isVisible() && await g.locator("#hdrKonto").isVisible(), "Nach Klick auf „Shop“: Anmelden und Warenkorb sichtbar");
await g.waitForSelector(".shp-leer");
ok((await g.locator(".shp-leer").textContent()).includes("eingerichtet"), "Ohne Daten: „Der Online-Shop wird gerade eingerichtet“");
await g.click('nav.main a[data-nav="faq"]').catch(async () => g.goto(WEB + "/de/faq/")); await g.waitForTimeout(400);
ok(!(await g.locator("#hdrKorb").isVisible()), "Zurück auf FAQ: Warenkorb wieder ausgeblendet");

// 2. Admin: Testdaten laden
const a = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); beobachten(a, "Admin");
const adminApi = (pfad, daten) => a.evaluate(async ([p, d]) => { const r = await fetch("/admin/api/" + p, d === null ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }); return r.json(); }, [pfad, daten === undefined ? null : daten]);
await a.goto(WEB + "/admin/");
const code = await adminApi("einrichtung/code", { code: "lokaler-einrichtungscode" });
if (code.token) { const k = await adminApi("einrichtung/konto", { token: code.token, name: "Test-Admin", passwort: "admin-passwort-123" }); await adminApi("zweiter-faktor", { code: totp(k.geheim) }); }
await a.reload(); await a.waitForSelector('#v-auswahl [data-ziel="testen"]:not([hidden])', { timeout: 15000 });
await a.click('[data-ziel="testen"]'); await a.waitForSelector("[data-test]");
ok(await a.locator('#shopTabs [data-tab="testen"][aria-pressed="true"]').count() === 1, "Kachel „Shop testen“ öffnet den Bereich „Shop testen“");
await a.screenshot({ path: "test/screenshots/40-admin-testmodus-aus.png" });
await a.click('[data-test="an"]'); await a.waitForSelector('[data-test="aus"]');
ok(true, "/admin: „Testdaten laden“ schaltet den Testmodus an");
await a.screenshot({ path: "test/screenshots/41-admin-testmodus-an.png" });

// 3. Gast: Testartikel, keine Preise, Bestellanfrage mit Kontoantrag
// (frischer Browser: der Katalog wird 30 Sekunden zwischengespeichert)
const g2 = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage(); beobachten(g2, "Gast 2");
await g2.goto(WEB + "/de/shop/"); await g2.waitForSelector(".shp-card:not(.shp-skel)");
ok((await g2.locator(".shp-card:not(.shp-skel)").count()) === 32, "Katalog zeigt 5 mechanische Klebepistolen und 27 Klebesticks"); ok((await g2.locator(".shp-card").first().textContent()).includes("Exakt VE-192"), "Erster Artikel: Bickers Exakt VE-192");
ok(!(await g2.locator(".shp-preis").allTextContents()).join(" ").includes("€"), "Gast sieht keine Preise");
const bild = await g2.evaluate(async () => { const r = await fetch(document.querySelector(".shp-card img").getAttribute("src")); return r.headers.get("content-type"); });
ok(/image\/webp/.test(bild), "Testartikel zeigen das Bild von der Website (keine Odoo-Anfrage)");
await g2.locator('[data-menge="990022"]').fill("12");
await g2.locator('[data-korb-add="990022"]').click();
await g2.goto(WEB + "/de/shop/kasse/"); await g2.waitForSelector("#shpGastForm");
await g2.fill("#sa-firma", "Probe GmbH"); await g2.fill("#sa-name", "Paula Probe"); await g2.fill("#sa-mail", "paula@probe.example");
await g2.fill("#sa-tel", "0201 1"); await g2.fill("#sa-rech", "Probe GmbH\nWeg 1\n45127 Essen"); await g2.fill("#sa-kdnr", "TEST-1002");
await g2.fill("#sa-pw", "probe-passwort-1"); await g2.check("#sa-agb"); await g2.check("#sa-ds");
await g2.click("#shpGastForm button[type=submit]"); await g2.waitForSelector(".shp-best");
const idGast = (await g2.locator(".shp-best-kopf h2").textContent()).trim();
ok(/^BK/.test(idGast), "Gast-Anfrage gespeichert: " + idGast);

// 4. Admin ordnet TEST-1002 zu → simulierte Übertragung
await a.click("#shopNeu"); await a.waitForSelector("#shopTabs button"); await a.click('#shopTabs [data-tab="antraege"]');
const karte = a.locator(`.antrag:has-text("${idGast}")`);
await karte.locator('.kunde:has-text("TEST-1002") input').waitFor();
ok(await karte.locator('.kunde:has-text("TEST-1002") input').isChecked(), "Testkunde TEST-1002 wird vorgeschlagen");
await karte.locator("[data-zuordnen]").click(); await a.waitForTimeout(800);
let ue = await adminApi("shop/uebersicht");
let b1 = ue.bestellungen.find((b) => b.id === idGast);
ok(b1 && b1.status === "gesendet" && b1.odoo && /^TEST-/.test(b1.odoo.name), "Zuordnen: Bestellung „an Odoo übertragen“ (simuliert, " + (b1 && b1.odoo && b1.odoo.name) + ")");

// 5. Kunde meldet sich an, sieht Preisliste, bestellt direkt
const k = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage(); beobachten(k, "Kunde");
await k.goto(WEB + "/de/konto/anmelden/"); await k.fill("#sl-mail", "paula@probe.example"); await k.fill("#sl-pw", "probe-passwort-1");
await k.click("#shpLogin button[type=submit]"); await k.waitForSelector(".shp-konto-kopf");
ok((await k.locator(".shp-konto-kopf").textContent()).includes("TEST-1002"), "Mein Konto zeigt Testkunde TEST-1002");
await k.goto(WEB + "/de/shop/"); await k.waitForSelector(".shp-card .shp-preis");
const preis = await k.locator('.shp-card:has([data-korb-add="990022"]) .shp-preis').textContent();
ok(preis.includes("13,05") && preis.includes("11,00"), "Preisliste −10 % (13,05 €) und Staffel ab 10 Stück (11,00 €)");
await k.screenshot({ path: "test/screenshots/42-testmodus-katalog-kunde-handy.png", fullPage: true });
await k.locator('[data-korb-add="990011"]').click();
await k.goto(WEB + "/de/shop/kasse/"); await k.waitForSelector("#shpKundeForm"); await k.check("#sk-agb");
await k.click("#shpKundeForm button[type=submit]"); await k.waitForSelector(".shp-best");
const idKunde = (await k.locator(".shp-best-kopf h2").textContent()).trim();

// 6. Admin spielt Odoo-Status nach
await a.click("#shopNeu"); await a.waitForTimeout(500); await a.click('#shopTabs [data-tab="bestellungen"]'); await a.waitForSelector(`tr:has-text("${idKunde}") [data-a="test-bestaetigt"]`);
await a.screenshot({ path: "test/screenshots/43-admin-testbestellungen.png" });
await a.click(`tr:has-text("${idKunde}") [data-a="test-bestaetigt"]`); await a.waitForTimeout(600);
await a.click(`tr:has-text("${idGast}") [data-a="test-storniert"]`); await a.waitForTimeout(600);
await k.goto(WEB + "/de/konto/"); await k.waitForSelector(".shp-best-tab");
const st = (id) => k.locator(`.shp-best-tab tr:has-text("${id}") .shp-status`).textContent();
ok((await st(idKunde)) === "Bestätigt" && (await st(idGast)) === "Storniert", "Mein Konto: Bestätigt / Storniert nach Klick in /admin");
await k.screenshot({ path: "test/screenshots/44-testmodus-mein-konto-handy.png", fullPage: true });

// 7. Suchmaschinen: Testartikel nicht in der Sitemap, Artikelseite noindex
const sm = await (await fetch(WEB + "/sitemap.xml")).text();
ok(!sm.includes("/990011/"), "Testartikel nicht in der Sitemap");
const art = await (await fetch(WEB + "/de/shop/artikel/990011/")).text();
ok(/<meta name="robots" content="noindex/.test(art), "Testartikel-Seite ist noindex");

// 8. Testdaten entfernen
await a.click('#shopTabs [data-tab="testen"]'); await a.waitForSelector('[data-test="aus"]');
a.once("dialog", (d) => d.accept()); await a.click('[data-test="aus"]'); await a.waitForSelector('[data-test="an"]');
ue = await adminApi("shop/uebersicht");
ok(ue.bestellungen.length === 0 && ue.konten.length === 0 && ue.antraege.length === 0 && ue.zahlen.artikel === 0 && ue.zahlen.kunden === 0, "„Testdaten entfernen“: Artikel, Kunden, Bestellungen, Anträge und Konten weg");
const kat = await (await fetch(WEB + "/api/shop")).json();
ok(kat.produkte.length === 0, "Katalog wieder leer");
const login = await (await fetch(WEB + "/api/konto/anmelden", { method: "POST", headers: { "Content-Type": "application/json", Origin: WEB }, body: JSON.stringify({ email: "paula@probe.example", passwort: "probe-passwort-1" }) })).status;
ok(login !== 200, "Testkonto kann sich nicht mehr anmelden");

// 9. Zurück zur Übersicht und in den Baukasten
await a.click("#shopZu"); await a.waitForSelector("#v-auswahl:not([hidden])");
ok(true, "„Schließen“ im Shop-Bereich führt zurück zur Übersicht");
await a.screenshot({ path: "test/screenshots/45-admin-uebersicht.png" });
await a.click('[data-ziel="baukasten"]'); await a.waitForSelector("#v-baukasten:not([hidden])");
await a.click("#zurUebersicht"); await a.waitForSelector("#v-auswahl:not([hidden])");
ok(true, "Baukasten öffnen und über das B-Logo zurück zur Übersicht");
const am = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage(); beobachten(am, "Admin Handy");
await am.context().addCookies((await a.context().cookies()));
await am.goto(WEB + "/admin/"); await am.waitForSelector("#v-auswahl:not([hidden])");
await am.screenshot({ path: "test/screenshots/46-admin-uebersicht-handy.png", fullPage: true });

ok(konsole.length === 0, "Keine Konsolenfehler" + (konsole.length ? ":\n  " + konsole.join("\n  ") : ""));
await browser.close();
console.log(fehlerZahl ? `\n${fehlerZahl} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(fehlerZahl ? 1 : 0);
