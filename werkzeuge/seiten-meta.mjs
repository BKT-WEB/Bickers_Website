// Erzeugt uebersetzung/seiten-meta.js: Seitentitel und Beschreibung je Seite, so wie die Website sie im Browser setzt.
// Der Worker schreibt sie damit schon ins ausgelieferte HTML (wichtig für Suchmaschinen und Link-Vorschauen).
//
// Nach jeder Änderung an Titeln oder Beschreibungen in index.html ausführen:
//   node werkzeuge/seiten-meta.mjs            (liest index.html im Projektordner)
//   node werkzeuge/seiten-meta.mjs pfad/zur/index.html
// Braucht Playwright mit Chromium (npm i -D playwright && npx playwright install chromium).

import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ADRESSEN, MIT_ID, WEITER } from "../uebersetzung/adressen.js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const wurzel = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const quelle = resolve(process.argv[2] || resolve(wurzel, "index.html"));

const browser = await chromium.launch();
const seite = await browser.newPage();
await seite.goto(pathToFileURL(quelle).href);
await seite.waitForFunction(() => typeof setMeta === "function" && typeof VIEWS === "object");
const ansichten = Object.keys(ADRESSEN).filter((a) => !MIT_ID[a] && !WEITER[a]);
const daten = await seite.evaluate((liste) => {
  const aus = {};
  for (const v of liste) {
    if (!VIEWS[v]) continue;
    setMeta(v);
    aus[v] = { t: document.title, d: (document.querySelector('meta[name="description"]') || {}).content || "" };
  }
  return aus;
}, ansichten);
await browser.close();

const fehlen = ansichten.filter((a) => !daten[a]);
const text =
  "// Bickers Website – Seitentitel und Beschreibungen je Seite (deutsch).\n" +
  "// AUTOMATISCH ERZEUGT mit: node werkzeuge/seiten-meta.mjs – nicht von Hand ändern, sondern index.html anpassen und neu erzeugen.\n" +
  "// Fremdsprachen: Der Worker übersetzt die Texte über das Wörterbuch.\n\n" +
  "export const SEITEN_META = " + JSON.stringify(daten, null, 2) + ";\n";
writeFileSync(resolve(wurzel, "uebersetzung/seiten-meta.js"), text);
console.log(`seiten-meta.js: ${Object.keys(daten).length} Seiten` + (fehlen.length ? `, ohne Ansicht in index.html: ${fehlen.join(", ")}` : ""));
