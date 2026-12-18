// Bickers Website – automatische Übersetzung mit DeepL (Worker-Teil)
//
// Aufgaben:
//  • /en/, /es/, /fr/ (und /de/) ausliefern: index.html mit Sprache, übersetztem Titel, Beschreibung,
//    Canonical, hreflang und dem Wörterbuch der Sprache. Die eigentliche Übersetzung der Seite macht
//    danach /uebersetzung/client.js im Browser.
//  • Startadresse "/": Besucher beim ersten Besuch anhand der Browsersprache weiterleiten.
//  • /api/uebersetzung: fehlende Texte einmal mit DeepL übersetzen und in Cloudflare KV speichern.
//  • /sitemap.xml und /robots.txt mit allen Sprachversionen.
//
// Benötigt in Cloudflare:
//  • KV-Speicher mit dem Binding UEBERSETZUNG (wird beim Deploy automatisch angelegt)
//  • Secret DEEPL_API_KEY (DeepL API Free oder Pro)

import { DurableObject } from "cloudflare:workers";
import { ADRESSEN, ansichtZuAdresse, ansichtUndId, alteAdresse, NOINDEX, MIT_ID, WEITER } from "../uebersetzung/adressen.js";
import { SEITEN_META } from "../uebersetzung/seiten-meta.js";
import { EINSTELLUNGEN as E } from "./uebersetzung-einstellungen.js";
import { KORREKTUREN } from "./uebersetzung-korrekturen.js";
import { woerterbuchBereinigen, bereinigen } from "./uebersetzung-bereinigen.js";
import { passtZuRegeln, regelnPruefsumme } from "./uebersetzung-regeln.js";
import { schluesselFuerText, textAusUebersetzung, escXml, unescXml, hatBuchstaben } from "../uebersetzung/kern.js";
import { adminSitzung, anpassungenEntwurf } from "./admin.js";

const SPRACHEN = Object.keys(E.sprachen);
const ZIELE = SPRACHEN.filter((s) => s !== E.quelle);
const COOKIE = "sprache";

// Grenzen für /api/uebersetzung (Schutz des DeepL-Kontingents)
const MAX_TEXTE = 150;
const MAX_TEXTLAENGE = 5000;
const MAX_GESAMT = 60000;
const MAX_ANFRAGEN_PRO_MINUTE = 120;
const DEEPL_STAPEL = 40; // Texte pro DeepL-Anfrage (DeepL erlaubt 50)

// ---------------------------------------------------------------------------
// Einstieg: gibt eine Antwort zurück oder null, wenn die Anfrage nicht hierher gehört
// ---------------------------------------------------------------------------

export async function uebersetzungRoute(request, env, ctx) {
  const url = new URL(request.url);
  const pfad = url.pathname;

  if (pfad === "/api/uebersetzung") return apiUebersetzung(request, env, url);
  if (pfad === "/sitemap.xml") return sitemap(env);
  if (pfad === "/robots.txt") return robots();

  if (request.method !== "GET" && request.method !== "HEAD") return null;

  if (pfad === "/" || pfad === "/index.html") return startseite(request, env, url);

  const m = pfad.match(/^\/([a-z]{2})(\/.*)?$/);
  if (!m || !SPRACHEN.includes(m[1])) return null;
  const sprache = m[1];
  const rest = m[2] || "";

  if (rest === "") return weiterleiten(`/${sprache}/${url.search}`, 301);
  if (rest === "/" || rest === "/index.html") return seite(request, env, sprache, "start");

  // Dateien (Bilder, PDFs, Skripte) unter /en/…/img/… liegen in Wirklichkeit unter /img/…
  if (/\.[a-z0-9]{2,5}$/i.test(rest)) {
    const datei = rest.match(/\/((?:img|pdf|uebersetzung)\/.+)$/);
    return env.ASSETS.fetch(new Request(new URL("/" + (datei ? datei[1] : rest.replace(/^\//, "")) + url.search, url), request));
  }

  // Unterseite mit übersetzter Adresse, z. B. /en/glue-plotters/gluejet/
  const adresse = rest.replace(/^\/+|\/+$/g, "");
  const treffer = ansichtUndId(sprache, adresse);
  if (treffer) {
    // Seite gibt es nicht mehr eigenständig → dauerhaft auf die neue Seite (ggf. Abschnitt) derselben Sprache
    const w = WEITER[treffer.ansicht];
    if (w) {
      const ziel = ADRESSEN[w[0]] && ADRESSEN[w[0]][sprache];
      return weiterleiten(`/${sprache}/${ziel ? ziel + "/" : ""}${url.search}${w[1] ? "#" + w[1] : ""}`, 301);
    }
    if (!rest.endsWith("/")) return weiterleiten(`/${sprache}/${adresse}/${url.search}`, 301);
    return seite(request, env, sprache, treffer.ansicht, treffer.id);
  }
  // Frühere Adresse einer Seite → neue Adresse dieser Sprache
  const alt = alteAdresse(adresse);
  if (alt) return weiterleiten(`/${sprache}/${ADRESSEN[alt][sprache] ? ADRESSEN[alt][sprache] + "/" : ""}${url.search}`, 301);
  // Adresse einer anderen Sprache (z. B. deutsche Adresse unter /en/) → richtige Adresse dieser Sprache
  for (const andere of SPRACHEN) {
    const a = ansichtUndId(andere, adresse);
    if (a) return weiterleiten(`/${sprache}/${ADRESSEN[a.ansicht][sprache] ? ADRESSEN[a.ansicht][sprache] + "/" : ""}${a.id ? a.id + "/" : ""}${url.search}`, 301);
  }
  return weiterleiten(`/${sprache}/`, 302);
}

/** Vollständige Adresse einer Ansicht in einer Sprache (Artikelseiten mit ID) */
function adresseVon(sprache, ansicht, id) {
  const a = ADRESSEN[ansicht] ? ADRESSEN[ansicht][sprache] : "";
  return `${E.site}/${sprache}/${a ? a + "/" : ""}${id ? id + "/" : ""}`;
}

// ---------------------------------------------------------------------------
// Startadresse "/" mit automatischer Weiterleitung
// ---------------------------------------------------------------------------

async function startseite(request, env, url) {
  const ziel = gewuenschteSprache(request);
  if (ziel && ziel !== E.quelle) {
    const antwort = weiterleiten(`/${ziel}/${url.search}`, 302);
    antwort.headers.set("Vary", "Accept-Language, Cookie");
    antwort.headers.set("Cache-Control", "private, no-store");
    return antwort;
  }
  const antwort = await seite(request, env, E.quelle, "start");
  antwort.headers.set("Vary", "Accept-Language, Cookie");
  return antwort;
}

/** Sprache für die Weiterleitung: gespeicherte Wahl, sonst Browsersprache. null = keine Weiterleitung. */
function gewuenschteSprache(request) {
  const gewaehlt = cookie(request, COOKIE);
  if (gewaehlt && SPRACHEN.includes(gewaehlt)) return gewaehlt;

  // Suchmaschinen und andere Bots nie umleiten, sonst fehlen Sprachversionen im Index
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || /bot|crawl|spider|slurp|google|bing|yandex|baidu|duckduck|facebookexternalhit|preview|lighthouse|headless|curl|wget|python|httpclient|monitor/i.test(ua)) {
    return null;
  }
  const kopf = request.headers.get("Accept-Language");
  if (!kopf) return null;

  const wuensche = kopf
    .split(",")
    .map((teil) => {
      const [code, ...param] = teil.trim().split(";");
      const q = param.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { code: code.toLowerCase().slice(0, 2), q: q ? Number(q.slice(2)) || 0 : 1 };
    })
    .filter((w) => w.code && w.code !== "*" && w.q > 0)
    .sort((a, b) => b.q - a.q);

  if (!wuensche.length) return null;
  const treffer = wuensche.find((w) => SPRACHEN.includes(w.code));
  // Bevorzugte Sprache wird nicht angeboten (z. B. Italienisch): Standard-Fremdsprache,
  // außer Deutsch steht als Alternative in der Liste.
  if (!SPRACHEN.includes(wuensche[0].code) && !(treffer && treffer.code === E.quelle)) {
    return E.standardFremdsprache;
  }
  return treffer ? treffer.code : null;
}

// ---------------------------------------------------------------------------
// Seite in einer Sprache ausliefern
// ---------------------------------------------------------------------------

async function seite(request, env, sprache, ansicht = "start", id = null) {
  const original = await env.ASSETS.fetch(new Request(new URL("/", request.url), { method: "GET" }));
  if (!original.ok) return original;

  // Baukasten: Mit ?bearbeiten=1 und gültiger Anmeldung kommt der Entwurf samt Editor-Brücke, sonst der veröffentlichte Stand
  const bearbeiten = new URL(request.url).searchParams.has("bearbeiten") && !!(await adminSitzung(request, env));
  const anpassungen = bearbeiten ? await anpassungenEntwurf(env) : await anpassungenLive(env);

  const fremd = sprache !== E.quelle;
  if (fremd) await regelnSicherstellen(env, sprache);
  const korrigiert = (anpassungen && anpassungen.korrekturen && anpassungen.korrekturen[sprache]) || {};
  const woerterbuch = fremd ? { ...(await woerterbuchLaden(env, sprache)), ...korrigiert } : {};
  const t = (text) => {
    if (!fremd) return text;
    const { schluessel, zahlen } = schluesselFuerText(text);
    const u = woerterbuch[schluessel];
    return u ? textAusUebersetzung(u, zahlen, sprache) : text;
  };

  // Artikelseite: Titel und Beschreibung aus den Shop-Daten (Odoo), damit Suchmaschinen sie ohne JavaScript sehen
  let artikel = null;
  if (MIT_ID[ansicht] && id && env.SHOP) {
    try { artikel = await env.SHOP.get(env.SHOP.idFromName("shop")).artikelKurz(Number(id)); } catch (e) { console.error("Artikel für Titel:", e); }
  }
  const noindex = NOINDEX.includes(ansicht) || !!(artikel && artikel.test); // Testartikel nicht indexieren
  const hreflang = noindex ? "" :
    SPRACHEN.map((s) => `<link rel="alternate" hreflang="${s}" href="${adresseVon(s, ansicht, id)}">`).join("") +
    `<link rel="alternate" hreflang="x-default" href="${ansicht === "start" ? E.site + "/" : adresseVon(E.quelle, ansicht, id)}">`;

  // Titel und Beschreibung dieser Seite schon im HTML (Quelle: uebersetzung/seiten-meta.js), nicht erst per JavaScript
  const meta = SEITEN_META[ansicht] || null;
  let titel = "";
  let headErledigt = false;

  const rewriter = new HTMLRewriter()
    .on("html", {
      element(el) {
        el.setAttribute("lang", sprache);
        // „im-shop“: Anmelden und Warenkorb im Kopf nur auf Shop-Seiten (ohne Aufblitzen beim Laden)
        const klassen = [fremd ? "ue-laedt" : "", ansicht.startsWith("shop") ? "im-shop" : ""].filter(Boolean).join(" ");
        if (klassen) el.setAttribute("class", klassen);
      },
    })
    .on("head", {
      element(el) {
        if (headErledigt) return;
        headErledigt = true;
        // Alle Sprachen: Basisadresse (Bilder & Co. relativ zur Wurzel) und die Seitenadressen für die Navigation
        el.append(
          `<base href="/"><script>window.__ADRESSEN=${jsonImScript(ADRESSEN)};window.__ANSICHT=${jsonImScript(ansicht)};window.__ANSICHT_ID=${jsonImScript(id || "")}</script>`,
          { html: true }
        );
        // Änderungen aus dem Baukasten (vor dem Übersetzer, damit geänderte Texte gleich mit übersetzt werden)
        if (anpassungen || bearbeiten) {
          el.append(
            `<script>window.__ANPASSUNGEN=${jsonImScript({ seiten: (anpassungen && anpassungen.seiten) || {} })}` +
              (bearbeiten ? `;window.__BEARBEITEN=true` : "") +
              `</script><link rel="stylesheet" href="/uebersetzung/bausteine.css"><script src="/uebersetzung/anpassungen.js"></script>` +
              (bearbeiten ? `<script src="/admin/bruecke.js" defer></script>` : ""),
            { html: true }
          );
        }
        if (!fremd) return;
        const daten = {
          sprache,
          quelle: E.quelle,
          site: E.site,
          woerterbuch,
          medien: medienFuer(sprache),
          bereiche: ["[translate=no]", ".notranslate", ...E.nichtUebersetzenBereiche].join(","),
          nurDeutsch: E.nurDeutschSeiten,
        };
        el.append(
          `<style>html.ue-laedt body,html.ue-inhalt-laedt #app,html.ue-inhalt-laedt #modal{visibility:hidden}</style>` +
            `<script>window.__UEBERSETZUNG=${jsonImScript(daten)};` +
            `setTimeout(function(){document.documentElement.classList.remove('ue-laedt')},3000)</script>` +
            `<script type="module" src="/uebersetzung/client.js"></script>`,
          { html: true }
        );
      },
    })
    .on("title", {
      text(stueck) {
        titel += stueck.text;
        stueck.remove();
        if (stueck.lastInTextNode) stueck.after(escXml(artikel ? `${artikel.name} | Bickers Shop` : t(meta ? meta.t : titel)), { html: true });
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        const inhalt = artikel && artikel.beschreibung ? artikel.beschreibung : meta ? meta.d : el.getAttribute("content");
        if (inhalt) el.setAttribute("content", t(inhalt));
        if (noindex || (MIT_ID[ansicht] && !artikel)) el.after(`<meta name="robots" content="noindex, nofollow">`, { html: true });
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute("href", adresseVon(sprache, ansicht, id));
        el.after(hreflang, { html: true });
      },
    })
    .on("script", {
      text(stueck) {
        if (fremd && stueck.text.includes("documentElement.lang='de'")) {
          stueck.replace(stueck.text.replace("documentElement.lang='de'", `documentElement.lang='${sprache}'`), { html: true });
        }
      },
    });

  const kopf = new Headers(original.headers);
  kopf.delete("ETag");
  kopf.delete("Content-Length");
  kopf.set("Content-Type", "text/html; charset=utf-8");
  kopf.set("Content-Language", sprache);
  kopf.set("Cache-Control", bearbeiten ? "private, no-store" : "public, max-age=0, must-revalidate");
  if (bearbeiten || noindex || (MIT_ID[ansicht] && !artikel)) kopf.set("X-Robots-Tag", "noindex");
  if (noindex) kopf.set("Cache-Control", "private, no-store");
  return rewriter.transform(new Response(original.body, { status: 200, headers: kopf }));
}

function medienFuer(sprache) {
  const liste = {};
  for (const [von, ziel] of Object.entries(E.medien || {})) {
    const nach = typeof ziel === "string" ? ziel : ziel[sprache] || ziel.alle;
    if (nach) liste[von.replace(/^\.?\//, "")] = nach.replace(/^\.?\//, "");
  }
  return liste;
}

// JSON sicher in ein <script> schreiben (kein vorzeitiges </script>)
function jsonImScript(wert) {
  return JSON.stringify(wert).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

// ---------------------------------------------------------------------------
// Veröffentlichte Änderungen aus dem Baukasten (KV „anpassungen:live“, geschrieben von admin.js)
// ---------------------------------------------------------------------------

let ANPASSUNGEN = { daten: null, zeit: 0 };
async function anpassungenLive(env) {
  if (!env.UEBERSETZUNG) return null;
  if (Date.now() - ANPASSUNGEN.zeit < ZWISCHENSPEICHER_MS) return ANPASSUNGEN.daten;
  const daten = await env.UEBERSETZUNG.get("anpassungen:live", { type: "json" });
  ANPASSUNGEN = { daten, zeit: Date.now() };
  return daten;
}
export function anpassungenZwischenspeicherLeeren() { ANPASSUNGEN = { daten: null, zeit: 0 }; }

/** Alle deutschen Wörter aus Baukasten-Änderungen (für die Missbrauchsprüfung der Übersetzungs-API) */
function anpassungenWoerter(daten) {
  const aus = [];
  for (const seite of Object.values((daten && daten.seiten) || {})) {
    for (const v of Object.values(seite.texte || {})) aus.push(String(v));
    for (const b of seite.bloecke || []) aus.push(String(b.html || ""));
    for (const a of Object.values(seite.attr || {})) aus.push(String(a.alt || ""), String(a.title || ""));
  }
  return woerter(aus.join(" ").replace(/<[^>]*>/g, " "));
}

// ---------------------------------------------------------------------------
// Wörterbuch in Cloudflare KV
// ---------------------------------------------------------------------------
// Pro Sprache ein Eintrag "woerterbuch:en" = { Schlüssel: Übersetzung }.
// Kurzzeitig im Speicher des Workers zwischengespeichert, um KV-Lesezugriffe zu sparen.

const ZWISCHENSPEICHER = new Map();
const ZWISCHENSPEICHER_MS = 20 * 1000;

async function woerterbuchLaden(env, sprache, frisch = false) {
  if (!env.UEBERSETZUNG) return {};
  const z = ZWISCHENSPEICHER.get(sprache);
  if (!frisch && z && Date.now() - z.zeit < ZWISCHENSPEICHER_MS) return z.daten;
  const daten = mitKorrekturen(sprache, (await env.UEBERSETZUNG.get(`woerterbuch:${sprache}`, { type: "json" })) || {});
  ZWISCHENSPEICHER.set(sprache, { daten, zeit: Date.now() });
  return daten;
}

// Feste Korrekturen (worker/uebersetzung-korrekturen.js) haben immer Vorrang
// und vorher wird jede DeepL-Übersetzung automatisch nachbearbeitet (worker/uebersetzung-bereinigen.js)
function mitKorrekturen(sprache, daten) {
  return { ...woerterbuchBereinigen(daten, sprache), ...(KORREKTUREN[sprache] || {}) };
}

async function woerterbuchErgaenzen(env, sprache, neu) {
  if (!env.WOERTERBUCH) {
    const daten = { ...(await woerterbuchLaden(env, sprache, true)), ...neu, ...(KORREKTUREN[sprache] || {}) };
    await env.UEBERSETZUNG.put(`woerterbuch:${sprache}`, JSON.stringify(daten));
    ZWISCHENSPEICHER.set(sprache, { daten, zeit: Date.now() });
    return;
  }
  // Alle Schreibvorgänge einer Sprache laufen über ein Durable Object: nacheinander, ohne Verluste.
  const daten = mitKorrekturen(sprache, await speicherFuer(env, sprache).ergaenzen(sprache, neu));
  ZWISCHENSPEICHER.set(sprache, { daten, zeit: Date.now() });
}

/** Aktueller, vollständiger Stand (direkt aus dem Durable Object, nicht aus dem KV-Zwischenspeicher). */
async function woerterbuchFrisch(env, sprache) {
  if (!env.WOERTERBUCH) return woerterbuchLaden(env, sprache, true);
  return mitKorrekturen(sprache, await speicherFuer(env, sprache).lesen(sprache));
}

// Einmal je Worker-Instanz und Sprache prüfen, ob die Regeln (Glossar, Schutzliste) neu angewendet werden müssen
const REGELN_GEPRUEFT = new Set();
async function regelnSicherstellen(env, sprache) {
  if (!env.WOERTERBUCH || REGELN_GEPRUEFT.has(sprache) || sprache === E.quelle) return;
  REGELN_GEPRUEFT.add(sprache);
  try {
    const summe = regelnPruefsumme((E.glossar && E.glossar[sprache]) || {}, E.nichtUebersetzen) + "-z3";
    const daten = await speicherFuer(env, sprache).regelnAnwenden(sprache, summe);
    if (daten) ZWISCHENSPEICHER.set(sprache, { daten: mitKorrekturen(sprache, daten), zeit: Date.now() });
  } catch (e) {
    REGELN_GEPRUEFT.delete(sprache);
    console.error("Regeln konnten nicht angewendet werden:", e && e.stack ? e.stack : e);
  }
}

function speicherFuer(env, sprache) {
  return env.WOERTERBUCH.get(env.WOERTERBUCH.idFromName(sprache));
}

/**
 * Durable Object "Wörterbuch" (eines je Sprache): der einzige Schreiber.
 * Hält das vollständige Wörterbuch und spiegelt es nach jeder Änderung nach KV ("woerterbuch:<sprache>"),
 * von wo die Seiten schnell gelesen werden. So geht bei gleichzeitigen Übersetzungen nichts verloren.
 */
export class WoerterbuchSpeicher extends DurableObject {
  async laden(sprache) {
    if (this.daten) return this.daten;
    let daten = await this.ctx.storage.get("daten");
    // Erster Start: bisherigen Stand aus KV übernehmen
    if (!daten) daten = (await this.env.UEBERSETZUNG.get(`woerterbuch:${sprache}`, { type: "json" })) || {};
    this.daten = daten;
    return daten;
  }

  async lesen(sprache) {
    return this.laden(sprache);
  }

  // Einmalig nach einer Änderung von Glossar oder Schutzliste: unpassende und veraltete Einträge verwerfen,
  // damit sie mit den neuen Regeln neu übersetzt werden
  async regelnAnwenden(sprache, pruefsumme) {
    const daten = await this.laden(sprache);
    if ((await this.ctx.storage.get("regeln")) === pruefsumme) return null;
    const glossar = (E.glossar && E.glossar[sprache]) || {};
    let entfernt = 0;
    for (const [q, z] of Object.entries(daten)) {
      const veraltet = /<n\d+\/>/.test(q); // altes Zahlenformat
      if (veraltet || !passtZuRegeln(q, bereinigen(q, z, sprache), glossar, E.nichtUebersetzen)) {
        delete daten[q];
        entfernt++;
      }
    }
    await this.ctx.storage.put("daten", daten);
    await this.ctx.storage.put("regeln", pruefsumme);
    await this.env.UEBERSETZUNG.put(`woerterbuch:${sprache}`, JSON.stringify(daten));
    console.log(`Regeln angewendet (${sprache}): ${entfernt} Einträge werden neu übersetzt`);
    return daten;
  }

  async ergaenzen(sprache, neu) {
    const daten = await this.laden(sprache);
    Object.assign(daten, neu);
    await this.ctx.storage.put("daten", daten);
    // KV-Schreibvorgänge nacheinander, jeweils mit dem neuesten Stand
    this.kette = (this.kette || Promise.resolve()).then(() =>
      this.env.UEBERSETZUNG.put(`woerterbuch:${sprache}`, JSON.stringify(this.daten))
    );
    await this.kette;
    return daten;
  }
}

// ---------------------------------------------------------------------------
// /api/uebersetzung: fehlende Texte übersetzen
// ---------------------------------------------------------------------------

const ANFRAGEN = new Map(); // IP → { minute, anzahl }

async function apiUebersetzung(request, env, url) {
  if (request.method !== "POST") return json({ ok: false, fehler: "Nur POST erlaubt." }, 405);
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return json({ ok: false, fehler: "Nicht erlaubt." }, 403);

  const ip = request.headers.get("CF-Connecting-IP") || "?";
  const minute = Math.floor(Date.now() / 60000);
  const zaehler = ANFRAGEN.get(ip);
  if (zaehler && zaehler.minute === minute) {
    if (++zaehler.anzahl > MAX_ANFRAGEN_PRO_MINUTE) return json({ ok: false, fehler: "Zu viele Anfragen." }, 429);
  } else {
    if (ANFRAGEN.size > 5000) ANFRAGEN.clear();
    ANFRAGEN.set(ip, { minute, anzahl: 1 });
  }

  let daten;
  try {
    daten = await request.json();
  } catch {
    return json({ ok: false, fehler: "Ungültige Anfrage." }, 400);
  }
  const sprache = daten && daten.sprache;
  if (!ZIELE.includes(sprache)) return json({ ok: false, fehler: "Unbekannte Sprache." }, 400);
  if (!Array.isArray(daten.texte)) return json({ ok: false, fehler: "Ungültige Anfrage." }, 400);

  await regelnSicherstellen(env, sprache);
  const texte = [...new Set(daten.texte.filter((x) => typeof x === "string" && x.length <= MAX_TEXTLAENGE))].slice(0, MAX_TEXTE);
  const woerterbuch = await woerterbuchLaden(env, sprache);
  const ergebnis = {};
  const fehlend = [];
  let zeichen = 0;
  for (const s of texte) {
    if (woerterbuch[s] !== undefined) ergebnis[s] = woerterbuch[s];
    else if (zeichen + s.length <= MAX_GESAMT) {
      fehlend.push(s);
      zeichen += s.length;
    }
  }

  let hinweis;
  if (fehlend.length && env.UEBERSETZUNG) {
    // Vielleicht hat ein anderer Aufruf sie gerade übersetzt: frisch aus dem Speicher nachsehen
    const aktuell = await woerterbuchFrisch(env, sprache);
    for (let i = fehlend.length - 1; i >= 0; i--) {
      if (aktuell[fehlend[i]] !== undefined) {
        ergebnis[fehlend[i]] = aktuell[fehlend[i]];
        fehlend.splice(i, 1);
      }
    }
  }
  if (fehlend.length && env.UEBERSETZUNG && env.DEEPL_API_KEY) {
    const extra = new Set(anpassungenWoerter(await anpassungenLive(env)));
    if (await adminSitzung(request, env)) for (const w of anpassungenWoerter(await anpassungenEntwurf(env))) extra.add(w);
    const pruefer = await wortschatz(env, url, extra);
    const gueltig = fehlend.filter((s) => strukturGueltig(s) && pruefer(s));
    if (gueltig.length < fehlend.length) hinweis = `${fehlend.length - gueltig.length} Text(e) abgelehnt (nicht auf der Website gefunden)`;
    if (gueltig.length) {
      try {
        const neu = await mitDeepL(env, sprache, gueltig);
        if (Object.keys(neu).length) {
          await woerterbuchErgaenzen(env, sprache, neu);
          Object.assign(ergebnis, neu);
        }
      } catch (e) {
        console.error("DeepL-Übersetzung fehlgeschlagen:", e && e.stack ? e.stack : e);
        hinweis = "DeepL-Fehler: " + String((e && e.message) || e).replace(/DeepL-Auth-Key\s+\S+/g, "").slice(0, 200);
      }
    }
  } else if (fehlend.length) {
    hinweis = "Übersetzung nicht möglich: " + (!env.UEBERSETZUNG ? "KV-Speicher UEBERSETZUNG fehlt" : "Secret DEEPL_API_KEY fehlt");
    console.warn(hinweis);
  }

  if (GLOSSAR_FEHLER) hinweis = (hinweis ? hinweis + " | " : "") + "Glossar-Fehler: " + GLOSSAR_FEHLER;
  if (LETZTES_GLOSSAR && Object.keys(ergebnis).length) hinweis = (hinweis ? hinweis + " | " : "") + "Glossar: " + LETZTES_GLOSSAR;
  return json(hinweis ? { ok: true, uebersetzungen: ergebnis, hinweis } : { ok: true, uebersetzungen: ergebnis });
}

/** Nur die Platzhalter <g0>…</g0>, <v0/> und <n0/> sind erlaubt, sauber verschachtelt. */
function strukturGueltig(s) {
  if (!hatBuchstaben(s)) return false;
  const offen = [];
  for (const m of s.matchAll(/<(\/?)([a-z]+)(\d+)(\/?)>|<|>/g)) {
    if (m[0] === "<" || m[0] === ">") return false;
    const [, zu, art, nr, leer] = m;
    if (art === "g" && !leer) {
      if (zu) {
        if (offen.pop() !== nr) return false;
      } else offen.push(nr);
    } else if (!((art === "v" || art === "n" || art === "z") && leer && !zu)) return false;
  }
  return offen.length === 0;
}

// Schutz vor Missbrauch: Es werden nur Texte übersetzt, deren Wörter auf der Website vorkommen.
let WORTSCHATZ = null;
async function wortschatz(env, url, extra = new Set()) {
  if (!WORTSCHATZ) {
    const quelltext = await (await env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" }))).text();
    WORTSCHATZ = new Set(woerter(quelltext));
  }
  return (s) => {
    const liste = woerter(unescXml(s.replace(/<[^>]*>/g, " ")));
    const unbekannt = liste.filter((w) => !WORTSCHATZ.has(w) && !extra.has(w)).length;
    return unbekannt <= Math.max(2, Math.floor(liste.length * 0.15));
  };
}
function woerter(text) {
  return (text.toLowerCase().match(/\p{L}[\p{L}\p{M}]*/gu) || []).filter((w) => w.length > 1);
}

// ---------------------------------------------------------------------------
// DeepL
// ---------------------------------------------------------------------------

function deeplBasis(env) {
  if (env.DEEPL_API_URL) return env.DEEPL_API_URL.replace(/\/$/, "");
  return env.DEEPL_API_KEY.trim().endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
}

async function deepl(env, pfad, koerper, methode = "POST") {
  const antwort = await fetch(deeplBasis(env) + pfad, {
    method: methode,
    headers: { Authorization: `DeepL-Auth-Key ${env.DEEPL_API_KEY.trim()}`, "Content-Type": "application/json" },
    body: koerper ? JSON.stringify(koerper) : undefined,
  });
  if (!antwort.ok) throw new Error(`DeepL ${pfad}: HTTP ${antwort.status} ${await antwort.text()}`);
  return antwort.status === 204 ? null : antwort.json().catch(() => null);
}

async function mitDeepL(env, sprache, texte) {
  const ziel = E.sprachen[sprache];
  const zeichen = texte.reduce((n, s) => n + s.length, 0);

  // Monatslimit
  const monat = new Date().toISOString().slice(0, 7);
  const verbrauchSchluessel = `verbrauch:${monat}`;
  const verbraucht = Number(await env.UEBERSETZUNG.get(verbrauchSchluessel)) || 0;
  if (verbraucht + zeichen > E.monatsLimitZeichen) {
    throw new Error(`Monatslimit erreicht (${verbraucht} von ${E.monatsLimitZeichen} Zeichen)`);
  }

  const glossarId = await glossarSicherstellen(env, sprache).catch((e) => {
    GLOSSAR_FEHLER = String((e && e.message) || e).slice(0, 300);
    console.error("Glossar konnte nicht angelegt werden:", GLOSSAR_FEHLER);
    return null;
  });
  if (glossarId) GLOSSAR_FEHLER = null;
  LETZTES_GLOSSAR = glossarId ? String(glossarId).slice(0, 8) : "keins";

  const neu = {};
  for (let i = 0; i < texte.length; i += DEEPL_STAPEL) {
    const stapel = texte.slice(i, i + DEEPL_STAPEL);
    const koerper = {
      text: stapel.map((s) => zahlenAlsZiffern(begriffeSchuetzen(s))),
      context: KONTEXT,
      source_lang: E.quelle.toUpperCase(),
      target_lang: ziel.deepl,
      tag_handling: "xml",
      ignore_tags: ["k"],
      split_sentences: "nonewlines",
    };
    if (ziel.foermlich) koerper.formality = "prefer_more";
    if (glossarId) koerper.glossary_id = glossarId;
    const { translations } = await deepl(env, "/v2/translate", koerper);
    stapel.forEach((s, j) => {
      const u = translations && translations[j] && translations[j].text;
      if (typeof u === "string" && u.trim()) neu[s] = zahlenZurueck(u.replace(/<\/?k>/g, ""), s);
    });
  }

  await env.UEBERSETZUNG.put(verbrauchSchluessel, String(verbraucht + zeichen), { expirationTtl: 60 * 60 * 24 * 70 });
  return neu;
}

// Hinweis für DeepL (wird nicht übersetzt und nicht berechnet): verbessert die Wortwahl bei kurzen Texten
const KONTEXT =
  "Website eines deutschen Herstellers von Klebetechnik aus Essen: XY-Klebeplotter (GLUEJET, TAPEJET) für " +
  "Verpackungen, Wellpappe und Displays, Heißklebepistolen, Schmelzklebstoffe und Kaltleim. Kurze Texte sind " +
  "Menüpunkte, Überschriften, Schaltflächen, Tabellen oder Formularfelder. Raupe = Klebstoffraupe, " +
  "Klebebild = Muster des Klebstoffauftrags, Auftrag = Klebstoffauftrag, Anlage = Maschine, Arbeitsplatz = Maschinenstation.";

// Zahlen-Platzhalter <z0/> … für DeepL durch echte, eindeutige Zahlen ersetzen (11, 12, …) und danach zurück.
// Mit echten Zahlen bildet DeepL die Sätze richtig; Platzhalter-Tags landen sonst oft an der falschen Stelle.
function zahlenAlsZiffern(s) {
  return s.replace(/<z(\d+)\/>/g, (m, nr) => (Number(nr) < 80 ? String(11 + Number(nr)) : m));
}
function zahlenZurueck(u, quelle) {
  const anzahl = (quelle.match(/<z\d+\/>/g) || []).length;
  for (let i = 0; i < anzahl && i < 80; i++) {
    const muster = new RegExp(`(?<![\\d.,])${11 + i}(?![\\d]|[.,]\\d)`);
    const alsJahr = new RegExp(`(?<![\\d.,])(?:19|20)${11 + i}(?![\\d]|[.,]\\d)`); // DeepL macht manchmal ein Jahr daraus
    if (muster.test(u)) u = u.replace(muster, `<z${i}/>`);
    else if (alsJahr.test(u)) u = u.replace(alsJahr, `<z${i}/>`);
    else u = u + ` <z${i}/>`; // Zahl nicht wiedergefunden: wenigstens nicht verlieren
  }
  return u;
}

let GLOSSAR_FEHLER = null;
let LETZTES_GLOSSAR = null;

// Begriffe aus "nichtUebersetzen" in <k>…</k> einpacken; DeepL lässt sie dann unverändert.
const BEGRIFFE = [...E.nichtUebersetzen].sort((a, b) => b.length - a.length);
const BEGRIFF_MUSTER = BEGRIFFE.length
  ? new RegExp(`(?<![\\p{L}\\d])(?:${BEGRIFFE.map((b) => escXml(b).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\d])`, "gu")
  : null;
function begriffeSchuetzen(s) {
  if (!BEGRIFF_MUSTER) return s;
  // Nur Textteile bearbeiten, nicht die Platzhalter-Tags
  return s.split(/(<[^>]*>)/).map((teil) => (teil.startsWith("<") ? teil : teil.replace(BEGRIFF_MUSTER, "<k>$&</k>"))).join("");
}

// Ein gemeinsames, mehrsprachiges DeepL-Glossar für alle Zielsprachen (DeepL Free erlaubt nur wenige Glossare).
// Ändern sich die Einträge, werden alte Bickers-Glossare gelöscht und ein neues angelegt.
async function glossarSicherstellen(env, sprache) {
  if (!Object.keys((E.glossar && E.glossar[sprache]) || {}).length) return null;
  const woerterbuecher = ZIELE.map((ziel) => {
    const eintraege = Object.entries((E.glossar && E.glossar[ziel]) || {}).filter(([a, b]) => a.trim() && b.trim());
    return { source_lang: E.quelle, target_lang: ziel, entries: eintraege.map(([a, b]) => `${a.trim()}\t${b.trim()}`).join("\n"), entries_format: "tsv" };
  }).filter((w) => w.entries);
  const pruefsumme = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(woerterbuecher))))]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const schluessel = "glossar:alle";
  const gespeichert = await env.UEBERSETZUNG.get(schluessel, { type: "json" });
  if (gespeichert && gespeichert.pruefsumme === pruefsumme) return gespeichert.id;

  // alte Bickers-Glossare entfernen (v2 und v3), um Platz zu schaffen
  for (const pfad of ["/v3/glossaries", "/v2/glossaries"]) {
    try {
      const liste = await deepl(env, pfad, null, "GET");
      for (const g of (liste && liste.glossaries) || []) {
        if (String(g.name || "").startsWith("bickers-website")) await deepl(env, `${pfad}/${g.glossary_id}`, null, "DELETE").catch(() => {});
      }
    } catch (e) {
      console.warn("Glossare konnten nicht aufgelistet werden:", e && e.message ? e.message : e);
    }
  }

  const glossar = await deepl(env, "/v3/glossaries", { name: `bickers-website-${pruefsumme}`, dictionaries: woerterbuecher });
  await env.UEBERSETZUNG.put(schluessel, JSON.stringify({ id: glossar.glossary_id, pruefsumme }));
  return glossar.glossary_id;
}

// ---------------------------------------------------------------------------
// Sitemap und robots.txt
// ---------------------------------------------------------------------------

async function sitemap(env) {
  const seiten = Object.keys(ADRESSEN).filter((a) => !NOINDEX.includes(a) && !MIT_ID[a] && !WEITER[a]);
  let artikel = [];
  try { if (env && env.SHOP) artikel = (await env.SHOP.get(env.SHOP.idFromName("shop")).katalog()).produkte.filter((p) => !p.test).map((p) => p.id); } catch (e) { console.error("Sitemap: Artikel:", e); }
  const eintrag = (ansicht, id) => {
    const alternativen =
      SPRACHEN.map((s) => `    <xhtml:link rel="alternate" hreflang="${s}" href="${adresseVon(s, ansicht, id)}"/>`).join("\n") +
      `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${ansicht === "start" ? E.site + "/" : adresseVon(E.quelle, ansicht, id)}"/>`;
    return SPRACHEN.map((s) => `  <url>\n    <loc>${adresseVon(s, ansicht, id)}</loc>\n${alternativen}\n  </url>`);
  };
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    [...seiten.flatMap((a) => eintrag(a, null)), ...artikel.flatMap((id) => eintrag("shop-artikel", id))]
      .join("\n") +
    `\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

function robots() {
  return new Response(`User-agent: *\nDisallow: /api/\nDisallow: /admin/\n\nSitemap: ${E.site}/sitemap.xml\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------

function cookie(request, name) {
  const kopf = request.headers.get("Cookie") || "";
  const m = kopf.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function weiterleiten(ziel, status) {
  return new Response(null, { status, headers: { Location: ziel } });
}

function json(objekt, status = 200) {
  return new Response(JSON.stringify(objekt), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
