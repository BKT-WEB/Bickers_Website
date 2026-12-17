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
//  • alles andere             → statische Dateien (index.html, img/, pdf/)
//
// Welche Adressen überhaupt beim Worker ankommen, steht in wrangler.jsonc unter "run_worker_first".

import formular from "./formular.js";
import { rechtstexteRoute } from "./rechtstexte.js";
import { shopRoute, shopAdminRoute } from "./shop.js";
import { uebersetzungRoute } from "./uebersetzung.js";
import { adminRoute } from "./admin.js";
export { WoerterbuchSpeicher } from "./uebersetzung.js";
export { AdminSpeicher } from "./admin.js";
export { ShopSpeicher } from "./shop.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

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
