// Bickers Website – Cloudflare Worker (Einstieg)
//
// Verteilt die Anfragen:
//  • /api/formular            → Formular-Versand (formular.js)
//  • /api/rechtstexte/…        → Impressum und Datenschutz von eRecht24 (rechtstexte.js)
//  • /api/shop…, /api/konto…    → Online-Shop: Katalog, Preise, Kundenkonten, Bestellungen (shop.js)
//  • /api/odoo/eingang/<Token> → Webhooks aus Odoo (Artikel, Preise, Kunden, Auftragsstatus) (shop.js)
//  • /admin/api/shop/…         → Shop-Verwaltung (nur Rolle „admin“) (shop.js)
//  • /, /de/, /en/, /es/, /fr/ → Sprachversionen und automatische Übersetzung (uebersetzung.js)
//  • /api/uebersetzung, /sitemap.xml, /robots.txt → ebenfalls uebersetzung.js
//  • /admin, /admin/api/…      → Verwaltung mit Zwei-Faktor-Anmeldung und Baukasten (admin.js)
//  • gluejet.com/.de, tapejet.com/.de (auch www.) → Weiterleitung auf die GLUEJET- bzw. TAPEJET-Seite (markenWeiterleitung)
//  • alles andere             → statische Dateien (index.html, img/, pdf/)
//
// Welche Adressen überhaupt beim Worker ankommen, steht in wrangler.jsonc unter "run_worker_first".

import formular from "./formular.js";
import { rechtstexteRoute } from "./rechtstexte.js";
import { shopRoute, shopAdminRoute } from "./shop.js";
import { uebersetzungRoute } from "./uebersetzung.js";
import { adminRoute } from "./admin.js";
import { ADRESSEN } from "../uebersetzung/adressen.js";
import { EINSTELLUNGEN as E } from "./uebersetzung-einstellungen.js";
export { WoerterbuchSpeicher } from "./uebersetzung.js";
export { AdminSpeicher } from "./admin.js";
export { ShopSpeicher } from "./shop.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const marke = markenWeiterleitung(request, url);
    if (marke) return marke;

    if (url.pathname === "/api/formular") return formular.fetch(request, env, ctx);
    if (url.pathname.startsWith("/api/rechtstexte/")) return rechtstexteRoute(request, env, ctx);
    if (url.pathname === "/api/shop" || url.pathname.startsWith("/api/shop/") || url.pathname === "/api/konto" ||
        url.pathname.startsWith("/api/konto/") || url.pathname.startsWith("/api/odoo/eingang/")) return shopRoute(request, env, ctx);
    if (url.pathname.startsWith("/admin/api/shop/")) return shopAdminRoute(request, env);
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return adminRoute(request, env, ctx);

    try {
      const antwort = await uebersetzungRoute(request, env, ctx);
      if (antwort) return antwort;
    } catch (e) {
      console.error("Übersetzung fehlgeschlagen:", e && e.stack ? e.stack : e);
      // Im Fehlerfall wenigstens die deutsche Seite zeigen
      if (/^\/(?:[a-z]{2}\/?)?$/.test(url.pathname)) {
        return env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" }));
      }
    }

    return env.ASSETS.fetch(request);
  },
};

// ---------------------------------------------------------------------------
// Markendomains: gluejet.com, gluejet.de, tapejet.com, tapejet.de (jeweils auch mit www.)
// Jede Adresse dieser Domains führt auf die GLUEJET- bzw. TAPEJET-Seite der Website:
//   gluejet.de, gluejet.de/…, gluejet.com/de/…  → /de/klebeplotter/gluejet/   (301, dauerhaft)
//   gluejet.com/en/… (ebenso /es/, /fr/)         → /en/glue-plotters/gluejet/ (301)
//   gluejet.com ohne Sprache                     → nach Browsersprache, sonst Englisch (302, weil je Besucher verschieden)
// Voraussetzung in Cloudflare: Die Domains sind dem Worker als „Custom Domain“ zugeordnet.
// Die E-Mail-Einträge (MX) der Domains, z. B. für sales@gluejet.com, bleiben davon unberührt.
// ---------------------------------------------------------------------------
const SPRACHEN = Object.keys(E.sprachen);

function markenWeiterleitung(request, url) {
  const m = url.hostname.toLowerCase().replace(/^www\./, "").match(/^(gluejet|tapejet)\.(com|de)$/);
  if (!m) return null;
  const [, ansicht, endung] = m;
  const erster = url.pathname.split("/")[1].toLowerCase();
  const sprachePfad = SPRACHEN.includes(erster) ? erster : null;
  const sprache = sprachePfad || (endung === "de" ? "de" : browsersprache(request));
  const ziel = `${E.site}/${sprache}/${ADRESSEN[ansicht][sprache]}/`;
  const fest = !!sprachePfad || endung === "de";
  const kopf = { Location: ziel };
  if (!fest) { kopf.Vary = "Accept-Language"; kopf["Cache-Control"] = "private, no-store"; }
  return new Response(null, { status: fest ? 301 : 302, headers: kopf });
}

/** Erste unterstützte Sprache aus dem Accept-Language-Kopf, sonst die Standard-Fremdsprache */
function browsersprache(request) {
  const liste = (request.headers.get("Accept-Language") || "")
    .split(",")
    .map((t) => t.trim().split(";")[0].slice(0, 2).toLowerCase())
    .filter(Boolean);
  return liste.find((s) => SPRACHEN.includes(s)) || E.standardFremdsprache;
}
