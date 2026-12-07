// Bickers Website – Online-Shop (Katalog, Kundenkonten, Bestellungen) mit Odoo im Hintergrund
//
// Odoo ist nur das System im Hintergrund. Die Website ruft die Odoo-API NIE auf, es gibt keinen
// API-Schlüssel. Daten fließen ausschließlich über Webhooks:
//
//   Odoo → Website  POST /api/odoo/eingang/<ODOO_EINGANG_TOKEN>
//                   Automatisierungsregeln in Odoo mit der Aktion „Webhook-Benachrichtigung senden“
//                   (Artikel, Kategorien, Preislisten, Preisregeln, Webshop-Kunden, Aufträge).
//   Website → Odoo  POST an ODOO_BESTELL_URL (Odoo-Regel mit Auslöser „Bei Webhook“), nur Bestellungen.
//                   Odoo legt daraus ein unbestätigtes Angebot an (Code: odoo/bestellung-empfangen.py).
//
// Öffentliche Adressen:
//   GET  /api/shop                 Katalog ohne Preise (Gäste und Kunden)
//   GET  /api/shop/preise          Preise des angemeldeten, zugeordneten Kunden
//   GET  /api/shop/bild/<id>       Produktbild (vom Worker aus Odoo geholt und zwischengespeichert)
//   POST /api/shop/bestellen       Bestellung eines angemeldeten Kunden → sofort an Odoo
//   POST /api/shop/anfrage         Gast: Bestellanfrage + optional Kontoantrag (bleibt auf der Website)
//   GET  /api/konto, POST /api/konto/{anmelden,abmelden,passwort,passwort-vergessen,passwort-setzen}
// Verwaltung (nur Rolle „admin“, Anmeldung aus worker/admin.js):
//   /admin/api/shop/…  Anträge zuordnen/ablehnen, Konten, Bestellungen, Datenstand, Warnungen
//
// Alle Daten liegen im Durable Object „ShopSpeicher“ (eine Instanz, stark konsistent).
// Secrets: ODOO_EINGANG_TOKEN, ODOO_BESTELL_URL, ODOO_BESTELL_SECRET, optional MAIL_API_KEY (siehe SHOP.md).

import { DurableObject } from "cloudflare:workers";
import { EmailMessage } from "cloudflare:email";
import { adminSitzung, passwortHash, gleich, sha256, b64url, zufall } from "./admin.js";
import { anzeigePreise, regelNichtUnterstuetzt, HINWEIS_UNSICHER } from "./shop-preise.js";
import { mailAnKunde, kundenMailAktiv } from "./shop-mail.js";
import { ADRESSEN } from "../uebersetzung/adressen.js";

const COOKIE = "bk_kunde";
const SITZUNG_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_MS = 72 * 60 * 60 * 1000;
const MAX_FEHLVERSUCHE = 5;
const SPERRE_MS = 15 * 60 * 1000;
const MAX_ANFRAGEN_STUNDE = 6; // Gast-Anfragen je IP und Stunde
const MAX_EINGANG_BYTES = 256 * 1024;
const MAX_POSITIONEN = 60;
const MAX_MENGE = 9999;
const MIN_PASSWORT = 10;
const ABGELEHNT_LOESCHEN_MS = 30 * 24 * 60 * 60 * 1000;
const WARTEZEITEN_MIN = [1, 5, 15, 60, 180, 720, 1440]; // Abstand der Wiederholungen beim Senden an Odoo
const MAX_SENDEVERSUCHE = WARTEZEITEN_MIN.length + 1;
const TAG_MS = 24 * 60 * 60 * 1000;
const VERTRIEB = "sales@bickers.de";
const ABSENDER = "website@formular.bickers.de";

// ---------------------------------------------------------------------------
// Empfang: Felder, die aus Odoo übernommen werden (alles andere wird verworfen)
// ---------------------------------------------------------------------------

const zahl = (v) => { const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v; return Number.isInteger(n) && n > 0 ? n : null; };
const m2o = (v) => Array.isArray(v) ? zahl(v[0]) : v && typeof v === "object" ? zahl(v.id) : zahl(v);
const m2m = (v) => Array.isArray(v) ? v.map((x) => (Array.isArray(x) && x.length === 3 && x[0] === 6 ? x[2] : [x])).flat().map(m2o).filter(Boolean) : [];
const bool = (v) => (v === true || v === "true" || v === 1 ? true : v === false || v === "false" || v === 0 ? false : undefined);
const nummer = (v) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
function text(v, max = 500) {
  if (v === false || v === null || v === undefined) return "";
  if (typeof v === "object" && !Array.isArray(v)) v = v.de_DE || v.en_US || Object.values(v)[0] || ""; // übersetzbares Feld als JSON
  return String(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").slice(0, max).trim();
}
const datum = (v) => (typeof v === "string" && /^\d{4}-\d\d-\d\d([ T]\d\d:\d\d(:\d\d)?)?/.test(v) ? v.slice(0, 19) : null);
function setzen(ziel, schluessel, wert) { if (wert !== undefined) ziel[schluessel] = wert; }
const hat = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const MODELLE = {
  "product.template": {
    praefix: "p:", bereich: "produkte",
    felder: ["id", "name", "default_code", "description_sale", "list_price", "is_published", "sale_ok", "active", "public_categ_ids", "website_sequence", "write_date", "categ_id"],
    uebernehmen(r, alt) {
      const n = { ...alt };
      if (hat(r, "name")) n.name = text(r.name, 200);
      if (hat(r, "default_code")) n.code = text(r.default_code, 64);
      if (hat(r, "description_sale")) n.beschreibung = text(r.description_sale, 3000);
      if (hat(r, "list_price")) setzen(n, "preis", nummer(r.list_price));
      if (hat(r, "is_published")) setzen(n, "veroeffentlicht", bool(r.is_published));
      if (hat(r, "sale_ok")) setzen(n, "verkaufbar", bool(r.sale_ok));
      if (hat(r, "active")) setzen(n, "aktiv", bool(r.active));
      if (hat(r, "public_categ_ids")) n.kategorien = m2m(r.public_categ_ids);
      if (hat(r, "website_sequence")) setzen(n, "seq", nummer(r.website_sequence));
      if (hat(r, "write_date")) n.geaendert = datum(r.write_date) || n.geaendert || null;
      if (hat(r, "categ_id")) n.interneKat = m2o(r.categ_id);
      return n;
    },
  },
  "product.public.category": {
    praefix: "k:", bereich: "kategorien", felder: ["id", "name", "sequence"],
    uebernehmen(r, alt) { const n = { ...alt }; if (hat(r, "name")) n.name = text(r.name, 120); if (hat(r, "sequence")) setzen(n, "seq", nummer(r.sequence)); return n; },
  },
  "product.category": {
    praefix: "ik:", bereich: "produktkategorien", felder: ["id", "name", "parent_id"],
    uebernehmen(r, alt) { const n = { ...alt }; if (hat(r, "name")) n.name = text(r.name, 120); if (hat(r, "parent_id")) n.eltern = m2o(r.parent_id); return n; },
  },
  "product.pricelist": {
    praefix: "pl:", bereich: "preislisten", felder: ["id", "name", "active", "currency_id"],
    uebernehmen(r, alt) {
      const n = { ...alt };
      if (hat(r, "name")) n.name = text(r.name, 120);
      if (hat(r, "active")) setzen(n, "aktiv", bool(r.active));
      if (hat(r, "currency_id")) n.waehrung = Array.isArray(r.currency_id) ? text(r.currency_id[1], 8) : n.waehrung || null;
      return n;
    },
  },
  "product.pricelist.item": {
    praefix: "pr:", bereich: "preisregeln",
    felder: ["id", "pricelist_id", "applied_on", "categ_id", "product_tmpl_id", "product_id", "min_quantity", "date_start", "date_end", "compute_price", "fixed_price", "percent_price", "base", "base_pricelist_id", "active"],
    uebernehmen(r, alt) {
      const n = { ...alt };
      if (hat(r, "pricelist_id")) n.liste = m2o(r.pricelist_id);
      if (hat(r, "applied_on")) n.gilt = text(r.applied_on, 40);
      if (hat(r, "categ_id")) n.kat = m2o(r.categ_id);
      if (hat(r, "product_tmpl_id")) n.artikel = m2o(r.product_tmpl_id);
      if (hat(r, "product_id")) n.variante = m2o(r.product_id);
      if (hat(r, "min_quantity")) setzen(n, "min", nummer(r.min_quantity));
      if (hat(r, "date_start")) n.von = datum(r.date_start);
      if (hat(r, "date_end")) n.bis = datum(r.date_end);
      if (hat(r, "compute_price")) n.art = text(r.compute_price, 20);
      if (hat(r, "fixed_price")) setzen(n, "fest", nummer(r.fixed_price));
      if (hat(r, "percent_price")) setzen(n, "prozent", nummer(r.percent_price));
      if (hat(r, "base")) n.basis = text(r.base, 30) || null;
      if (hat(r, "base_pricelist_id")) n.basisListe = m2o(r.base_pricelist_id);
      if (hat(r, "active")) setzen(n, "aktiv", bool(r.active));
      if (n.gilt === "1_product" && !n.artikel && n.vorlage) n.artikel = n.vorlage;
      return n;
    },
  },
  // Nur Kontakte mit dem Schlagwort „Webshop“ (Filter in der Odoo-Regel) und nur diese Felder:
  // keine Adressen, keine E-Mail-Adressen.
  "res.partner": {
    praefix: "kd:", bereich: "kunden", felder: ["id", "ref", "name", "property_product_pricelist", "active"],
    uebernehmen(r, alt) {
      const n = { ...alt };
      if (hat(r, "ref")) n.ref = text(r.ref, 40);
      if (hat(r, "name")) n.name = text(r.name, 200);
      if (hat(r, "property_product_pricelist")) n.liste = m2o(r.property_product_pricelist);
      if (hat(r, "active")) setzen(n, "aktiv", bool(r.active));
      return n;
    },
  },
  "sale.order": { praefix: null, bereich: "auftraege", felder: ["id", "name", "state", "client_order_ref"] },
};
const MODELL_NAMEN = { "product.template": "Artikel", "product.public.category": "Shop-Kategorien", "product.category": "Produktkategorien", "product.pricelist": "Preislisten", "product.pricelist.item": "Preisregeln", "res.partner": "Webshop-Kunden", "sale.order": "Aufträge" };

const BESTELL_ID = /BK\d{6}-[A-Z2-7]{5}/;
// ---- Testmodus (nur /admin): Beispieldaten, damit der Shop ohne Odoo durchgeklickt werden kann.
// IDs ab 990000, damit sie nicht mit echten Odoo-IDs zusammenfallen. Bestellungen von Testkunden gehen
// nicht an Odoo; die Website simuliert die Rückmeldung (siehe senden()).
const TEST_AB = 990000;
const TEST_LISTE = [990001, "Testpreisliste Händler (−10 %)"];
// Testartikel aus dem Sortiment der Website (index.html: mechanische Klebepistolen, SORT „klebesticks“).
// Namen, Artikelnummern und Bilder wie auf der Website; Preise sind TESTPREISE (Odoo liefert später die echten).
const TEST_PISTOLEN = [
  ["Bickers Exakt VE-192", "VE-192", 39.9, "img/mech192.webp", "Leichte, handliche Klebepistole für den täglichen Einsatz. Arbeitstemperatur 190 °C mit Überhitzungsschutz, 100 W Heizleistung, für Klebesticks Ø 11,3 mm."],
  ["Bickers Exakt VE-212", "VE-212", 59.9, "img/mech212.webp", "Klebepistole mit Temperaturregler von 120 bis 220 °C, 220 W Heizleistung, Dosiermengenbegrenzer, für Klebesticks Ø 11,3 mm."],
  ["Bickers Exakt VE-230", "VE-230", 79.9, "img/mech230.webp", "Leistungsstarke Klebepistole mit Temperaturregler von 130 bis 230 °C, 300 W Heizleistung, großer abnehmbarer Ständer, für Klebesticks Ø 11,3 mm."],
  ["Bickers Super-306", "Super-306", 169.0, "img/mech306.webp", "Industrieklebepistole mit 600 W und Temperaturregler von 140 bis 230 °C, für Klebesticks Ø 18,3 mm."],
  ["Bickers MS-250", "MS-250", 690.0, "img/pn-ms250.webp", "Granulatgerät mit mechanisch betätigter Handpumpe, Temperatureinstellung von 20 bis 200 °C, 600 W Heizleistung, 250 g Tankinhalt."],
];
const S11 = "Ø 11,3 × 200 mm", S18 = "Ø 18,3 × 300 mm";
// [Typ, Farbe, Größen, Ausnahmen der Artikelnummer]; Artikelnummer sonst 100 + Typ-Ziffern + 200 bzw. 300 (wie auf der Website)
const TEST_STICKS = [
  ["039-KF", "klar", [S11]], ["040", "gelblich", [S11, S18]], ["041-H", "transparent", [S11, S18], { [S11]: "10041203" }],
  ["041-K", "klar", [S11, S18], { [S18]: "10041305" }], ["042", "braun", [S11, S18]], ["043", "weiß", [S11, S18]],
  ["044", "grau", [S11, S18]], ["045", "schwarz", [S11, S18]], ["046", "bernstein", [S11, S18]], ["047", "grün", [S11]],
  ["048", "gelb", [S11]], ["049", "blau", [S11]], ["050", "rot", [S11]], ["052-B", "transparent", [S11]],
  ["053-A", "transparent", [S11, S18]], ["054", "orange", [S11, S18]], ["061 Polyamid", "natur", [S11], { [S11]: "10061090" }],
];
const TEST_ARTIKEL = [
  ...TEST_PISTOLEN.map(([name, code, preis, bild, text], i) => ({ id: 990011 + i, name, default_code: code, list_price: preis, description_sale: text, public_categ_ids: [990001], website_sequence: i + 1, bild })),
  ...TEST_STICKS.flatMap(([typ, farbe, groessen, ex = {}]) => groessen.map((g) => ({ typ, farbe, g, art: ex[g] || "100" + typ.slice(1, 3) + (g === S11 ? "200" : "300") })))
    .map(({ typ, farbe, g, art }, i) => ({
      id: 990021 + i, name: `Klebestick ${typ} ${farbe}, ${g}`, default_code: art, list_price: typ.includes("Polyamid") ? 34.9 : g === S11 ? 14.5 : 19.9,
      description_sale: `Bickers Schmelzklebstoff-Stick, Farbe ${farbe}, ${g}. Passend für ${g === S11 ? "Bickers Exakt VE-192, VE-212 und VE-230" : "Bickers Super-306"}.`,
      public_categ_ids: [g === S11 ? 990002 : 990003], website_sequence: 100 + i, bild: "img/sch-sticks.webp",
    })),
];
const TEST_STAFFEL_ID = 990022; // Klebestick 040 gelblich, Ø 11,3 × 200 mm
const TEST_DATEN = {
  "product.public.category": [
    { id: 990001, name: "Mechanische Klebepistolen", sequence: 1 },
    { id: 990002, name: "Klebesticks Ø 11,3 mm", sequence: 2 },
    { id: 990003, name: "Klebesticks Ø 18,3 mm", sequence: 3 },
  ],
  "product.template": TEST_ARTIKEL.map((p) => ({ ...p, is_published: true, sale_ok: true, active: true, write_date: "2026-12-07 12:00:00" })),
  "product.pricelist": [{ id: TEST_LISTE[0], name: TEST_LISTE[1], active: true, currency_id: [1, "EUR"] }],
  "product.pricelist.item": [
    { id: 990001, pricelist_id: TEST_LISTE, applied_on: "3_global", compute_price: "percentage", percent_price: 10, base: "list_price", min_quantity: 0, active: true },
    { id: 990002, pricelist_id: TEST_LISTE, applied_on: "1_product", product_tmpl_id: [TEST_STAFFEL_ID, "Klebestick 040"], compute_price: "fixed", fixed_price: 11, min_quantity: 10, active: true },
  ],
  "res.partner": [
    { id: 990101, ref: "TEST-1001", name: "Testkunde Listenpreis GmbH", property_product_pricelist: false, active: true },
    { id: 990102, ref: "TEST-1002", name: "Testkunde Preisliste GmbH", property_product_pricelist: TEST_LISTE, active: true },
  ],
};
// Alte Test-IDs (frühere Testdaten), damit „Testdaten entfernen“ auch sie erwischt
const TEST_ALT = { "product.template": [990011, 990012, 990013], "product.public.category": [990001, 990002] };
const istTestBestellung = (b) => !!b && ((b.kunde && b.kunde >= TEST_AB) || (b.positionen || []).some((p) => p.id >= TEST_AB));

const sichtbar = (p) => p && p.veroeffentlicht === true && p.verkaufbar !== false && p.aktiv !== false && !!p.name;
const bestellbarerKunde = (k) => !!(k && k.ref && k.aktiv !== false);

function neueBestellId() {
  const d = new Date(), z = (n) => String(n).padStart(2, "0");
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", r = zufall(5);
  return `BK${String(d.getUTCFullYear()).slice(2)}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}-${[...r].map((x) => A[x & 31]).join("")}`;
}

function kundenStatus(b) {
  if (b.status === "verworfen" || (b.odoo && b.odoo.state === "cancel")) return "storniert";
  if (b.odoo && ["sale", "done"].includes(b.odoo.state)) return "bestaetigt";
  return "eingegangen";
}

// ---------------------------------------------------------------------------
// Durable Object
// ---------------------------------------------------------------------------

export class ShopSpeicher extends DurableObject {
  async g(k, s) { const v = await this.ctx.storage.get(k); return v === undefined ? s : v; }
  async p(k, v) { await this.ctx.storage.put(k, v); }
  async d(k) { await this.ctx.storage.delete(k); }
  async alle(praefix) { return [...(await this.ctx.storage.list({ prefix: praefix })).values()]; }

  // ---- Empfang aus Odoo ----------------------------------------------------
  async eingang(eintraege, aktion, felderGesehen) {
    let angenommen = 0, verworfen = 0;
    const jetzt = Date.now();
    const bereiche = {};
    for (const { modell, r } of eintraege) {
      const M = MODELLE[modell];
      const id = zahl(r.id) || zahl(r._id);
      if (!M || !id) { verworfen++; continue; }
      bereiche[modell] = (bereiche[modell] || 0) + 1;
      if (modell === "sale.order") { (await this.auftragEingang(id, r)) ? angenommen++ : verworfen++; continue; }
      const key = M.praefix + id;
      const loeschen = aktion === "loeschen" || (modell === "res.partner" && (aktion === "entfernt" || bool(r.active) === false));
      if (loeschen) { await this.d(key); angenommen++; continue; }
      const alt = (await this.g(key, null)) || { id };
      await this.p(key, { ...M.uebernehmen(r, alt), id, empfangen: jetzt });
      angenommen++;
    }
    const stand = await this.g("stand", {});
    for (const [modell, n] of Object.entries(bereiche)) {
      stand[modell] = { zeit: jetzt, anzahl: ((stand[modell] && stand[modell].anzahl) || 0) + n, aktion: aktion || "aktualisiert", felder: felderGesehen[modell] || [] };
    }
    await this.p("stand", stand);
    return { angenommen, verworfen };
  }

  async auftragEingang(odooId, r) {
    const m = String(text(r.client_order_ref, 200)).match(BESTELL_ID);
    const bestId = m ? m[0] : await this.g("so:" + odooId, null);
    if (!bestId) return false;
    const b = await this.g("best:" + bestId, null);
    if (!b) return false;
    b.odoo = { ...(b.odoo || {}), id: odooId };
    if (hat(r, "name")) b.odoo.name = text(r.name, 40);
    if (hat(r, "state")) b.odoo.state = text(r.state, 20);
    b.odoo.zeit = Date.now();
    if (b.status !== "gesendet" && b.status !== "verworfen") { b.status = "gesendet"; await this.d("offen:" + bestId); }
    await this.p("best:" + bestId, b);
    await this.p("so:" + odooId, bestId);
    return true;
  }

  // ---- Katalog und Preise --------------------------------------------------
  async katalog() {
    const produkte = (await this.alle("p:")).filter(sichtbar);
    const kats = await this.alle("k:");
    const genutzt = new Set(produkte.flatMap((p) => p.kategorien || []));
    const kategorien = kats.filter((k) => genutzt.has(k.id) && k.name).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.name.localeCompare(b.name, "de"))
      .map((k) => ({ id: k.id, name: k.name }));
    const katName = Object.fromEntries(kats.map((k) => [k.id, k.name]));
    const liste = produkte
      .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.name.localeCompare(b.name, "de"))
      .map((p) => ({
        id: p.id, name: p.name, code: p.code || "", beschreibung: p.beschreibung || "", ...(p.test ? { test: true } : {}),
        kategorien: (p.kategorien || []).filter((k) => katName[k]).map((k) => ({ id: k, name: katName[k] })),
        bild: `/api/shop/bild/${p.id}` + (p.geaendert ? "?v=" + encodeURIComponent(p.geaendert.replace(/\D/g, "")) : ""),
      }));
    const stand = await this.g("stand", {});
    return { stand: stand["product.template"] ? stand["product.template"].zeit : null, kategorien, produkte: liste };
  }
  async artikelKurz(id) { const p = await this.g("p:" + id, null); return sichtbar(p) ? { name: p.name, beschreibung: (p.beschreibung || "").replace(/\s+/g, " ").slice(0, 160), test: !!p.test } : null; }
  async produktSichtbar(id) { const p = await this.g("p:" + id, null); return sichtbar(p) ? { geaendert: p.geaendert || "", test: !!p.test, testBild: p.testBild || null, name: p.name } : null; }

  async preiseFuer(kontoId) {
    const k = await this.g("konto:" + kontoId, null);
    if (!k || k.status !== "aktiv") return { bestellbar: false };
    const kunde = await this.g("kd:" + k.kunde, null);
    if (!bestellbarerKunde(kunde)) return { bestellbar: false, grund: "kunde-entfernt" };
    const produkte = (await this.alle("p:")).filter(sichtbar);
    let liste = null, regeln = [];
    if (kunde.liste) {
      liste = (await this.g("pl:" + kunde.liste, null)) || { id: kunde.liste, fehlt: true };
      regeln = (await this.alle("pr:")).filter((r) => r.liste === kunde.liste && r.aktiv !== false);
    }
    const eltern = Object.fromEntries((await this.alle("ik:")).map((c) => [c.id, c.eltern || null]));
    return { bestellbar: true, waehrung: (liste && liste.waehrung) || "EUR", hinweisUnsicher: HINWEIS_UNSICHER, produkte: anzeigePreise(produkte, liste, regeln, eltern) };
  }

  // ---- Fehlversuche --------------------------------------------------------
  async gesperrt(s) { const v = await this.g("versuch:" + s, null); return v && v.bis > Date.now() ? Math.ceil((v.bis - Date.now()) / 60000) : 0; }
  async fehlversuch(s, max = MAX_FEHLVERSUCHE, dauer = SPERRE_MS) {
    const v = (await this.g("versuch:" + s, null)) || { n: 0, bis: 0, ab: Date.now() };
    if (v.bis && v.bis < Date.now()) { v.n = 0; v.bis = 0; }
    v.n++; if (v.n >= max) { v.bis = Date.now() + dauer; v.n = 0; }
    v.ab = Date.now(); await this.p("versuch:" + s, v);
  }
  async erfolg(s) { await this.d("versuch:" + s); }

  // ---- Kundenkonten --------------------------------------------------------
  async anmelden(email, passwort, ip) {
    email = String(email || "").trim().toLowerCase();
    for (const s of ["ip:" + ip, "mail:" + email]) { const min = await this.gesperrt(s); if (min) return { fehler: `Zu viele Fehlversuche. Bitte in ${min} Minuten erneut versuchen.`, status: 429 }; }
    const kontoId = await this.g("mail:" + email, null);
    const k = kontoId ? await this.g("konto:" + kontoId, null) : null;
    const pruef = await passwortHash(String(passwort || ""), k ? k.salz : "00000000000000000000000000000000");
    if (!k || !gleich(pruef.hash, k.hash)) {
      await this.fehlversuch("ip:" + ip); await this.fehlversuch("mail:" + email);
      return { fehler: "E-Mail-Adresse oder Passwort ist falsch.", status: 401 };
    }
    await this.erfolg("mail:" + email);
    if (k.status === "beantragt") return { fehler: "Ihr Kundenkonto ist noch nicht freigeschaltet. Wir prüfen Ihren Antrag und melden uns bei Ihnen.", status: 403 };
    if (k.status !== "aktiv") return { fehler: "Ihr Kundenkonto ist gesperrt. Bitte wenden Sie sich an sales@bickers.de.", status: 403 };
    k.letzteAnmeldung = Date.now(); await this.p("konto:" + k.id, k);
    return { token: await this.sitzungNeu(k.id) };
  }
  async sitzungNeu(kontoId) {
    const token = b64url(zufall(32));
    await this.p("sitzung:" + (await sha256(token)), { konto: kontoId, bis: Date.now() + SITZUNG_MS });
    return token;
  }
  async sitzung(token) {
    if (!token || token.length > 100) return null;
    const s = await this.g("sitzung:" + (await sha256(token)), null);
    if (!s || s.bis < Date.now()) return null;
    const k = await this.g("konto:" + s.konto, null);
    return k && k.status === "aktiv" ? k.id : null;
  }
  async abmelden(token) { if (token) await this.d("sitzung:" + (await sha256(token))); }
  async sitzungenBeenden(kontoId) {
    const m = await this.ctx.storage.list({ prefix: "sitzung:" });
    for (const [key, s] of m) if (s.konto === kontoId) await this.d(key);
  }

  async kontoInfo(kontoId) {
    const k = await this.g("konto:" + kontoId, null);
    if (!k) return null;
    const kunde = await this.g("kd:" + k.kunde, null);
    const bestellungen = (await this.alle("best:")).filter((b) => b.konto === k.id && b.status !== "wartet")
      .sort((a, b) => b.zeit - a.zeit).slice(0, 100)
      .map((b) => ({ id: b.id, zeit: b.zeit, status: kundenStatus(b), angebot: b.odoo && b.odoo.name ? b.odoo.name : null, bestellnummer: b.bestellnummer || "", positionen: b.positionen.map((p) => ({ id: p.id, name: p.name, code: p.code, menge: p.menge })) }));
    return {
      angemeldet: true, firma: (kunde && kunde.name) || k.firma, kundennummer: (kunde && kunde.ref) || "", name: k.name, email: k.email,
      bestellbar: bestellbarerKunde(kunde), bestellungen,
    };
  }
  async passwortAendern(kontoId, alt, neu) {
    const k = await this.g("konto:" + kontoId, null); if (!k) return { fehler: "Bitte erneut anmelden." };
    const min = await this.gesperrt("pw:" + kontoId); if (min) return { fehler: `Zu viele Fehlversuche. Bitte in ${min} Minuten erneut versuchen.` };
    if (!gleich((await passwortHash(String(alt || ""), k.salz)).hash, k.hash)) { await this.fehlversuch("pw:" + kontoId); return { fehler: "Das bisherige Passwort stimmt nicht." }; }
    if (String(neu || "").length < MIN_PASSWORT) return { fehler: `Das neue Passwort muss mindestens ${MIN_PASSWORT} Zeichen lang sein.` };
    Object.assign(k, await passwortHash(String(neu))); await this.p("konto:" + k.id, k);
    return { ok: true };
  }
  async resetErzeugen(kontoId) {
    const k = await this.g("konto:" + kontoId, null); if (!k) return { fehler: "Konto nicht gefunden." };
    const token = b64url(zufall(24));
    await this.p("reset:" + (await sha256(token)), { konto: k.id, bis: Date.now() + RESET_MS });
    return { token, email: k.email, name: k.name };
  }
  async resetFuerMail(email) {
    const id = await this.g("mail:" + String(email || "").trim().toLowerCase(), null);
    const k = id ? await this.g("konto:" + id, null) : null;
    if (!k || k.status !== "aktiv") return null;
    return this.resetErzeugen(k.id);
  }
  async resetSetzen(token, neu, ip) {
    const min = await this.gesperrt("ip:" + ip); if (min) return { fehler: `Zu viele Fehlversuche. Bitte in ${min} Minuten erneut versuchen.` };
    const key = "reset:" + (await sha256(String(token || "")));
    const r = await this.g(key, null);
    if (!r || r.bis < Date.now()) { await this.fehlversuch("ip:" + ip); return { fehler: "Der Link ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen an." }; }
    if (String(neu || "").length < MIN_PASSWORT) return { fehler: `Das Passwort muss mindestens ${MIN_PASSWORT} Zeichen lang sein.` };
    const k = await this.g("konto:" + r.konto, null); if (!k) return { fehler: "Konto nicht gefunden." };
    Object.assign(k, await passwortHash(String(neu))); await this.p("konto:" + k.id, k);
    await this.d(key); await this.sitzungenBeenden(k.id);
    await this.erfolg("mail:" + k.email);
    return { ok: true, aktiv: k.status === "aktiv" };
  }

  // ---- Bestellungen --------------------------------------------------------
  async positionenPruefen(liste) {
    if (!Array.isArray(liste) || !liste.length) return { fehler: "Der Warenkorb ist leer." };
    if (liste.length > MAX_POSITIONEN) return { fehler: `Bitte höchstens ${MAX_POSITIONEN} Positionen je Bestellung.` };
    const zusammen = new Map();
    for (const x of liste) {
      const id = zahl(x && x.id), menge = Number(x && x.menge);
      if (!id || !Number.isInteger(menge) || menge < 1 || menge > MAX_MENGE) return { fehler: `Bitte gültige Mengen angeben (1 bis ${MAX_MENGE}).` };
      zusammen.set(id, Math.min(MAX_MENGE, (zusammen.get(id) || 0) + menge));
    }
    const aus = [];
    for (const [id, menge] of zusammen) {
      const p = await this.g("p:" + id, null);
      if (!sichtbar(p)) return { fehler: "Ein Artikel in Ihrem Warenkorb ist nicht mehr verfügbar. Bitte prüfen Sie den Warenkorb.", nichtVerfuegbar: id };
      aus.push({ id, name: p.name, code: p.code || "", menge });
    }
    return { positionen: aus };
  }

  async bestellen(kontoId, d) {
    const k = await this.g("konto:" + kontoId, null);
    if (!k || k.status !== "aktiv") return { fehler: "Bitte melden Sie sich erneut an.", status: 401 };
    const kunde = await this.g("kd:" + k.kunde, null);
    if (!bestellbarerKunde(kunde)) return { fehler: "Ihr Kundenkonto ist derzeit nicht für Bestellungen freigeschaltet. Bitte wenden Sie sich an sales@bickers.de.", status: 403 };
    const pos = await this.positionenPruefen(d.positionen); if (pos.fehler) return { ...pos, status: 400 };
    const b = {
      id: neueBestellId(), zeit: Date.now(), konto: k.id, kunde: kunde.id, ref: kunde.ref, firma: kunde.name,
      positionen: pos.positionen, lieferadresse: text(d.lieferadresse, 600), bemerkung: text(d.bemerkung, 2000), bestellnummer: text(d.bestellnummer, 60),
      status: "gespeichert", versuche: 0, naechster: Date.now(),
    };
    await this.p("best:" + b.id, b);
    await this.p("offen:" + b.id, b.naechster);
    await this.senden(b.id); // sofort versuchen, bei Fehlern übernimmt der Alarm
    await this.alarmPlanen();
    return { ok: true, id: b.id };
  }

  async anfrage(d, ip) {
    const min = await this.gesperrt("anfrage:" + ip);
    if (min) return { fehler: "Es wurden gerade sehr viele Anfragen gesendet. Bitte versuchen Sie es später erneut oder schreiben Sie an sales@bickers.de.", status: 429 };
    const f = {
      firma: text(d.firma, 160), ansprechpartner: text(d.ansprechpartner, 120), email: text(d.email, 254).toLowerCase(), telefon: text(d.telefon, 60),
      rechnungsadresse: text(d.rechnungsadresse, 600), lieferadresse: text(d.lieferadresse, 600), ustid: text(d.ustid, 30).toUpperCase().replace(/\s/g, ""),
      kundennummer: text(d.kundennummer, 40), bemerkung: text(d.bemerkung, 2000), bestellnummer: text(d.bestellnummer, 60),
    };
    if (!f.firma || !f.ansprechpartner || !f.telefon || !f.rechnungsadresse) return { fehler: "Bitte füllen Sie alle Pflichtfelder aus.", status: 400 };
    if (!/^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[a-z]{2,}$/i.test(f.email)) return { fehler: "Bitte geben Sie eine gültige E-Mail-Adresse an.", status: 400 };
    if (d.agb !== true || d.datenschutz !== true) return { fehler: "Bitte stimmen Sie den AGB und der Datenverarbeitung zu.", status: 400 };
    const kontoGewuenscht = d.konto === true;
    if (kontoGewuenscht && String(d.passwort || "").length < MIN_PASSWORT) return { fehler: `Das Passwort muss mindestens ${MIN_PASSWORT} Zeichen lang sein.`, status: 400 };
    const pos = await this.positionenPruefen(d.positionen); if (pos.fehler) return { ...pos, status: 400 };
    await this.fehlversuch("anfrage:" + ip, MAX_ANFRAGEN_STUNDE, 60 * 60 * 1000);

    const antragId = "A" + Date.now().toString(36).toUpperCase() + b64url(zufall(3)).toUpperCase().replace(/[^A-Z0-9]/g, "");
    let kontoId = null, kontoHinweis = "";
    if (kontoGewuenscht) {
      const vorhanden = await this.g("mail:" + f.email, null);
      if (vorhanden) kontoHinweis = "Für diese E-Mail-Adresse gibt es bereits ein Kundenkonto. Es wurde kein neues angelegt.";
      else {
        kontoId = "K" + Date.now().toString(36).toUpperCase() + b64url(zufall(3)).toUpperCase().replace(/[^A-Z0-9]/g, "");
        const { hash, salz } = await passwortHash(String(d.passwort));
        await this.p("konto:" + kontoId, { id: kontoId, email: f.email, name: f.ansprechpartner, firma: f.firma, status: "beantragt", kunde: null, hash, salz, erstellt: Date.now(), antrag: antragId });
        await this.p("mail:" + f.email, kontoId);
      }
    }
    const b = {
      id: neueBestellId(), zeit: Date.now(), konto: kontoId, antrag: antragId, kunde: null, ref: "", firma: f.firma,
      positionen: pos.positionen, lieferadresse: f.lieferadresse, bemerkung: f.bemerkung, bestellnummer: f.bestellnummer,
      status: "wartet", versuche: 0,
    };
    const a = { id: antragId, zeit: Date.now(), status: "neu", ...f, kontoGewuenscht, konto: kontoId, kontoHinweis, bestellung: b.id };
    await this.p("best:" + b.id, b);
    await this.p("antrag:" + antragId, a);
    return { ok: true, antrag: a, bestellung: b };
  }

  async senden(bestId) {
    const b = await this.g("best:" + bestId, null);
    if (!b || !["gespeichert", "wiederholen"].includes(b.status)) { await this.d("offen:" + bestId); return b; }
    const env = this.env;
    let fehler = null;
    const testKunde = b.kunde ? await this.g("kd:" + b.kunde, null) : null;
    if (testKunde && testKunde.test) { // Testmodus: nicht an Odoo senden, Rückmeldung „Angebot angelegt“ simulieren
      Object.assign(b, { status: "gesendet", gesendet: Date.now(), fehler: null, versuche: (b.versuche || 0) + 1, letzterVersuch: Date.now(),
        odoo: { id: null, name: "TEST-" + b.id.slice(-5), state: "draft", zeit: Date.now(), test: true } });
      await this.d("offen:" + b.id); await this.p("best:" + b.id, b);
      return b;
    }
    if (!env.ODOO_BESTELL_URL || !env.ODOO_BESTELL_SECRET) fehler = "ODOO_BESTELL_URL oder ODOO_BESTELL_SECRET fehlt in Cloudflare";
    else {
      const payload = {
        geheimnis: env.ODOO_BESTELL_SECRET, bestell_id: b.id, kundennummer: b.ref,
        positionen: b.positionen.map((p) => ({ produkt_id: p.id, menge: p.menge })),
        lieferadresse: b.lieferadresse || "", bemerkung: b.bemerkung || "", kunden_bestellnummer: b.bestellnummer || "", herkunft: "bickers.de",
      };
      try {
        const r = await fetch(env.ODOO_BESTELL_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
        const t = await r.text().catch(() => "");
        let j = null; try { j = JSON.parse(t); } catch {}
        if (!r.ok || (j && j.status && j.status !== "ok")) fehler = `Odoo antwortet mit HTTP ${r.status}` + (j && j.status ? ` (${String(j.status).slice(0, 40)})` : "");
      } catch (e) { fehler = "Odoo nicht erreichbar: " + String((e && e.message) || e).slice(0, 120); }
    }
    b.versuche = (b.versuche || 0) + 1;
    b.letzterVersuch = Date.now();
    if (!fehler) { b.status = "gesendet"; b.gesendet = Date.now(); b.fehler = null; await this.d("offen:" + b.id); }
    else if (b.versuche >= MAX_SENDEVERSUCHE) { b.status = "fehler"; b.fehler = fehler; await this.d("offen:" + b.id); console.error(`Bestellung ${b.id}: endgültig nicht an Odoo übertragen: ${fehler}`); }
    else { b.status = "wiederholen"; b.fehler = fehler; b.naechster = Date.now() + WARTEZEITEN_MIN[b.versuche - 1] * 60000; await this.p("offen:" + b.id, b.naechster); console.warn(`Bestellung ${b.id}: ${fehler}. Neuer Versuch ${new Date(b.naechster).toISOString()}`); }
    await this.p("best:" + b.id, b);
    return b;
  }

  async alarmPlanen() {
    const offen = await this.ctx.storage.list({ prefix: "offen:" });
    let naechster = ((await this.g("aufgeraeumt", 0)) || 0) + TAG_MS;
    for (const t of offen.values()) naechster = Math.min(naechster, t);
    await this.ctx.storage.setAlarm(Math.max(naechster, Date.now() + 1000));
  }

  async alarm() {
    const offen = await this.ctx.storage.list({ prefix: "offen:" });
    for (const [key, t] of offen) if (t <= Date.now()) await this.senden(key.slice(6));
    if (((await this.g("aufgeraeumt", 0)) || 0) + TAG_MS <= Date.now()) await this.aufraeumen();
    await this.alarmPlanen();
  }

  /** Abgelehnte Anträge nach 30 Tagen löschen, abgelaufene Sitzungen, Links und Sperren entfernen */
  async aufraeumen() {
    const jetzt = Date.now();
    for (const a of await this.alle("antrag:")) {
      if (a.status === "abgelehnt" && a.entschieden && a.entschieden + ABGELEHNT_LOESCHEN_MS < jetzt) await this.antragLoeschen(a.id);
    }
    for (const [key, v] of await this.ctx.storage.list({ prefix: "sitzung:" })) if (v.bis < jetzt) await this.d(key);
    for (const [key, v] of await this.ctx.storage.list({ prefix: "reset:" })) if (v.bis < jetzt) await this.d(key);
    for (const [key, v] of await this.ctx.storage.list({ prefix: "versuch:" })) if ((v.bis || 0) < jetzt && (v.ab || 0) + TAG_MS < jetzt) await this.d(key);
    await this.p("aufgeraeumt", jetzt);
  }

  // ---- Verwaltung ----------------------------------------------------------
  async uebersicht() {
    const [antraege, konten, bestellungen, kunden, regeln, listen, produkte] = await Promise.all(["antrag:", "konto:", "best:", "kd:", "pr:", "pl:", "p:"].map((x) => this.alle(x)));
    const kundeVon = Object.fromEntries(kunden.map((k) => [k.id, k]));
    const listeVon = Object.fromEntries(listen.map((l) => [l.id, l]));
    const warnungen = [];
    for (const r of regeln) {
      if (r.aktiv === false || !r.liste) continue;
      const grund = regelNichtUnterstuetzt(r);
      if (grund) warnungen.push({ art: "preisregel", text: `Preisliste „${(listeVon[r.liste] || {}).name || "#" + r.liste}“, Regel #${r.id}: ${grund}. Betroffene Kunden sehen den Listenpreis mit dem Hinweis „${HINWEIS_UNSICHER}“.` });
    }
    if (regeln.some((r) => r.gilt === "2_product_category") && produkte.some((p) => sichtbar(p) && !p.interneKat)) warnungen.push({ art: "preisregel", text: "Es gibt Kategorie-Preisregeln, aber für einige Artikel fehlt die Produktkategorie (Feld categ_id in der Artikel-Regel mitsenden)." });
    for (const k of kunden) if (k.liste && !listeVon[k.liste]) warnungen.push({ art: "preisliste", text: `Kunde ${k.ref || "#" + k.id} (${k.name}): Preisliste #${k.liste} liegt der Website nicht vor. Abgleich der Preislisten ausführen.` });
    for (const k of kunden) if (!k.ref) warnungen.push({ art: "kunde", text: `Webshop-Kunde „${k.name}“ (#${k.id}) hat keine Kundennummer (Feld „Referenz“) und kann nicht zugeordnet werden.` });
    for (const k of konten) if (k.status === "aktiv" && !bestellbarerKunde(kundeVon[k.kunde])) warnungen.push({ art: "konto", text: `Konto ${k.email}: Der zugeordnete Odoo-Kunde ist nicht mehr als Webshop-Kunde markiert. Das Konto kann nicht bestellen.` });
    for (const b of bestellungen) if (b.status === "fehler") warnungen.push({ art: "bestellung", text: `Bestellung ${b.id} konnte nicht an Odoo übertragen werden: ${b.fehler || "unbekannter Fehler"}` });

    const stand = await this.g("stand", {});
    return {
      antraege: antraege.sort((a, b) => b.zeit - a.zeit).map((a) => ({ ...a, bestellungDaten: bestellungen.find((b) => b.id === a.bestellung) || null })),
      konten: konten.sort((a, b) => b.erstellt - a.erstellt).map((k) => ({ id: k.id, email: k.email, name: k.name, firma: k.firma, status: k.status, erstellt: k.erstellt, letzteAnmeldung: k.letzteAnmeldung || null, kunde: k.kunde ? { id: k.kunde, ...(kundeVon[k.kunde] ? { ref: kundeVon[k.kunde].ref, name: kundeVon[k.kunde].name } : { entfernt: true }) } : null })),
      bestellungen: bestellungen.filter((b) => b.status !== "wartet").sort((a, b) => b.zeit - a.zeit).slice(0, 200),
      stand: Object.keys(MODELLE).map((m) => ({ modell: m, name: MODELL_NAMEN[m], ...(stand[m] || {}) })),
      zahlen: { artikel: produkte.filter(sichtbar).length, kunden: kunden.length, preislisten: listen.length, preisregeln: regeln.length },
      warnungen,
      mailDienst: kundenMailAktiv(this.env),
      bestellUrl: !!(this.env.ODOO_BESTELL_URL && this.env.ODOO_BESTELL_SECRET),
      eingangToken: !!this.env.ODOO_EINGANG_TOKEN,
      testmodus: !!(await this.g("kd:990101", null)),
    };
  }

  async kundenSuche(q) {
    q = String(q || "").trim().toLowerCase();
    const kunden = await this.alle("kd:");
    const treffer = kunden.filter((k) => !q || (k.ref || "").toLowerCase().includes(q) || (k.name || "").toLowerCase().includes(q));
    treffer.sort((a, b) => Number((b.ref || "").toLowerCase() === q) - Number((a.ref || "").toLowerCase() === q) || (a.ref || "").localeCompare(b.ref || "", "de", { numeric: true }));
    const listen = Object.fromEntries((await this.alle("pl:")).map((l) => [l.id, l.name]));
    return treffer.slice(0, 25).map((k) => ({ id: k.id, ref: k.ref, name: k.name, preisliste: k.liste ? listen[k.liste] || `#${k.liste} (fehlt)` : null }));
  }

  async zuordnen(antragId, kundeId, kontoAktiv) {
    const a = await this.g("antrag:" + antragId, null);
    if (!a || a.status !== "neu") return { fehler: "Der Antrag ist nicht mehr offen." };
    const kunde = await this.g("kd:" + zahl(kundeId), null);
    if (!bestellbarerKunde(kunde)) return { fehler: "Dieser Kunde ist nicht (mehr) als Webshop-Kunde mit Kundennummer bekannt." };
    let konto = a.konto ? await this.g("konto:" + a.konto, null) : null;
    if (konto && konto.status === "beantragt") {
      if (kontoAktiv) { konto.status = "aktiv"; konto.kunde = kunde.id; konto.freigegeben = Date.now(); await this.p("konto:" + konto.id, konto); }
      else { await this.kontoEntfernen(konto.id); konto = null; }
    }
    const b = await this.g("best:" + a.bestellung, null);
    if (b && b.status === "wartet") {
      Object.assign(b, { kunde: kunde.id, ref: kunde.ref, firma: kunde.name, konto: konto && konto.status === "aktiv" ? konto.id : null, status: "gespeichert", naechster: Date.now(), versuche: 0 });
      await this.p("best:" + b.id, b); await this.p("offen:" + b.id, b.naechster);
    }
    Object.assign(a, { status: "zugeordnet", kunde: { id: kunde.id, ref: kunde.ref, name: kunde.name }, entschieden: Date.now(), kontoAktiviert: !!(konto && konto.status === "aktiv") });
    await this.p("antrag:" + a.id, a);
    const gesendet = b ? await this.senden(b.id) : null;
    await this.alarmPlanen();
    return { ok: true, antrag: a, bestellStatus: gesendet ? gesendet.status : null };
  }

  async ablehnen(antragId, grund) {
    const a = await this.g("antrag:" + antragId, null);
    if (!a || a.status !== "neu") return { fehler: "Der Antrag ist nicht mehr offen." };
    if (a.konto) { const k = await this.g("konto:" + a.konto, null); if (k && k.status === "beantragt") await this.kontoEntfernen(k.id); }
    const b = await this.g("best:" + a.bestellung, null);
    if (b) { b.status = "verworfen"; await this.p("best:" + b.id, b); await this.d("offen:" + b.id); }
    Object.assign(a, { status: "abgelehnt", grund: text(grund, 1000), entschieden: Date.now() });
    await this.p("antrag:" + a.id, a);
    await this.alarmPlanen();
    return { ok: true, antrag: a };
  }

  async antragLoeschen(antragId) {
    const a = await this.g("antrag:" + antragId, null); if (!a) return { ok: true };
    const b = await this.g("best:" + a.bestellung, null);
    if (b && (b.status === "wartet" || b.status === "verworfen")) await this.d("best:" + b.id);
    if (a.konto) { const k = await this.g("konto:" + a.konto, null); if (k && k.status === "beantragt") await this.kontoEntfernen(k.id); }
    await this.d("antrag:" + antragId);
    return { ok: true };
  }

  async testdaten(an) {
    if (an) {
      for (const [modell, ids] of Object.entries(TEST_ALT)) for (const id of ids) { const r = await this.g(MODELLE[modell].praefix + id, null); if (r && r.test) await this.d(MODELLE[modell].praefix + id); }
      for (const [modell, saetze] of Object.entries(TEST_DATEN)) {
        const M = MODELLE[modell];
        for (const r of saetze) { const key = M.praefix + r.id; await this.p(key, { ...M.uebernehmen(r, { id: r.id }), id: r.id, test: true, ...(r.bild ? { testBild: r.bild } : {}), empfangen: Date.now() }); }
      }
      return { ok: true, test: true };
    }
    for (const [modell, saetze] of Object.entries(TEST_DATEN)) for (const r of saetze) await this.d(MODELLE[modell].praefix + r.id);
    for (const [modell, ids] of Object.entries(TEST_ALT)) for (const id of ids) { const r = await this.g(MODELLE[modell].praefix + id, null); if (r && r.test) await this.d(MODELLE[modell].praefix + id); }
    let bestellungen = 0, konten = 0, antraege = 0;
    const testBest = new Set();
    for (const b of await this.alle("best:")) if (istTestBestellung(b)) { testBest.add(b.id); await this.d("best:" + b.id); await this.d("offen:" + b.id); bestellungen++; }
    for (const a of await this.alle("antrag:")) {
      if (!testBest.has(a.bestellung) && !(a.kunde && a.kunde.id >= TEST_AB)) continue;
      if (a.konto) { await this.kontoEntfernen(a.konto); konten++; }
      await this.d("antrag:" + a.id); antraege++;
    }
    for (const k of await this.alle("konto:")) if (k.kunde && k.kunde >= TEST_AB) { await this.kontoEntfernen(k.id); konten++; }
    await this.alarmPlanen();
    return { ok: true, test: false, bestellungen, konten, antraege };
  }

  async kontoEntfernen(kontoId) {
    const k = await this.g("konto:" + kontoId, null); if (!k) return;
    await this.sitzungenBeenden(k.id);
    if ((await this.g("mail:" + k.email, null)) === k.id) await this.d("mail:" + k.email);
    await this.d("konto:" + k.id);
  }

  async kontoAktion(kontoId, aktion, kundeId) {
    const k = await this.g("konto:" + kontoId, null);
    if (!k) return { fehler: "Konto nicht gefunden." };
    if (aktion === "sperren") { k.status = "gesperrt"; await this.p("konto:" + k.id, k); await this.sitzungenBeenden(k.id); return { ok: true }; }
    if (aktion === "entsperren") { if (!k.kunde) return { fehler: "Bitte das Konto zuerst einem Kunden zuordnen." }; k.status = "aktiv"; await this.p("konto:" + k.id, k); return { ok: true }; }
    if (aktion === "zuordnen") {
      const kunde = await this.g("kd:" + zahl(kundeId), null);
      if (!bestellbarerKunde(kunde)) return { fehler: "Dieser Kunde ist nicht als Webshop-Kunde mit Kundennummer bekannt." };
      k.kunde = kunde.id; await this.p("konto:" + k.id, k); return { ok: true };
    }
    if (aktion === "loeschen") {
      // Konto samt Anträgen und Bestellkopien auf der Website löschen (Aufträge in Odoo bleiben unberührt)
      for (const b of await this.alle("best:")) if (b.konto === k.id) { await this.d("best:" + b.id); await this.d("offen:" + b.id); }
      for (const a of await this.alle("antrag:")) if (a.konto === k.id || a.email === k.email) await this.d("antrag:" + a.id);
      await this.kontoEntfernen(k.id);
      return { ok: true };
    }
    return { fehler: "Unbekannte Aktion." };
  }

  async bestellAktion(bestId, aktion) {
    const b = await this.g("best:" + bestId, null);
    if (!b) return { fehler: "Bestellung nicht gefunden." };
    if (aktion === "senden") {
      if (!b.kunde || b.status === "wartet") return { fehler: "Die Bestellung ist noch keinem Kunden zugeordnet." };
      if (b.status === "gesendet") return { fehler: "Die Bestellung wurde bereits an Odoo übertragen. Odoo legt dieselbe Bestell-ID kein zweites Mal an." };
      Object.assign(b, { status: "gespeichert", versuche: 0, naechster: Date.now() });
      await this.p("best:" + b.id, b); await this.p("offen:" + b.id, b.naechster);
      const n = await this.senden(b.id); await this.alarmPlanen();
      return { ok: true, status: n.status, fehler: n.fehler || null };
    }
    if (aktion === "erneut-uebertragen") { // auch eine als gesendet markierte Bestellung nochmals schicken (Odoo verhindert Doppelte)
      if (!b.kunde) return { fehler: "Die Bestellung ist noch keinem Kunden zugeordnet." };
      Object.assign(b, { status: "gespeichert", versuche: 0, naechster: Date.now() });
      await this.p("best:" + b.id, b);
      const n = await this.senden(b.id); await this.alarmPlanen();
      return { ok: true, status: n.status, fehler: n.fehler || null };
    }
    if (aktion === "test-bestaetigt" || aktion === "test-storniert") {
      if (!b.odoo || !b.odoo.test) return { fehler: "Nur für Testbestellungen." };
      b.odoo.state = aktion === "test-bestaetigt" ? "sale" : "cancel"; b.odoo.zeit = Date.now();
      await this.p("best:" + b.id, b); return { ok: true };
    }
    if (aktion === "verwerfen") { b.status = "verworfen"; await this.p("best:" + b.id, b); await this.d("offen:" + b.id); return { ok: true }; }
    return { fehler: "Unbekannte Aktion." };
  }
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

const speicher = (env) => env.SHOP.get(env.SHOP.idFromName("shop"));
const cookieLesen = (request) => { const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)bk_kunde=([^;]+)/); return m ? m[1] : null; };
const cookieSetzen = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor(SITZUNG_MS / 1000)}`;
const cookieLoeschen = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
function json(obj, status = 200, kopf = {}) { return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...kopf } }); }
async function jsonLesen(request, max = 64 * 1024) {
  const t = await request.text();
  if (t.length > max) throw Object.assign(new Error("zu gross"), { status: 413 });
  try { return JSON.parse(t || "{}"); } catch { throw Object.assign(new Error("kein JSON"), { status: 400 }); }
}
const sprachPfad = (sprache, ansicht) => { const s = ["de", "en", "es", "fr"].includes(sprache) ? sprache : "de"; const a = (ADRESSEN[ansicht] || {})[s]; return `/${s}/${a ? a + "/" : ""}`; };

/** /api/shop…, /api/konto…, /api/odoo/eingang/… */
export async function shopRoute(request, env, ctx) {
  const url = new URL(request.url);
  const pfad = url.pathname;
  if (!env.SHOP) return json({ fehler: "Shop nicht eingerichtet (Durable Object SHOP fehlt)." }, 500);
  try {
    if (pfad.startsWith("/api/odoo/eingang/")) return await odooEingang(request, env, url);
    if (pfad.startsWith("/api/shop/bild/")) return await produktBild(request, env, ctx, pfad.slice("/api/shop/bild/".length), url);

    const ds = speicher(env);
    const ip = request.headers.get("CF-Connecting-IP") || "lokal";
    if (request.method === "GET" || request.method === "HEAD") {
      if (pfad === "/api/shop") return json(await ds.katalog(), 200, { "Cache-Control": "public, max-age=30" });
      if (pfad === "/api/shop/preise") {
        const kontoId = await ds.sitzung(cookieLesen(request));
        if (!kontoId) return json({ angemeldet: false });
        return json({ angemeldet: true, ...(await ds.preiseFuer(kontoId)) });
      }
      if (pfad === "/api/konto") {
        const kontoId = await ds.sitzung(cookieLesen(request));
        const info = kontoId ? await ds.kontoInfo(kontoId) : null;
        return json(info || { angemeldet: false, mailDienst: kundenMailAktiv(env) });
      }
      return json({ fehler: "Nicht gefunden." }, 404);
    }

    if (request.method !== "POST") return json({ fehler: "Nicht erlaubt." }, 405);
    const origin = request.headers.get("Origin");
    if (!origin || origin !== url.origin) return json({ fehler: "Nicht erlaubt." }, 403);
    const d = await jsonLesen(request);
    const token = cookieLesen(request);

    if (pfad === "/api/konto/anmelden") {
      const r = await ds.anmelden(d.email, d.passwort, ip);
      if (r.fehler) return json({ fehler: r.fehler }, r.status || 401);
      return json({ ok: true }, 200, { "Set-Cookie": cookieSetzen(r.token) });
    }
    if (pfad === "/api/konto/abmelden") { await ds.abmelden(token); return json({ ok: true }, 200, { "Set-Cookie": cookieLoeschen() }); }
    if (pfad === "/api/konto/passwort-vergessen") return json(await passwortVergessen(env, ds, d, url, ip));
    if (pfad === "/api/konto/passwort-setzen") { const r = await ds.resetSetzen(d.token, d.passwort, ip); return json(r, r.fehler ? 400 : 200, r.fehler ? {} : { "Set-Cookie": cookieLoeschen() }); }
    if (pfad === "/api/shop/anfrage") {
      if (String(d.website || "").trim()) return json({ ok: true, id: "BK000000-AAAAA" }); // Honeypot
      const r = await ds.anfrage(d, ip);
      if (r.fehler) return json({ fehler: r.fehler, nichtVerfuegbar: r.nichtVerfuegbar }, r.status || 400);
      const bestaetigt = await anfrageMitteilen(env, r.antrag, r.bestellung, d.sprache, url);
      return json({ ok: true, id: r.bestellung.id, zeit: r.bestellung.zeit, mailGesendet: bestaetigt, kontoHinweis: r.antrag.kontoHinweis || "" });
    }

    const kontoId = await ds.sitzung(token);
    if (!kontoId) return json({ fehler: "Bitte melden Sie sich an." }, 401);
    if (pfad === "/api/konto/passwort") { const r = await ds.passwortAendern(kontoId, d.alt, d.neu); return json(r, r.fehler ? 400 : 200); }
    if (pfad === "/api/shop/bestellen") {
      if (d.agb !== true) return json({ fehler: "Bitte stimmen Sie den AGB zu." }, 400);
      const r = await ds.bestellen(kontoId, d);
      if (r.fehler) return json({ fehler: r.fehler, nichtVerfuegbar: r.nichtVerfuegbar }, r.status || 400);
      return json(r);
    }
    return json({ fehler: "Nicht gefunden." }, 404);
  } catch (e) {
    if (e && e.status) return json({ fehler: e.status === 413 ? "Die Anfrage ist zu groß." : "Ungültige Anfrage." }, e.status);
    console.error("Shop-Fehler:", e && e.stack ? e.stack : e);
    return json({ fehler: "Interner Fehler. Bitte später erneut versuchen oder an sales@bickers.de schreiben." }, 500);
  }
}

// ---- Odoo → Website --------------------------------------------------------
async function odooEingang(request, env, url) {
  if (request.method !== "POST") return json({ status: "error" }, 405);
  const soll = String(env.ODOO_EINGANG_TOKEN || "");
  const ist = decodeURIComponent(url.pathname.slice("/api/odoo/eingang/".length).split("/")[0] || "");
  // Vergleich in konstanter Zeit (gleich lange Hashes)
  if (soll.length < 24 || !gleich(await sha256("eingang:" + ist), await sha256("eingang:" + soll))) return json({ status: "error" }, 403);
  if (!/^application\/json\b/i.test(request.headers.get("Content-Type") || "")) return json({ status: "error", grund: "nur JSON" }, 415);
  if (Number(request.headers.get("Content-Length") || 0) > MAX_EINGANG_BYTES) return json({ status: "error", grund: "zu gross" }, 413);
  let body;
  try { body = await jsonLesen(request, MAX_EINGANG_BYTES); } catch (e) { return json({ status: "error" }, e.status || 400); }

  // Tolerant: einzelner Datensatz (Odoo-Standard: {_model, _id, …Felder}), Liste oder {records: […]}
  const roh = Array.isArray(body) ? body : body && Array.isArray(body.records) ? body.records : [body];
  const modellParam = url.searchParams.get("modell") || url.searchParams.get("model");
  const aktionParam = url.searchParams.has("loeschen") || /l(ö|oe)sch|delet|unlink/i.test(String((body && body._action) || "")) ? "loeschen" : url.searchParams.has("entfernt") ? "entfernt" : null;
  const eintraege = [], felderGesehen = {};
  for (const r of roh.slice(0, 500)) {
    if (!r || typeof r !== "object") continue;
    const modell = String(r._model || (body && body._model) || modellParam || "");
    const M = MODELLE[modell];
    if (!M) { eintraege.push({ modell, r: {} }); continue; }
    // Nur bekannte Felder übernehmen, alles andere sofort verwerfen
    const sauber = {};
    for (const f of [...M.felder, "_id"]) if (hat(r, f)) sauber[f] = r[f];
    felderGesehen[modell] = Object.keys(r).filter((k) => M.felder.includes(k) || k.startsWith("_")).slice(0, 40);
    eintraege.push({ modell, r: sauber });
  }
  const erg = await speicher(env).eingang(eintraege, aktionParam, felderGesehen);
  return json({ status: "ok", ...erg });
}

// ---- Produktbilder ---------------------------------------------------------
async function produktBild(request, env, ctx, rest, url) {
  const id = zahl(rest.replace(/\/$/, ""));
  if (!id || !env.ODOO_URL) return new Response("Nicht gefunden", { status: 404 });
  const info = await speicher(env).produktSichtbar(id);
  if (!info) return new Response("Nicht gefunden", { status: 404 });
  if (info.test) { // Testartikel: Bild von der Website selbst (kein Odoo)
    if (info.testBild && env.ASSETS) {
      const r = await env.ASSETS.fetch(new Request(new URL("/" + info.testBild, url.origin)));
      if (r.ok) return new Response(r.body, { headers: { "Content-Type": r.headers.get("Content-Type") || "image/webp", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
    }
    return new Response("Nicht gefunden", { status: 404 });
  }
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const schluessel = new Request(`${url.origin}/api/shop/bild/${id}?v=${encodeURIComponent(info.geaendert.replace(/\D/g, ""))}`);
  if (cache) { const t = await cache.match(schluessel); if (t) return t; }
  const quelle = `${String(env.ODOO_URL).replace(/\/+$/, "")}/web/image/product.template/${id}/image_512`;
  let r;
  try { r = await fetch(quelle, { headers: { Accept: "image/webp,image/avif,image/png,image/jpeg,*/*;q=0.5" }, cf: { cacheTtl: 86400, cacheEverything: true }, redirect: "manual", signal: AbortSignal.timeout(10000) }); }
  catch { return new Response("Bild nicht verfügbar", { status: 502 }); }
  const typ = r.headers.get("Content-Type") || "";
  if (!r.ok || !/^image\/(png|jpeg|webp|gif|svg\+xml|avif)\b/i.test(typ)) return new Response("Bild nicht verfügbar", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  const antwort = new Response(r.body, { status: 200, headers: {
    "Content-Type": typ, "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800", "X-Content-Type-Options": "nosniff",
    ...(/svg/i.test(typ) ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
  } });
  if (cache) ctx.waitUntil(cache.put(schluessel, antwort.clone()));
  return antwort;
}

// ---- E-Mails ---------------------------------------------------------------
async function anfrageMitteilen(env, a, b, sprache, url) {
  const zeit = new Date(b.zeit).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  const pos = b.positionen.map((p) => `  ${p.menge} × ${p.name}${p.code ? " (Art.-Nr. " + p.code + ")" : ""}`).join("\n");
  const text = [
    `Neue Bestellanfrage über bickers.de – ${b.id}`, `Eingegangen: ${zeit}`, "",
    `Firma: ${a.firma}`, `Ansprechpartner: ${a.ansprechpartner}`, `E-Mail: ${a.email}`, `Telefon: ${a.telefon}`,
    `USt-IdNr.: ${a.ustid || "–"}`, `Kundennummer (Angabe des Kunden): ${a.kundennummer || "–"}`, "",
    "Rechnungsadresse:", a.rechnungsadresse, "", "Lieferadresse:", a.lieferadresse || "wie Rechnungsadresse", "",
    "Positionen:", pos, "", `Eigene Bestellnummer: ${a.bestellnummer || "–"}`, `Bemerkung: ${a.bemerkung || "–"}`, "",
    `Kundenkonto: ${a.kontoGewuenscht ? (a.konto ? "beantragt" : "gewünscht – " + a.kontoHinweis) : "nicht gewünscht"}`, "",
    `Bitte in der Verwaltung prüfen und zuordnen: ${url.origin}/admin/ → Shop → Anträge.`,
    "Die Bestellung geht erst nach „Zuordnen und freigeben“ als Angebot an Odoo.",
  ].join("\n");
  try { await vertriebMail(env, `Bestellanfrage ${b.id}: ${a.firma}`, text, a.email); }
  catch (e) { console.error("Anfrage-Mail an Vertrieb nicht versendet:", e && e.stack ? e.stack : e); }

  const r = await mailAnKunde(env, {
    an: a.email, betreff: `Ihre Bestellanfrage ${b.id} bei Bickers`,
    text: [`Guten Tag ${a.ansprechpartner},`, "", `vielen Dank für Ihre Bestellanfrage. Wir haben sie unter der Nummer ${b.id} erhalten.`, "",
      "Positionen:", pos, "", "Wir prüfen Ihre Angaben und senden Ihnen ein Angebot mit Ihren Preisen. Die Lieferung erfolgt auf Rechnung, zzgl. MwSt. und Versand.",
      a.konto ? "Ihr Kundenkonto schalten wir frei, sobald wir Ihre Angaben geprüft haben." : "", "", "Mit freundlichen Grüßen", "Bickers Klebetechnik", "Telefon +49 201 27 25 53 · sales@bickers.de"].filter((z) => z !== null).join("\n"),
  });
  return r.gesendet;
}

async function passwortVergessen(env, ds, d, url, ip) {
  const min = await ds.gesperrt("vergessen:" + ip);
  const email = String(d.email || "").trim().toLowerCase();
  const meldung = kundenMailAktiv(env)
    ? "Falls es zu dieser E-Mail-Adresse ein Kundenkonto gibt, haben wir Ihnen einen Link zum Zurücksetzen geschickt."
    : "Danke. Falls es zu dieser E-Mail-Adresse ein Kundenkonto gibt, schickt Ihnen unser Team in Kürze einen Link zum Zurücksetzen.";
  if (min || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return { ok: true, meldung };
  await ds.fehlversuch("vergessen:" + ip, 5, 60 * 60 * 1000);
  if (kundenMailAktiv(env)) {
    const r = await ds.resetFuerMail(email);
    if (r) await mailAnKunde(env, {
      an: r.email, betreff: "Passwort für Ihr Bickers-Kundenkonto",
      text: `Guten Tag ${r.name},\n\nmit diesem Link legen Sie ein neues Passwort fest (72 Stunden gültig):\n${url.origin}${sprachPfad(d.sprache, "shop-passwort")}#t=${r.token}\n\nWenn Sie das nicht angefordert haben, ignorieren Sie diese E-Mail einfach.\n\nBickers Klebetechnik`,
    });
  } else {
    try { await vertriebMail(env, "Shop: Passwort vergessen", `Auf bickers.de wurde für ${email} ein neues Passwort angefordert.\n\nFalls es dazu ein Kundenkonto gibt: In ${url.origin}/admin/ → Shop → Konten einen Link zum Zurücksetzen erzeugen und dem Kunden schicken.\nWurde das Konto nicht gefunden, ist nichts zu tun.`, null); }
    catch (e) { console.error("Hinweis an Vertrieb nicht versendet:", e && e.message ? e.message : e); }
  }
  return { ok: true, meldung };
}

async function vertriebMail(env, betreff, text, antwortAn) {
  if (env.ADMIN_TESTMAIL || !env.FORMULAR) { console.log(`TESTMAIL an ${VERTRIEB}: ${betreff}\n${text}`); return; }
  const enc = new TextEncoder();
  const b64 = (s) => { const b = enc.encode(s); let x = ""; for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(x); };
  const einz = (s) => String(s).replace(/[\r\n]+/g, " ");
  const roh = [
    `From: Bickers Website <${ABSENDER}>`, `To: <${VERTRIEB}>`,
    antwortAn && /^[^\s@<>"]+@[^\s@<>"]+$/.test(antwortAn) ? `Reply-To: <${einz(antwortAn)}>` : null,
    `Subject: =?UTF-8?B?${b64(einz(betreff))}?=`, `Date: ${new Date().toUTCString()}`, `Message-ID: <${crypto.randomUUID()}@formular.bickers.de>`,
    "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "",
    b64(text.replace(/\r?\n/g, "\r\n")).replace(/.{76}/g, "$&\r\n"),
  ].filter((z) => z !== null).join("\r\n");
  await env.FORMULAR.send(new EmailMessage(ABSENDER, VERTRIEB, roh));
}

// ---- Verwaltung: /admin/api/shop/… -----------------------------------------
export async function shopAdminRoute(request, env) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.headers.get("Origin") !== url.origin) return json({ fehler: "Nicht erlaubt." }, 403);
  const s = await adminSitzung(request, env);
  if (!s) return json({ fehler: "Bitte anmelden." }, 401);
  if (s.rolle !== "admin") return json({ fehler: "Der Shop-Bereich ist nur für Administratoren." }, 403);
  if (!env.SHOP) return json({ fehler: "Durable Object SHOP fehlt." }, 500);
  const ds = speicher(env);
  const pfad = url.pathname.slice("/admin/api/shop/".length);
  try {
    if (request.method === "GET") {
      if (pfad === "uebersicht") return json(await ds.uebersicht());
      if (pfad === "kunden") return json(await ds.kundenSuche(url.searchParams.get("q")));
      return json({ fehler: "Unbekannte Anfrage." }, 404);
    }
    const d = await jsonLesen(request);
    let r;
    if (pfad === "zuordnen") {
      r = await ds.zuordnen(d.antrag, d.kunde, d.kontoAktiv !== false);
      if (r.ok && r.antrag.kontoAktiviert) await mailAnKunde(env, { an: r.antrag.email, betreff: "Ihr Bickers-Kundenkonto ist freigeschaltet",
        text: `Guten Tag ${r.antrag.ansprechpartner},\n\nIhr Kundenkonto ist freigeschaltet. Sie können sich ab sofort auf ${url.origin}${sprachPfad("de", "shop-anmelden")} mit Ihrer E-Mail-Adresse anmelden und sehen dort Ihre Preise.\nIhre Bestellanfrage ${r.antrag.bestellung} haben wir an unser Verkaufsteam übergeben. Sie erhalten eine Eingangsbestätigung.\n\nBickers Klebetechnik` });
    } else if (pfad === "ablehnen") {
      r = await ds.ablehnen(d.antrag, d.grund);
      if (r.ok && d.benachrichtigen) await mailAnKunde(env, { an: r.antrag.email, betreff: `Ihre Bestellanfrage ${r.antrag.bestellung} bei Bickers`,
        text: `Guten Tag ${r.antrag.ansprechpartner},\n\nleider können wir Ihre Bestellanfrage ${r.antrag.bestellung} nicht annehmen.${r.antrag.grund ? "\n\n" + r.antrag.grund : ""}\n\nBei Fragen erreichen Sie uns unter sales@bickers.de.\n\nBickers Klebetechnik` });
    } else if (pfad === "antrag-loeschen") r = await ds.antragLoeschen(d.antrag);
    else if (pfad === "konto") {
      if (d.aktion === "reset") {
        r = await ds.resetErzeugen(d.konto);
        if (r.token) r = { ok: true, link: `${url.origin}${sprachPfad("de", "shop-passwort")}#t=${r.token}`, email: r.email, gueltigStunden: RESET_MS / 3600000 };
      } else r = await ds.kontoAktion(d.konto, d.aktion, d.kunde);
    } else if (pfad === "bestellung") r = await ds.bestellAktion(d.bestellung, d.aktion);
    else if (pfad === "testdaten") r = await ds.testdaten(d.an === true);
    else return json({ fehler: "Unbekannte Anfrage." }, 404);
    return json(r, r && r.fehler ? 400 : 200);
  } catch (e) {
    if (e && e.status) return json({ fehler: "Ungültige Anfrage." }, e.status);
    console.error("Shop-Verwaltung:", e && e.stack ? e.stack : e);
    return json({ fehler: "Interner Fehler." }, 500);
  }
}
