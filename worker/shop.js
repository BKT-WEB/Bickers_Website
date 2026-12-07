// Bickers Website – Shop-Anbindung an Odoo (Warenwirtschaft)
//
// GET /api/shop liefert die im Odoo-Webshop veröffentlichten Artikel als JSON:
// Name, Artikelnummer, Kurzbeschreibung, Preis, Kategorien, Bild, Lagerstatus und den Link zur
// Produktseite in Odoo. Warenkorb, Kasse und Zahlung laufen in Odoo; Auftrag, Rechnung und
// Lieferschein entstehen dort automatisch.
//
// Der Worker fragt Odoo höchstens alle 5 Minuten (Cloudflare-Cache). Die letzte erfolgreiche
// Antwort liegt zusätzlich in KV: Ist Odoo kurz nicht erreichbar, zeigt die Website diesen Stand.
//
// Benötigt in Cloudflare (Workers → bickers-website → Settings → Variables and Secrets):
//   ODOO_URL      (Variable, steht in wrangler.jsonc)  z. B. https://axmi-odoo-bickers.odoo.com
//   ODOO_DB       (Variable oder Secret)  Name der Odoo-Datenbank
//   ODOO_LOGIN    (Secret)  Anmeldename des Odoo-Benutzers, dem der API-Schlüssel gehört
//   ODOO_API_KEY  (Secret)  API-Schlüssel aus Odoo: Mein Profil → Kontosicherheit → API-Schlüssel
// Optional:
//   ODOO_WEBSITE_ID  nur Artikel dieser Odoo-Website (bei mehreren Websites in Odoo)
//
// Der Schlüssel wird nur hier im Worker verwendet und nie an den Browser geschickt.

const CACHE_SEKUNDEN = 300; // so oft wird Odoo höchstens gefragt
const BROWSER_SEKUNDEN = 60;
const KV_SCHLUESSEL = "shop:letzter-stand";
const CACHE_ADRESSE = "https://shop-cache.intern/api/shop/v1";
const MAX_ARTIKEL = 200;
const SPRACHE = "de_DE";

// Felder, die wir aus Odoo lesen. Fehlt ein Zusatzfeld (z. B. ohne Lager-App), wird ohne gelesen.
const FELDER_BASIS = ["id", "name", "list_price", "currency_id", "website_url", "description_sale", "default_code", "public_categ_ids", "write_date"];
const FELDER_LAGER = ["is_storable", "qty_available", "allow_out_of_stock_order"];

export default async function shopRoute(request, env, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json({ fehler: "Nur GET erlaubt" }, 405, { Allow: "GET, HEAD" });
  }
  if (!eingerichtet(env)) {
    return json({ fehler: "nicht-eingerichtet", produkte: [] }, 503, { "Cache-Control": "no-store" });
  }

  const cache = typeof caches !== "undefined" ? caches.default : null;
  const schluessel = new Request(CACHE_ADRESSE);
  if (cache) {
    const treffer = await cache.match(schluessel);
    if (treffer) return mitBrowserCache(treffer);
  }

  let daten;
  try {
    daten = await ausOdooLaden(env);
  } catch (e) {
    console.error("Shop: Odoo nicht erreichbar:", e && e.message ? e.message : e);
    const alt = env.UEBERSETZUNG ? await env.UEBERSETZUNG.get(KV_SCHLUESSEL) : null;
    if (alt) {
      const d = JSON.parse(alt);
      d.veraltet = true;
      return json(d, 200, { "Cache-Control": "public, max-age=30" });
    }
    return json({ fehler: "odoo-nicht-erreichbar", produkte: [] }, 502, { "Cache-Control": "no-store" });
  }

  const text = JSON.stringify(daten);
  const antwort = new Response(text, {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${CACHE_SEKUNDEN}` },
  });
  const nebenbei = [];
  if (cache) nebenbei.push(cache.put(schluessel, antwort.clone()));
  if (env.UEBERSETZUNG) nebenbei.push(notfallKopieSpeichern(env, daten));
  if (ctx && ctx.waitUntil) ctx.waitUntil(Promise.all(nebenbei).catch((e) => console.error("Shop: Cache:", e)));
  else await Promise.all(nebenbei);

  return mitBrowserCache(antwort);
}

function eingerichtet(env) {
  return !!(env.ODOO_URL && env.ODOO_DB && env.ODOO_LOGIN && env.ODOO_API_KEY);
}

// Nur schreiben, wenn sich die Artikel geändert haben (spart KV-Schreibvorgänge)
async function notfallKopieSpeichern(env, daten) {
  const neu = JSON.stringify({ ...daten, stand: undefined });
  const altText = await env.UEBERSETZUNG.get(KV_SCHLUESSEL);
  if (altText) {
    const alt = JSON.parse(altText);
    if (JSON.stringify({ ...alt, stand: undefined }) === neu) return;
  }
  await env.UEBERSETZUNG.put(KV_SCHLUESSEL, JSON.stringify(daten));
}

// ---------------------------------------------------------------------------
// Odoo (JSON-RPC, /jsonrpc)
// ---------------------------------------------------------------------------

function basisAdresse(env) {
  return String(env.ODOO_URL).trim().replace(/\/+$/, "");
}

async function rpc(env, service, method, args) {
  const r = await fetch(basisAdresse(env) + "/jsonrpc", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "call", params: { service, method, args }, id: Date.now() }),
  });
  if (!r.ok) throw new Error(`Odoo antwortet mit HTTP ${r.status}`);
  const j = await r.json();
  if (j.error) {
    const m = (j.error.data && j.error.data.message) || j.error.message || "unbekannter Fehler";
    const err = new Error("Odoo: " + m);
    err.odoo = m;
    throw err;
  }
  return j.result;
}

let gemerkteUid = null; // pro Worker-Instanz, spart eine Anmeldung je Abruf

async function benutzerId(env) {
  if (gemerkteUid) return gemerkteUid;
  const uid = await rpc(env, "common", "authenticate", [env.ODOO_DB, env.ODOO_LOGIN, env.ODOO_API_KEY, {}]);
  if (!uid) throw new Error("Odoo: Anmeldung abgelehnt (ODOO_DB, ODOO_LOGIN oder ODOO_API_KEY prüfen)");
  gemerkteUid = uid;
  return uid;
}

async function lesen(env, modell, methode, args, kw) {
  const uid = await benutzerId(env);
  try {
    return await rpc(env, "object", "execute_kw", [env.ODOO_DB, uid, env.ODOO_API_KEY, modell, methode, args, kw]);
  } catch (e) {
    // Sitzung/Schlüssel geändert: einmal neu anmelden
    if (/access|denied|session/i.test(e.odoo || "")) {
      gemerkteUid = null;
      const neu = await benutzerId(env);
      return rpc(env, "object", "execute_kw", [env.ODOO_DB, neu, env.ODOO_API_KEY, modell, methode, args, kw]);
    }
    throw e;
  }
}

async function ausOdooLaden(env) {
  const basis = basisAdresse(env);
  const filter = [["is_published", "=", true], ["sale_ok", "=", true], ["active", "=", true]];
  if (env.ODOO_WEBSITE_ID) filter.push(["website_id", "in", [false, Number(env.ODOO_WEBSITE_ID)]]);
  const optionen = { limit: MAX_ARTIKEL, order: "website_sequence asc, name asc", context: { lang: SPRACHE } };

  let roh;
  try {
    roh = await lesen(env, "product.template", "search_read", [filter], { ...optionen, fields: [...FELDER_BASIS, ...FELDER_LAGER] });
  } catch (e) {
    if (!/field|feld/i.test(e.odoo || "")) throw e;
    roh = await lesen(env, "product.template", "search_read", [filter], { ...optionen, fields: FELDER_BASIS });
  }

  const kategorieIds = [...new Set(roh.flatMap((p) => p.public_categ_ids || []))];
  let kategorien = [];
  if (kategorieIds.length) {
    kategorien = await lesen(env, "product.public.category", "search_read", [[["id", "in", kategorieIds]]], {
      fields: ["id", "name", "sequence"], order: "sequence asc, name asc", context: { lang: SPRACHE },
    });
  }
  const katName = Object.fromEntries(kategorien.map((k) => [k.id, k.name]));

  const produkte = roh.map((p) => ({
    id: p.id,
    name: p.name,
    code: p.default_code || "",
    beschreibung: (p.description_sale || "").trim(),
    preis: typeof p.list_price === "number" ? p.list_price : null,
    waehrung: Array.isArray(p.currency_id) ? p.currency_id[1] : "EUR",
    kategorien: (p.public_categ_ids || []).map((id) => katName[id]).filter(Boolean),
    bild: `${basis}/web/image/product.template/${p.id}/image_512?unique=${encodeURIComponent(p.write_date || "")}`,
    url: basis + (p.website_url || `/shop/${p.id}`),
    lager: lagerStatus(p),
  }));

  return {
    stand: new Date().toISOString(),
    shop: basis + "/shop",
    warenkorb: basis + "/shop/cart",
    kategorien: kategorien.map((k) => k.name),
    produkte,
  };
}

// "ja" = auf Lager, "nein" = nicht auf Lager, null = kein Lagerartikel / unbekannt.
// Die genaue Menge wird bewusst nicht veröffentlicht.
function lagerStatus(p) {
  if (!("is_storable" in p) || !p.is_storable) return null;
  return p.qty_available > 0 ? "ja" : "nein";
}

// ---------------------------------------------------------------------------

function json(daten, status = 200, kopf = {}) {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...kopf },
  });
}

function mitBrowserCache(antwort) {
  const r = new Response(antwort.body, antwort);
  r.headers.set("Cache-Control", `public, max-age=${BROWSER_SEKUNDEN}`);
  return r;
}
