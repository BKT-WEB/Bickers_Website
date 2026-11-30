var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker/formular.js
import { EmailMessage } from "cloudflare:email";
var ABSENDER = "website@formular.bickers.de";
var ABSENDER_NAME = "Bickers Website";
var EMPFAENGER = {
  kontakt: "sales@bickers.de",
  angebot: "sales@bickers.de",
  angebotPlotter: "sales@gluejet.com",
  // Angebote für GLUEJET / TAPEJET
  showroom: "sales@gluejet.com",
  bewerbung: "info@bickers.de"
};
var KONTAKT_THEMEN = {
  "Klebstoffberatung": "sales@bickers.de",
  "Klebepistolen und Zubeh\xF6r": "sales@bickers.de",
  "Industriemaschinen (GLUEJET / TAPEJET)": "sales@gluejet.com",
  "Ersatzteile und Reparaturen": "sales@bickers.de",
  "Bestellung und Lieferung": "sales@bickers.de",
  "Allgemeine Anfrage": "sales@bickers.de"
};
var FORMULAR_NAMEN = {
  kontakt: "Kontakt",
  angebot: "Angebotsanfrage",
  showroom: "Showroom-Anfrage",
  bewerbung: "Bewerbung"
};
var MAX_DATEI = 10 * 1024 * 1024;
var MAX_GESAMT = 10 * 1024 * 1024;
var MAX_DATEIEN = 10;
var MAX_FELDER = 40;
var MAX_FELDLAENGE = 5e3;
var ENDUNGEN = ["pdf", "jpg", "jpeg", "png", "webp", "dxf", "dwg", "doc", "docx", "xls", "xlsx", "zip"];
var FEHLER_ALLGEMEIN = "Ihre Nachricht konnte leider nicht gesendet werden. Bitte schreiben Sie uns direkt an sales@bickers.de.";
var INTERN = /* @__PURE__ */ new Set(["formular", "website", "thema", "produkt", "betreff", "email"]);
var formular_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/formular") {
      if (request.method !== "POST") {
        return antwort({ ok: false, fehler: "Nur POST erlaubt." }, 405);
      }
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) {
        return antwort({ ok: false, fehler: "Nicht erlaubt." }, 403);
      }
      const laenge = Number(request.headers.get("Content-Length") || 0);
      if (laenge > MAX_GESAMT + 1024 * 1024) {
        return antwort({ ok: false, fehler: "Die Anh\xE4nge sind zusammen gr\xF6\xDFer als 10 MB." }, 413);
      }
      try {
        return await formularSenden(request, env);
      } catch (e) {
        console.error("Formular-Versand fehlgeschlagen:", e && e.stack ? e.stack : e);
        return antwort({ ok: false, fehler: FEHLER_ALLGEMEIN }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
async function formularSenden(request, env) {
  const daten = await request.formData();
  if (textWert(daten.get("website")).trim() !== "") {
    return antwort({ ok: true });
  }
  const art = textWert(daten.get("formular"));
  if (!FORMULAR_NAMEN[art]) {
    return antwort({ ok: false, fehler: "Unbekanntes Formular." }, 400);
  }
  const thema = einzeilig(textWert(daten.get("thema")));
  const produkt = einzeilig(textWert(daten.get("produkt")));
  const empfaenger = empfaengerFuer(art, thema, produkt);
  const email = textWert(daten.get("email")).trim();
  if (email.length > 254 || !/^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[A-Za-z]{2,}$/.test(email)) {
    return antwort({ ok: false, fehler: "Bitte geben Sie eine g\xFCltige E-Mail-Adresse an." }, 400);
  }
  const betreff = einzeilig(textWert(daten.get("betreff"))).slice(0, 200) || FORMULAR_NAMEN[art] + (produkt ? ": " + produkt : "");
  const zeilen = [];
  const anhaenge = [];
  let anzahlFelder = 0;
  let gesamt = 0;
  for (const [name, wert] of daten.entries()) {
    if (typeof wert === "string") {
      if (INTERN.has(name)) continue;
      if (++anzahlFelder > MAX_FELDER) {
        return antwort({ ok: false, fehler: "Zu viele Felder." }, 400);
      }
      const inhalt = wert.trim().slice(0, MAX_FELDLAENGE);
      if (!inhalt) continue;
      const bezeichnung = einzeilig(name).slice(0, 60);
      zeilen.push(inhalt.includes("\n") ? `${bezeichnung}:
${inhalt}
` : `${bezeichnung}: ${inhalt}`);
      continue;
    }
    if (!wert || !wert.name && !wert.size) continue;
    if (anhaenge.length >= MAX_DATEIEN) {
      return antwort({ ok: false, fehler: `Bitte h\xF6chstens ${MAX_DATEIEN} Dateien anh\xE4ngen.` }, 400);
    }
    const dateiName = sichererDateiname(wert.name);
    const endung = (dateiName.split(".").pop() || "").toLowerCase();
    if (!ENDUNGEN.includes(endung)) {
      return antwort({ ok: false, fehler: `Der Dateityp von \u201E${dateiName}\u201C ist nicht erlaubt.` }, 400);
    }
    if (wert.size > MAX_DATEI) {
      return antwort({ ok: false, fehler: `\u201E${dateiName}\u201C ist gr\xF6\xDFer als 10 MB.` }, 413);
    }
    gesamt += wert.size;
    if (gesamt > MAX_GESAMT) {
      return antwort({ ok: false, fehler: "Die Anh\xE4nge sind zusammen gr\xF6\xDFer als 10 MB." }, 413);
    }
    anhaenge.push({
      name: dateiName,
      typ: /^[\w.+-]+\/[\w.+-]+$/.test(wert.type || "") ? wert.type : "application/octet-stream",
      inhalt: new Uint8Array(await wert.arrayBuffer())
    });
  }
  const zeit = (/* @__PURE__ */ new Date()).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  const regel = art === "kontakt" && thema ? `Anliegen \u201E${thema}\u201C` : art === "angebot" && produkt ? `Produkt \u201E${produkt}\u201C` : FORMULAR_NAMEN[art];
  const text = [
    `Neue Anfrage \xFCber die Website \u2013 Formular: ${FORMULAR_NAMEN[art]}`,
    `Eingegangen: ${zeit}`,
    `Zugeordnet nach: ${regel} \u2192 ${empfaenger}`,
    "",
    `E-Mail: ${email}`,
    thema ? `Anliegen: ${thema}` : null,
    produkt ? `Produkt: ${produkt}` : null,
    ...zeilen,
    "",
    anhaenge.length ? `Anh\xE4nge (${anhaenge.length}): ${anhaenge.map((a) => a.name).join(", ")}` : "Keine Anh\xE4nge.",
    "",
    "\u2014",
    "Mit \u201EAntworten\u201C schreiben Sie direkt an den Absender des Formulars."
  ].filter((z) => z !== null).join("\n").replace(/\r?\n/g, "\r\n");
  const roh = mimeNachricht({
    an: empfaenger,
    antwortAn: email,
    betreff,
    text,
    anhaenge
  });
  await env.FORMULAR.send(new EmailMessage(ABSENDER, empfaenger, roh));
  return antwort({ ok: true });
}
__name(formularSenden, "formularSenden");
function empfaengerFuer(art, thema, produkt) {
  if (art === "kontakt") return KONTAKT_THEMEN[thema] || EMPFAENGER.kontakt;
  if (art === "angebot") return /GLUEJET|TAPEJET/i.test(produkt) ? EMPFAENGER.angebotPlotter : EMPFAENGER.angebot;
  return EMPFAENGER[art];
}
__name(empfaengerFuer, "empfaengerFuer");
function mimeNachricht({ an, antwortAn, betreff, text, anhaenge }) {
  const grenze = "----=_Bickers_" + crypto.randomUUID();
  const domain = ABSENDER.split("@")[1];
  const kopf = [
    `From: ${kodiereKopf(ABSENDER_NAME)} <${ABSENDER}>`,
    `To: <${an}>`,
    `Reply-To: <${antwortAn}>`,
    `Subject: ${kodiereKopf(betreff)}`,
    `Date: ${(/* @__PURE__ */ new Date()).toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${grenze}"`
  ].join("\r\n");
  const teile = [
    `--${grenze}\r
Content-Type: text/plain; charset=utf-8\r
Content-Transfer-Encoding: base64\r
\r
` + base64Zeilen(new TextEncoder().encode(text)) + "\r\n"
  ];
  for (const a of anhaenge) {
    const ascii = a.name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
    teile.push(
      `--${grenze}\r
Content-Type: ${a.typ}; name="${ascii}"\r
Content-Disposition: attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.name)}\r
Content-Transfer-Encoding: base64\r
\r
` + base64Zeilen(a.inhalt) + "\r\n"
    );
  }
  return kopf + "\r\n\r\n" + teile.join("") + `--${grenze}--\r
`;
}
__name(mimeNachricht, "mimeNachricht");
function kodiereKopf(wert) {
  if (/^[\x20-\x7E]*$/.test(wert)) return wert;
  const stuecke = [];
  let aktuell = "";
  for (const zeichen of wert) {
    if (new TextEncoder().encode(aktuell + zeichen).length > 45) {
      stuecke.push(aktuell);
      aktuell = "";
    }
    aktuell += zeichen;
  }
  if (aktuell) stuecke.push(aktuell);
  return stuecke.map((s) => `=?UTF-8?B?${base64(new TextEncoder().encode(s))}?=`).join("\r\n ");
}
__name(kodiereKopf, "kodiereKopf");
function base64(bytes) {
  let binaer = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    binaer += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  }
  return btoa(binaer);
}
__name(base64, "base64");
function base64Zeilen(bytes) {
  return base64(bytes).replace(/.{76}/g, "$&\r\n");
}
__name(base64Zeilen, "base64Zeilen");
function textWert(wert) {
  return typeof wert === "string" ? wert : "";
}
__name(textWert, "textWert");
function einzeilig(wert) {
  return String(wert).replace(/[\x00-\x1F\x7F]+/g, " ").replace(/\s+/g, " ").trim();
}
__name(einzeilig, "einzeilig");
function sichererDateiname(name) {
  const basis = String(name || "datei").split(/[\\/]/).pop();
  return einzeilig(basis).replace(/["<>|*?:]/g, "_").slice(0, 120) || "datei";
}
__name(sichererDateiname, "sichererDateiname");
function antwort(objekt, status = 200) {
  return new Response(JSON.stringify(objekt), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
__name(antwort, "antwort");

// worker/uebersetzung-einstellungen.js
var EINSTELLUNGEN = {
  // Adresse der Live-Website (für Canonical, hreflang und Sitemap)
  site: "https://www.bickers.de",
  // Ausgangssprache der Website
  quelle: "de",
  // Zielsprachen. "deepl" ist der Sprachcode für DeepL (EN-GB = britisches Englisch, EN-US = amerikanisch).
  // "foermlich": Sie-Form / usted / vous verwenden.
  sprachen: {
    de: { name: "Deutsch", kurz: "DE" },
    en: { name: "English", kurz: "EN", deepl: "EN-GB" },
    es: { name: "Espa\xF1ol", kurz: "ES", deepl: "ES", foermlich: true },
    fr: { name: "Fran\xE7ais", kurz: "FR", deepl: "FR", foermlich: true }
  },
  // Sprache für Besucher, deren Browsersprache keine der obigen ist
  standardFremdsprache: "en",
  // Begriffe, die NIE übersetzt werden (Groß-/Kleinschreibung zählt).
  nichtUebersetzen: [
    "Bickers Klebetechnik GmbH",
    "Bickers Klebetechnik",
    "Bickers",
    "GLUEJET",
    "TAPEJET",
    "TRIPLE-Smart-Head",
    "DuraBlue",
    "Exakt",
    "Magnolit",
    "Elcoleit",
    "Nordson",
    "Meler",
    "Lamina",
    "JMP"
  ],
  // Bereiche der Seite, die nicht übersetzt werden (CSS-Selektoren).
  // Zusätzlich gilt im HTML immer: translate="no" oder class="notranslate".
  nichtUebersetzenBereiche: [
    "#footContact",
    // Firmenadresse, Telefon und E-Mail im Fußbereich
    ".dn",
    // interne Entwurfsnotizen (unsichtbar)
    ".demo-bar"
    // Demo-Leiste (unsichtbar)
  ],
  // Unterseiten (Name nach dem # in der Adresse), die nur auf Deutsch angezeigt werden.
  nurDeutschSeiten: ["livegang-checkliste"],
  // Glossar: Fachbegriffe, die immer gleich übersetzt werden.
  // VORSCHLAG – bitte von jemandem mit Fachkenntnis in der jeweiligen Sprache prüfen.
  glossar: {
    en: {
      "Klebeplotter": "glue plotter",
      "XY-Klebeplotter": "XY glue plotter",
      "Klebebandplotter": "tape plotter",
      "Schmelzklebstoff": "hot melt adhesive",
      "Schmelzklebstoffe": "hot melt adhesives",
      "Kaltklebstoff": "cold glue",
      "Kaltklebstoffe": "cold glues",
      "Klebepistole": "glue gun",
      "Klebepistolen": "glue guns",
      "Hei\xDFklebepistole": "hot glue gun",
      "Tankschmelzger\xE4t": "tank melter",
      "Musterverklebung": "sample bonding",
      "Wellpappe": "corrugated board"
    },
    es: {
      "Schmelzklebstoff": "adhesivo termofusible",
      "Schmelzklebstoffe": "adhesivos termofusibles",
      "Klebepistole": "pistola de cola",
      "Klebepistolen": "pistolas de cola",
      "Wellpappe": "cart\xF3n ondulado"
    },
    fr: {
      "Schmelzklebstoff": "colle thermofusible",
      "Schmelzklebstoffe": "colles thermofusibles",
      "Klebepistole": "pistolet \xE0 colle",
      "Klebepistolen": "pistolets \xE0 colle",
      "Wellpappe": "carton ondul\xE9"
    }
  },
  // Bilder, PDFs und Videos je Sprache austauschen.
  // "alle" gilt für alle Fremdsprachen; einzelne Sprachen können abweichen, z. B. { alle: "…", fr: "…" }.
  medien: {
    "img/pro-tj-de.webp": { alle: "img/pro-tj-en.webp" },
    "pdf/TAPEJET-DE.pdf": { alle: "pdf/TAPEJET-EN.pdf" }
  },
  // Höchstens so viele Zeichen pro Monat an DeepL schicken (DeepL API Free: 500.000).
  monatsLimitZeichen: 48e4
};

// uebersetzung/kern.js
var ZAHL = /\d+(?:[.,]\d+)*/g;
function normLeer(text) {
  return String(text).replace(/[ \t\n\r\f]+/g, " ");
}
__name(normLeer, "normLeer");
function escXml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
__name(escXml, "escXml");
function unescXml(text) {
  return String(text).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
__name(unescXml, "unescXml");
function maskiere(text, zahlen) {
  return escXml(text).replace(ZAHL, (z) => `<n${zahlen.push(z) - 1}/>`);
}
__name(maskiere, "maskiere");
function schluesselFuerText(text) {
  const zahlen = [];
  return { schluessel: maskiere(normLeer(text).trim(), zahlen), zahlen };
}
__name(schluesselFuerText, "schluesselFuerText");
function zahlenEinsetzen(uebersetzung, zahlen) {
  return uebersetzung.replace(/<n(\d+)\s*\/>|<n(\d+)>\s*<\/n\d+>/g, (m, a, b) => {
    const z = zahlen[Number(a ?? b)];
    return z === void 0 ? "" : escXml(z);
  });
}
__name(zahlenEinsetzen, "zahlenEinsetzen");
function textAusUebersetzung(uebersetzung, zahlen) {
  return unescXml(zahlenEinsetzen(uebersetzung, zahlen).replace(/<\/?[a-z][^>]*>/gi, ""));
}
__name(textAusUebersetzung, "textAusUebersetzung");
function hatBuchstaben(text) {
  return /\p{L}/u.test(String(text).replace(/<[^>]*>/g, ""));
}
__name(hatBuchstaben, "hatBuchstaben");

// worker/uebersetzung.js
var SPRACHEN = Object.keys(EINSTELLUNGEN.sprachen);
var ZIELE = SPRACHEN.filter((s) => s !== EINSTELLUNGEN.quelle);
var COOKIE = "sprache";
var MAX_TEXTE = 150;
var MAX_TEXTLAENGE = 5e3;
var MAX_GESAMT2 = 6e4;
var MAX_ANFRAGEN_PRO_MINUTE = 40;
var DEEPL_STAPEL = 40;
async function uebersetzungRoute(request, env, ctx) {
  const url = new URL(request.url);
  const pfad = url.pathname;
  if (pfad === "/api/uebersetzung") return apiUebersetzung(request, env, url);
  if (pfad === "/sitemap.xml") return sitemap();
  if (pfad === "/robots.txt") return robots();
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (pfad === "/" || pfad === "/index.html") return startseite(request, env, url);
  const m = pfad.match(/^\/([a-z]{2})(\/.*)?$/);
  if (!m || !SPRACHEN.includes(m[1])) return null;
  const sprache = m[1];
  const rest = m[2] || "";
  if (rest === "") return weiterleiten(`/${sprache}/${url.search}`, 301);
  if (rest === "/" || rest === "/index.html") return seite(request, env, sprache);
  if (/\.[a-z0-9]{2,5}$/i.test(rest)) {
    return env.ASSETS.fetch(new Request(new URL(rest + url.search, url), request));
  }
  return null;
}
__name(uebersetzungRoute, "uebersetzungRoute");
async function startseite(request, env, url) {
  const ziel = gewuenschteSprache(request);
  if (ziel && ziel !== EINSTELLUNGEN.quelle) {
    const antwort3 = weiterleiten(`/${ziel}/${url.search}`, 302);
    antwort3.headers.set("Vary", "Accept-Language, Cookie");
    antwort3.headers.set("Cache-Control", "private, no-store");
    return antwort3;
  }
  const antwort2 = await seite(request, env, EINSTELLUNGEN.quelle);
  antwort2.headers.set("Vary", "Accept-Language, Cookie");
  return antwort2;
}
__name(startseite, "startseite");
function gewuenschteSprache(request) {
  const gewaehlt = cookie(request, COOKIE);
  if (gewaehlt && SPRACHEN.includes(gewaehlt)) return gewaehlt;
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || /bot|crawl|spider|slurp|google|bing|yandex|baidu|duckduck|facebookexternalhit|preview|lighthouse|headless|curl|wget|python|httpclient|monitor/i.test(ua)) {
    return null;
  }
  const kopf = request.headers.get("Accept-Language");
  if (!kopf) return null;
  const wuensche = kopf.split(",").map((teil) => {
    const [code, ...param] = teil.trim().split(";");
    const q = param.map((p) => p.trim()).find((p) => p.startsWith("q="));
    return { code: code.toLowerCase().slice(0, 2), q: q ? Number(q.slice(2)) || 0 : 1 };
  }).filter((w) => w.code && w.code !== "*" && w.q > 0).sort((a, b) => b.q - a.q);
  if (!wuensche.length) return null;
  const treffer = wuensche.find((w) => SPRACHEN.includes(w.code));
  if (!SPRACHEN.includes(wuensche[0].code) && !(treffer && treffer.code === EINSTELLUNGEN.quelle)) {
    return EINSTELLUNGEN.standardFremdsprache;
  }
  return treffer ? treffer.code : null;
}
__name(gewuenschteSprache, "gewuenschteSprache");
async function seite(request, env, sprache) {
  const original = await env.ASSETS.fetch(new Request(new URL("/", request.url), { method: "GET" }));
  if (!original.ok) return original;
  const fremd = sprache !== EINSTELLUNGEN.quelle;
  const woerterbuch = fremd ? await woerterbuchLaden(env, sprache) : {};
  const t = /* @__PURE__ */ __name((text) => {
    if (!fremd) return text;
    const { schluessel, zahlen } = schluesselFuerText(text);
    const u = woerterbuch[schluessel];
    return u ? textAusUebersetzung(u, zahlen) : text;
  }, "t");
  const hreflang = SPRACHEN.map((s) => `<link rel="alternate" hreflang="${s}" href="${EINSTELLUNGEN.site}/${s}/">`).join("") + `<link rel="alternate" hreflang="x-default" href="${EINSTELLUNGEN.site}/">`;
  let titel = "";
  let headErledigt = false;
  const rewriter = new HTMLRewriter().on("html", {
    element(el) {
      el.setAttribute("lang", sprache);
      if (fremd) el.setAttribute("class", "ue-laedt");
    }
  }).on("head", {
    element(el) {
      if (headErledigt || !fremd) return;
      headErledigt = true;
      const daten = {
        sprache,
        quelle: EINSTELLUNGEN.quelle,
        site: EINSTELLUNGEN.site,
        woerterbuch,
        medien: medienFuer(sprache),
        bereiche: ["[translate=no]", ".notranslate", ...EINSTELLUNGEN.nichtUebersetzenBereiche].join(","),
        nurDeutsch: EINSTELLUNGEN.nurDeutschSeiten
      };
      el.append(
        `<style>html.ue-laedt body{visibility:hidden}</style><script>window.__UEBERSETZUNG=${jsonImScript(daten)};setTimeout(function(){document.documentElement.classList.remove('ue-laedt')},3000)<\/script><script type="module" src="/uebersetzung/client.js"><\/script>`,
        { html: true }
      );
    }
  }).on("title", {
    text(stueck) {
      titel += stueck.text;
      stueck.remove();
      if (stueck.lastInTextNode) stueck.after(escXml(t(titel)), { html: true });
    }
  }).on('meta[name="description"]', {
    element(el) {
      const inhalt = el.getAttribute("content");
      if (inhalt) el.setAttribute("content", t(inhalt));
    }
  }).on('link[rel="canonical"]', {
    element(el) {
      el.setAttribute("href", `${EINSTELLUNGEN.site}/${sprache}/`);
      el.after(hreflang, { html: true });
    }
  }).on("script", {
    text(stueck) {
      if (fremd && stueck.text.includes("documentElement.lang='de'")) {
        stueck.replace(stueck.text.replace("documentElement.lang='de'", `documentElement.lang='${sprache}'`), { html: true });
      }
    }
  });
  const kopf = new Headers(original.headers);
  kopf.delete("ETag");
  kopf.delete("Content-Length");
  kopf.set("Content-Type", "text/html; charset=utf-8");
  kopf.set("Content-Language", sprache);
  kopf.set("Cache-Control", "public, max-age=0, must-revalidate");
  return rewriter.transform(new Response(original.body, { status: 200, headers: kopf }));
}
__name(seite, "seite");
function medienFuer(sprache) {
  const liste = {};
  for (const [von, ziel] of Object.entries(EINSTELLUNGEN.medien || {})) {
    const nach = typeof ziel === "string" ? ziel : ziel[sprache] || ziel.alle;
    if (nach) liste[von.replace(/^\.?\//, "")] = nach.replace(/^\.?\//, "");
  }
  return liste;
}
__name(medienFuer, "medienFuer");
function jsonImScript(wert) {
  return JSON.stringify(wert).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
__name(jsonImScript, "jsonImScript");
var ZWISCHENSPEICHER = /* @__PURE__ */ new Map();
var ZWISCHENSPEICHER_MS = 20 * 1e3;
async function woerterbuchLaden(env, sprache, frisch = false) {
  if (!env.UEBERSETZUNG) return {};
  const z = ZWISCHENSPEICHER.get(sprache);
  if (!frisch && z && Date.now() - z.zeit < ZWISCHENSPEICHER_MS) return z.daten;
  const daten = await env.UEBERSETZUNG.get(`woerterbuch:${sprache}`, { type: "json" }) || {};
  ZWISCHENSPEICHER.set(sprache, { daten, zeit: Date.now() });
  return daten;
}
__name(woerterbuchLaden, "woerterbuchLaden");
async function woerterbuchErgaenzen(env, sprache, neu) {
  const daten = { ...await woerterbuchLaden(env, sprache, true), ...neu };
  await env.UEBERSETZUNG.put(`woerterbuch:${sprache}`, JSON.stringify(daten));
  ZWISCHENSPEICHER.set(sprache, { daten, zeit: Date.now() });
}
__name(woerterbuchErgaenzen, "woerterbuchErgaenzen");
var ANFRAGEN = /* @__PURE__ */ new Map();
async function apiUebersetzung(request, env, url) {
  if (request.method !== "POST") return json({ ok: false, fehler: "Nur POST erlaubt." }, 405);
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return json({ ok: false, fehler: "Nicht erlaubt." }, 403);
  const ip = request.headers.get("CF-Connecting-IP") || "?";
  const minute = Math.floor(Date.now() / 6e4);
  const zaehler = ANFRAGEN.get(ip);
  if (zaehler && zaehler.minute === minute) {
    if (++zaehler.anzahl > MAX_ANFRAGEN_PRO_MINUTE) return json({ ok: false, fehler: "Zu viele Anfragen." }, 429);
  } else {
    if (ANFRAGEN.size > 5e3) ANFRAGEN.clear();
    ANFRAGEN.set(ip, { minute, anzahl: 1 });
  }
  let daten;
  try {
    daten = await request.json();
  } catch {
    return json({ ok: false, fehler: "Ung\xFCltige Anfrage." }, 400);
  }
  const sprache = daten && daten.sprache;
  if (!ZIELE.includes(sprache)) return json({ ok: false, fehler: "Unbekannte Sprache." }, 400);
  if (!Array.isArray(daten.texte)) return json({ ok: false, fehler: "Ung\xFCltige Anfrage." }, 400);
  const texte = [...new Set(daten.texte.filter((x) => typeof x === "string" && x.length <= MAX_TEXTLAENGE))].slice(0, MAX_TEXTE);
  const woerterbuch = await woerterbuchLaden(env, sprache);
  const ergebnis = {};
  const fehlend = [];
  let zeichen = 0;
  for (const s of texte) {
    if (woerterbuch[s] !== void 0) ergebnis[s] = woerterbuch[s];
    else if (zeichen + s.length <= MAX_GESAMT2) {
      fehlend.push(s);
      zeichen += s.length;
    }
  }
  let hinweis;
  if (fehlend.length && env.UEBERSETZUNG) {
    const aktuell = await woerterbuchLaden(env, sprache, true);
    for (let i = fehlend.length - 1; i >= 0; i--) {
      if (aktuell[fehlend[i]] !== void 0) {
        ergebnis[fehlend[i]] = aktuell[fehlend[i]];
        fehlend.splice(i, 1);
      }
    }
  }
  if (fehlend.length && env.UEBERSETZUNG && env.DEEPL_API_KEY) {
    const pruefer = await wortschatz(env, url);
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
        console.error("DeepL-\xDCbersetzung fehlgeschlagen:", e && e.stack ? e.stack : e);
        hinweis = "DeepL-Fehler: " + String(e && e.message || e).replace(/DeepL-Auth-Key\s+\S+/g, "").slice(0, 200);
      }
    }
  } else if (fehlend.length) {
    hinweis = "\xDCbersetzung nicht m\xF6glich: " + (!env.UEBERSETZUNG ? "KV-Speicher UEBERSETZUNG fehlt" : "Secret DEEPL_API_KEY fehlt");
    console.warn(hinweis);
  }
  return json(hinweis ? { ok: true, uebersetzungen: ergebnis, hinweis } : { ok: true, uebersetzungen: ergebnis });
}
__name(apiUebersetzung, "apiUebersetzung");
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
    } else if (!((art === "v" || art === "n") && leer && !zu)) return false;
  }
  return offen.length === 0;
}
__name(strukturGueltig, "strukturGueltig");
var WORTSCHATZ = null;
async function wortschatz(env, url) {
  if (!WORTSCHATZ) {
    const quelltext = await (await env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" }))).text();
    WORTSCHATZ = new Set(woerter(quelltext));
  }
  return (s) => {
    const liste = woerter(unescXml(s.replace(/<[^>]*>/g, " ")));
    const unbekannt = liste.filter((w) => !WORTSCHATZ.has(w)).length;
    return unbekannt <= Math.max(2, Math.floor(liste.length * 0.15));
  };
}
__name(wortschatz, "wortschatz");
function woerter(text) {
  return (text.toLowerCase().match(/\p{L}[\p{L}\p{M}]*/gu) || []).filter((w) => w.length > 1);
}
__name(woerter, "woerter");
function deeplBasis(env) {
  if (env.DEEPL_API_URL) return env.DEEPL_API_URL.replace(/\/$/, "");
  return env.DEEPL_API_KEY.trim().endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
}
__name(deeplBasis, "deeplBasis");
async function deepl(env, pfad, koerper) {
  const antwort2 = await fetch(deeplBasis(env) + pfad, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${env.DEEPL_API_KEY.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify(koerper)
  });
  if (!antwort2.ok) throw new Error(`DeepL ${pfad}: HTTP ${antwort2.status} ${await antwort2.text()}`);
  return antwort2.json();
}
__name(deepl, "deepl");
async function mitDeepL(env, sprache, texte) {
  const ziel = EINSTELLUNGEN.sprachen[sprache];
  const zeichen = texte.reduce((n, s) => n + s.length, 0);
  const monat = (/* @__PURE__ */ new Date()).toISOString().slice(0, 7);
  const verbrauchSchluessel = `verbrauch:${monat}`;
  const verbraucht = Number(await env.UEBERSETZUNG.get(verbrauchSchluessel)) || 0;
  if (verbraucht + zeichen > EINSTELLUNGEN.monatsLimitZeichen) {
    throw new Error(`Monatslimit erreicht (${verbraucht} von ${EINSTELLUNGEN.monatsLimitZeichen} Zeichen)`);
  }
  const glossarId = await glossarSicherstellen(env, sprache).catch((e) => {
    console.error("Glossar konnte nicht angelegt werden:", e && e.message ? e.message : e);
    return null;
  });
  const neu = {};
  for (let i = 0; i < texte.length; i += DEEPL_STAPEL) {
    const stapel = texte.slice(i, i + DEEPL_STAPEL);
    const koerper = {
      text: stapel.map(begriffeSchuetzen),
      source_lang: EINSTELLUNGEN.quelle.toUpperCase(),
      target_lang: ziel.deepl,
      tag_handling: "xml",
      ignore_tags: ["k"],
      split_sentences: "nonewlines"
    };
    if (ziel.foermlich) koerper.formality = "prefer_more";
    if (glossarId) koerper.glossary_id = glossarId;
    const { translations } = await deepl(env, "/v2/translate", koerper);
    stapel.forEach((s, j) => {
      const u = translations && translations[j] && translations[j].text;
      if (typeof u === "string" && u.trim()) neu[s] = u.replace(/<\/?k>/g, "");
    });
  }
  await env.UEBERSETZUNG.put(verbrauchSchluessel, String(verbraucht + zeichen), { expirationTtl: 60 * 60 * 24 * 70 });
  return neu;
}
__name(mitDeepL, "mitDeepL");
var BEGRIFFE = [...EINSTELLUNGEN.nichtUebersetzen].sort((a, b) => b.length - a.length);
var BEGRIFF_MUSTER = BEGRIFFE.length ? new RegExp(`(?<![\\p{L}\\d])(?:${BEGRIFFE.map((b) => escXml(b).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\d])`, "gu") : null;
function begriffeSchuetzen(s) {
  if (!BEGRIFF_MUSTER) return s;
  return s.split(/(<[^>]*>)/).map((teil) => teil.startsWith("<") ? teil : teil.replace(BEGRIFF_MUSTER, "<k>$&</k>")).join("");
}
__name(begriffeSchuetzen, "begriffeSchuetzen");
async function glossarSicherstellen(env, sprache) {
  const eintraege = Object.entries(EINSTELLUNGEN.glossar && EINSTELLUNGEN.glossar[sprache] || {}).filter(([a, b]) => a.trim() && b.trim());
  if (!eintraege.length) return null;
  const tsv = eintraege.map(([a, b]) => `${a.trim()}	${b.trim()}`).join("\n");
  const pruefsumme = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tsv)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
  const schluessel = `glossar:${sprache}`;
  const gespeichert = await env.UEBERSETZUNG.get(schluessel, { type: "json" });
  if (gespeichert && gespeichert.pruefsumme === pruefsumme) return gespeichert.id;
  const glossar = await deepl(env, "/v2/glossaries", {
    name: `bickers-website-${sprache}-${pruefsumme}`,
    source_lang: EINSTELLUNGEN.quelle,
    target_lang: sprache,
    entries: tsv,
    entries_format: "tsv"
  });
  await env.UEBERSETZUNG.put(schluessel, JSON.stringify({ id: glossar.glossary_id, pruefsumme }));
  if (gespeichert && gespeichert.id) {
    await fetch(`${deeplBasis(env)}/v2/glossaries/${gespeichert.id}`, {
      method: "DELETE",
      headers: { Authorization: `DeepL-Auth-Key ${env.DEEPL_API_KEY.trim()}` }
    }).catch(() => {
    });
  }
  return glossar.glossary_id;
}
__name(glossarSicherstellen, "glossarSicherstellen");
function sitemap() {
  const alternativen = SPRACHEN.map((s) => `    <xhtml:link rel="alternate" hreflang="${s}" href="${EINSTELLUNGEN.site}/${s}/"/>`).join("\n") + `
    <xhtml:link rel="alternate" hreflang="x-default" href="${EINSTELLUNGEN.site}/"/>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
` + SPRACHEN.map((s) => `  <url>
    <loc>${EINSTELLUNGEN.site}/${s}/</loc>
${alternativen}
  </url>`).join("\n") + `
</urlset>
`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
__name(sitemap, "sitemap");
function robots() {
  return new Response(`User-agent: *
Disallow: /api/

Sitemap: ${EINSTELLUNGEN.site}/sitemap.xml
`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }
  });
}
__name(robots, "robots");
function cookie(request, name) {
  const kopf = request.headers.get("Cookie") || "";
  const m = kopf.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}
__name(cookie, "cookie");
function weiterleiten(ziel, status) {
  return new Response(null, { status, headers: { Location: ziel } });
}
__name(weiterleiten, "weiterleiten");
function json(objekt, status = 200) {
  return new Response(JSON.stringify(objekt), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
__name(json, "json");

// worker/index.js
var worker_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/formular") return formular_default.fetch(request, env, ctx);
    try {
      const antwort2 = await uebersetzungRoute(request, env, ctx);
      if (antwort2) return antwort2;
    } catch (e) {
      console.error("\xDCbersetzung fehlgeschlagen:", e && e.stack ? e.stack : e);
      if (/^\/(?:[a-z]{2}\/?)?$/.test(url.pathname)) {
        return env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" }));
      }
    }
    return env.ASSETS.fetch(request);
  }
};

// ../../../tmp/claude-0/-home-user-bickers-website/ec24c856-fe4d-5ed9-a66c-77bb97614ae4/scratchpad/wr/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../tmp/claude-0/-home-user-bickers-website/ec24c856-fe4d-5ed9-a66c-77bb97614ae4/scratchpad/wr/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-AAniQk/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../tmp/claude-0/-home-user-bickers-website/ec24c856-fe4d-5ed9-a66c-77bb97614ae4/scratchpad/wr/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-AAniQk/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
