// Bickers Website – Impressum und Datenschutzerklärung von eRecht24
//
// Die Seiten /de/impressum/ und /de/datenschutz/ (und die Sprachversionen) fragen
//   GET /api/rechtstexte/impressum?sprache=de|en
//   GET /api/rechtstexte/datenschutz?sprache=de|en
// Dieser Worker holt die Texte über die eRecht24-Rechtstexte-API (Premium) und
// speichert sie im KV-Speicher zwischen. eRecht24 wird höchstens alle 6 Stunden
// gefragt; ist eRecht24 nicht erreichbar, bleibt der zuletzt gespeicherte Text.
// Antwortet weder eRecht24 noch der Speicher, zeigt die Website den in index.html
// hinterlegten Text.
//
// Einrichtung (siehe RECHTSTEXTE.md):
//   ERECHT24_API_KEY (Typ "Secret") – API-Schlüssel des eRecht24-Projekts für bickers.de
//
// Schnittstelle laut offiziellem SDK (github.com/eRecht24/rechtstexte-sdk):
//   https://api.e-recht24.de/v2/imprint, /v2/privacyPolicy
//   Header "eRecht24-api-key"; Antwort JSON mit html_de, html_en, created, modified, warnings

const API = "https://api.e-recht24.de/v2/";
const ARTEN = { impressum: "imprint", datenschutz: "privacyPolicy" };
const NEU_LADEN_NACH = 6 * 60 * 60 * 1000; // 6 Stunden
const SPEICHER_PREFIX = "rechtstexte:";

export async function rechtstexteRoute(request, env, ctx) {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/api\/rechtstexte\/(impressum|datenschutz)$/);
  if (!m) return antwort({ ok: false, fehler: "Unbekannter Rechtstext." }, 404);
  if (request.method !== "GET") return antwort({ ok: false, fehler: "Nur GET erlaubt." }, 405);

  const art = m[1];
  const sprache = url.searchParams.get("sprache") === "en" ? "en" : "de";
  const daten = await rechtstextHolen(art, env, ctx);
  if (!daten) return antwort({ ok: false }, 404); // Website zeigt dann ihren eigenen Text

  const html = sprache === "en" && daten.html_en ? daten.html_en : daten.html_de;
  if (!html) return antwort({ ok: false }, 404);
  return antwort(
    { ok: true, art, sprache: sprache === "en" && daten.html_en ? "en" : "de", html, stand: standText(daten.modified, sprache) },
    200,
    { "Cache-Control": "public, max-age=600" }
  );
}

async function rechtstextHolen(art, env, ctx) {
  const schluessel = SPEICHER_PREFIX + art;
  let gespeichert = null;
  if (env.UEBERSETZUNG) {
    try { gespeichert = await env.UEBERSETZUNG.get(schluessel, "json"); } catch (_) { gespeichert = null; }
  }
  const frisch = gespeichert && Date.now() - (gespeichert.geholt || 0) < NEU_LADEN_NACH;
  if (frisch || !env.ERECHT24_API_KEY) return gespeichert;

  const laden = (async () => {
    try {
      const r = await fetch(API + ARTEN[art], {
        headers: { "eRecht24-api-key": env.ERECHT24_API_KEY, Accept: "application/json" },
      });
      if (!r.ok) throw new Error("eRecht24 antwortet mit " + r.status);
      const j = await r.json();
      if (!j || (!j.html_de && !j.html_en)) throw new Error("eRecht24: leere Antwort");
      const neu = {
        html_de: bereinigen(j.html_de || ""),
        html_en: bereinigen(j.html_en || ""),
        modified: j.modified || j.created || "",
        geholt: Date.now(),
      };
      if (env.UEBERSETZUNG) await env.UEBERSETZUNG.put(schluessel, JSON.stringify(neu));
      return neu;
    } catch (e) {
      console.error("Rechtstexte:", e && e.message ? e.message : e);
      return gespeichert; // alter Stand bleibt
    }
  })();

  // Mit gespeichertem Text sofort antworten und im Hintergrund aktualisieren
  if (gespeichert && ctx && ctx.waitUntil) { ctx.waitUntil(laden); return gespeichert; }
  return laden;
}

// Nur Text und einfache Auszeichnung zulassen: keine Skripte, Stile, Formulare oder Ereignis-Attribute
function bereinigen(html) {
  return String(html)
    .replace(/<\s*(script|style|iframe|object|embed|form|template)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*\/?\s*(script|style|iframe|object|embed|form|template|link|meta|base)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}

function standText(wert, sprache) {
  const d = wert ? new Date(String(wert).replace(" ", "T")) : null;
  if (!d || isNaN(d)) return "";
  return d.toLocaleDateString(sprache === "en" ? "en-GB" : "de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });
}

function antwort(daten, status = 200, kopf = {}) {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "X-Robots-Tag": "noindex", ...kopf },
  });
}
