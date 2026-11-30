// Bickers Website – Einstellungen der automatischen Übersetzung (DeepL)
//
// Diese Datei könnt ihr selbst anpassen. Nach jeder Änderung neu bereitstellen (npx wrangler deploy).
// Was hier steht, gilt für alle Seiten und Sprachen.

export const EINSTELLUNGEN = {
  // Adresse der Live-Website (für Canonical, hreflang und Sitemap)
  site: "https://www.bickers.de",

  // Ausgangssprache der Website
  quelle: "de",

  // Zielsprachen. "deepl" ist der Sprachcode für DeepL (EN-GB = britisches Englisch, EN-US = amerikanisch).
  // "foermlich": Sie-Form / usted / vous verwenden.
  sprachen: {
    de: { name: "Deutsch", kurz: "DE" },
    en: { name: "English", kurz: "EN", deepl: "EN-GB" },
    es: { name: "Español", kurz: "ES", deepl: "ES", foermlich: true },
    fr: { name: "Français", kurz: "FR", deepl: "FR", foermlich: true },
  },

  // Sprache für Besucher, deren Browsersprache keine der obigen ist
  standardFremdsprache: "en",

  // Begriffe, die NIE übersetzt werden (Groß-/Kleinschreibung zählt).
  nichtUebersetzen: [
    "Bickers Klebetechnik GmbH",
    "Bickers Klebetechnik",
    "Bickers GmbH",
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
    "JMP",
    "Essen", // die Stadt (sonst „Food“ / „comida“)
  ],

  // Bereiche der Seite, die nicht übersetzt werden (CSS-Selektoren).
  // Zusätzlich gilt im HTML immer: translate="no" oder class="notranslate".
  nichtUebersetzenBereiche: [
    "#footContact", // Firmenadresse, Telefon und E-Mail im Fußbereich
    ".dn", // interne Entwurfsnotizen (unsichtbar)
    ".demo-bar", // Demo-Leiste (unsichtbar)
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
      "Heißklebepistole": "hot glue gun",
      "Tankschmelzgerät": "tank melter",
      "Musterverklebung": "sample bonding",
      "Wellpappe": "corrugated board",
      "Raupe": "bead",
      "Raupen": "beads",
      "Klebebild": "glue pattern",
      "Klebebilder": "glue patterns",
      "Arbeitsplätze": "workstations",
    },
    es: {
      "Klebeplotter": "plotter de encolado",
      "Musterverklebung": "pegado de muestras",
      "Schmelzklebstoff": "adhesivo termofusible",
      "Schmelzklebstoffe": "adhesivos termofusibles",
      "Klebepistole": "pistola de pegamento",
      "Klebepistolen": "pistolas de pegamento",
      "Wellpappe": "cartón ondulado",
      "Raupe": "cordón",
      "Raupen": "cordones",
      "Klebebild": "patrón de encolado",
      "Klebebilder": "patrones de encolado",
    },
    fr: {
      "Klebeplotter": "traceur d'encollage",
      "Musterverklebung": "collage d'échantillons",
      "Schmelzklebstoff": "colle thermofusible",
      "Schmelzklebstoffe": "colles thermofusibles",
      "Klebepistole": "pistolet à colle",
      "Klebepistolen": "pistolets à colle",
      "Wellpappe": "carton ondulé",
      "Raupe": "cordon",
      "Raupen": "cordons",
      "Klebebild": "motif d'encollage",
      "Klebebilder": "motifs d'encollage",
    },
  },

  // Bilder, PDFs und Videos je Sprache austauschen.
  // "alle" gilt für alle Fremdsprachen; einzelne Sprachen können abweichen, z. B. { alle: "…", fr: "…" }.
  medien: {
    "img/pro-tj-de.webp": { alle: "img/pro-tj-en.webp" },
    "pdf/TAPEJET-DE.pdf": { alle: "pdf/TAPEJET-EN.pdf" },
    "img/logo-bickers.webp": { alle: "img/logo-bickers-en.webp" }, // „Your gluing expert“
  },

  // Höchstens so viele Zeichen pro Monat an DeepL schicken (DeepL API Free: 500.000).
  monatsLimitZeichen: 480000,
};
