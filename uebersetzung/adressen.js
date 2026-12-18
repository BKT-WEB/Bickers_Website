// Bickers Website – übersetzte Seitenadressen (Slugs)
//
// Jede Unterseite hat in jeder Sprache eine eigene Adresse, z. B.
//   /de/klebeplotter/gluejet/  ·  /en/glue-plotters/gluejet/  ·  /es/plotters-de-encolado/gluejet/
// Die deutsche Adresse ergibt sich aus den Abschnitten; jeder Abschnitt wird unten übersetzt.
// Neue Unterseite: deutsche Adresse in DEUTSCH eintragen und neue Abschnitte in ABSCHNITTE übersetzen.
// Bereits veröffentlichte Adressen möglichst nicht mehr ändern (Suchmaschinen, Lesezeichen).

const DEUTSCH = {
  start: "",
  klebstoffe: "klebstoffe",
  klebepistolen: "klebepistolen",
  mechanische: "klebepistolen/mechanisch",
  pneumatische: "klebepistolen/pneumatisch",
  tank: "tankschmelzgeraete",
  zubehoer: "zubehoer",
  schmelzklebstoffe: "klebstoffe/schmelzklebstoffe",
  kaltklebstoffe: "klebstoffe/kaltklebstoffe",
  klebstoffentferner: "klebstoffe/entferner-reiniger",
  "bio-schmelzklebstoffe": "klebstoffe/biologisch-abbaubar",
  maschinen: "klebeplotter",
  gluejet: "klebeplotter/gluejet",
  tapejet: "klebeplotter/tapejet",
  "gluejet-oder-tapejet": "klebeplotter/gluejet-oder-tapejet",
  "klebeplotter-verpackungen": "klebeplotter/verpackungen",
  "klebeplotter-wellpappe": "klebeplotter/wellpappe",
  "klebeplotter-pos-displays": "klebeplotter/pos-displays",
  "klebeplotter-sonderverpackungen": "klebeplotter/sonderverpackungen",
  "klebeplotter-schwerlastverpackungen": "klebeplotter/schwerlastverpackungen",
  "klebeplotter-kleinserien": "klebeplotter/kleinserien",
  "weitere-anwendungen": "klebeplotter/anwendungen",
  "software-bedienung": "klebeplotter/software-bedienung",
  wirtschaftlichkeitsrechner: "klebeplotter/wirtschaftlichkeit",
  lebenszykluskosten: "klebeplotter/lebenszykluskosten",
  musterverklebung: "klebeplotter/musterverklebung",
  referenzen: "referenzen",
  service: "service",
  faq: "faq",
  news: "news",
  ratgeber: "ratgeber",
  "ratgeber-klebeplotter-lohnt-sich": "ratgeber/klebeplotter-lohnt-sich",
  "ratgeber-heissleim-oder-kaltleim": "ratgeber/heissleim-oder-kaltleim",
  "ratgeber-klebeplotter-oder-faltschachtelklebemaschine": "ratgeber/klebeplotter-oder-faltschachtelklebemaschine",
  "ratgeber-klebeband-oder-leim": "ratgeber/klebeband-oder-leim",
  unternehmen: "unternehmen",
  kontakt: "kontakt",
  vertreter: "kontakt/vertreter",
  "vertreter-nordamerika": "kontakt/vertreter/nordamerika",
  "vertreter-suedamerika": "kontakt/vertreter/suedamerika",
  "vertreter-europa": "kontakt/vertreter/europa",
  "vertreter-asien": "kontakt/vertreter/asien",
  "vertreter-afrika": "kontakt/vertreter/afrika",
  "vertreter-australien": "kontakt/vertreter/australien",
  impressum: "impressum",
  datenschutz: "datenschutz",
  agb: "agb",
  cookies: "cookie-richtlinien",
  "sortiment-klebesticks": "klebstoffe/schmelzklebstoffe/klebesticks",
  "sortiment-klebegranulate": "klebstoffe/schmelzklebstoffe/klebegranulate",
  "sortiment-haftschmelzklebstoff": "klebstoffe/schmelzklebstoffe/haftschmelzklebstoff",
  "sortiment-magnolit": "klebstoffe/kaltklebstoffe/magnolit",
  "sortiment-ms-polymer": "klebstoffe/kaltklebstoffe/ms-polymer",
  "sortiment-repair-sticks": "klebstoffe/kaltklebstoffe/repair-sticks",
  shop: "shop",
  // Online-Shop: Artikelseiten haben zusätzlich die Odoo-ID am Ende, z. B. /de/shop/artikel/42/
  "shop-artikel": "shop/artikel",
  "shop-warenkorb": "shop/warenkorb",
  "shop-kasse": "shop/kasse",
  "shop-bestaetigung": "shop/bestaetigung",
  "shop-konto": "konto",
  "shop-anmelden": "konto/anmelden",
  "shop-passwort": "konto/passwort",
};

/** Seiten, die Suchmaschinen nicht aufnehmen sollen (noindex, nicht in der Sitemap).
 *  "weitere-anwendungen": zeigt zurzeit nur „folgt in Kürze“ – wieder entfernen, sobald dort Inhalte stehen. */
export const NOINDEX = ["shop-warenkorb", "shop-kasse", "shop-bestaetigung", "shop-konto", "shop-anmelden", "shop-passwort", "weitere-anwendungen"];

/** Seiten, die es nicht mehr als eigene Seite gibt: Der Server leitet dauerhaft (301) weiter,
 *  auf [Ziel-Ansicht, Abschnitt]. Die Adressen bleiben oben eingetragen, damit alte Links und Lesezeichen ankommen.
 *  Nicht in der Sitemap. Muss zu den Weiterleitungen in index.html passen (route(): AN_ALT, ratgeber, musterverklebung …). */
export const WEITER = {
  "klebeplotter-wellpappe": ["klebeplotter-verpackungen", "wellpappepolster"],
  "klebeplotter-sonderverpackungen": ["klebeplotter-verpackungen", "spezialverpackungen"],
  "klebeplotter-schwerlastverpackungen": ["klebeplotter-verpackungen", "schwerlastverpackungen"],
  "klebeplotter-kleinserien": ["klebeplotter-verpackungen", "muster-kleinserien"],
  "bio-schmelzklebstoffe": ["schmelzklebstoffe", ""],
  "software-bedienung": ["maschinen", ""],
  wirtschaftlichkeitsrechner: ["maschinen", ""],
  lebenszykluskosten: ["maschinen", ""],
  "gluejet-oder-tapejet": ["maschinen", ""],
  musterverklebung: ["maschinen", ""],
  ratgeber: ["news", ""],
  "ratgeber-klebeplotter-lohnt-sich": ["news", ""],
  "ratgeber-heissleim-oder-kaltleim": ["news", ""],
  "ratgeber-klebeplotter-oder-faltschachtelklebemaschine": ["news", ""],
  "ratgeber-klebeband-oder-leim": ["news", ""],
};
/** Ansicht mit angehängter ID (Artikelseiten) */
export const MIT_ID = { "shop-artikel": true };

// Abschnitt → [Englisch, Spanisch, Französisch]
const ABSCHNITTE = {
  "klebepistolen-klebstoffe": ["glue-guns-adhesives", "pistolas-adhesivos", "pistolets-colles"],
  klebepistolen: ["glue-guns", "pistolas-de-pegamento", "pistolets-a-colle"],
  mechanisch: ["mechanical", "mecanicas", "mecaniques"],
  pneumatisch: ["pneumatic", "neumaticas", "pneumatiques"],
  tankschmelzgeraete: ["tank-melters", "fusores-de-tanque", "fondoirs-a-cuve"],
  zubehoer: ["accessories", "accesorios", "accessoires"],
  klebstoffe: ["adhesives", "adhesivos", "colles"],
  schmelzklebstoffe: ["hot-melt-adhesives", "adhesivos-termofusibles", "colles-thermofusibles"],
  kaltklebstoffe: ["cold-glues", "adhesivos-en-frio", "colles-a-froid"],
  "entferner-reiniger": ["removers-cleaners", "quitapegamentos-limpiadores", "dissolvants-nettoyants"],
  "biologisch-abbaubar": ["biodegradable", "biodegradables", "biodegradables"],
  klebeplotter: ["glue-plotters", "plotters-de-encolado", "traceurs-d-encollage"],
  gluejet: ["gluejet", "gluejet", "gluejet"],
  tapejet: ["tapejet", "tapejet", "tapejet"],
  "gluejet-oder-tapejet": ["gluejet-or-tapejet", "gluejet-o-tapejet", "gluejet-ou-tapejet"],
  verpackungen: ["packaging", "embalajes", "emballages"],
  wellpappe: ["corrugated-board", "carton-ondulado", "carton-ondule"],
  "pos-displays": ["pos-displays", "expositores-pos", "presentoirs-plv"],
  sonderverpackungen: ["special-packaging", "embalajes-especiales", "emballages-speciaux"],
  schwerlastverpackungen: ["heavy-duty-packaging", "embalajes-pesados", "emballages-lourds"],
  kleinserien: ["small-batches", "series-pequenas", "petites-series"],
  anwendungen: ["applications", "aplicaciones", "applications"],
  "software-bedienung": ["software-operation", "software-manejo", "logiciel-utilisation"],
  wirtschaftlichkeit: ["profitability-calculator", "calculadora-rentabilidad", "calculateur-rentabilite"],
  lebenszykluskosten: ["life-cycle-costs", "costes-ciclo-de-vida", "couts-cycle-de-vie"],
  musterverklebung: ["sample-bonding", "pegado-de-muestras", "collage-d-echantillons"],
  referenzen: ["references", "referencias", "references"],
  service: ["service", "servicio", "service"],
  faq: ["faq", "faq", "faq"],
  news: ["news", "noticias", "actualites"],
  ratgeber: ["guides", "guias", "guides"],
  "klebeplotter-lohnt-sich": ["is-a-glue-plotter-worth-it", "merece-la-pena-un-plotter-de-encolado", "un-traceur-d-encollage-est-il-rentable"],
  "heissleim-oder-kaltleim": ["hot-glue-or-cold-glue", "cola-caliente-o-cola-fria", "colle-chaude-ou-colle-froide"],
  "klebeplotter-oder-faltschachtelklebemaschine": ["glue-plotter-or-folder-gluer", "plotter-de-encolado-o-plegadora-engomadora", "traceur-d-encollage-ou-plieuse-colleuse"],
  "klebeband-oder-leim": ["adhesive-tape-or-glue", "cinta-adhesiva-o-cola", "ruban-adhesif-ou-colle"],
  unternehmen: ["company", "empresa", "entreprise"],
  kontakt: ["contact", "contacto", "contact"],
  vertreter: ["representatives", "representantes", "representants"],
  nordamerika: ["north-america", "america-del-norte", "amerique-du-nord"],
  suedamerika: ["south-america", "america-del-sur", "amerique-du-sud"],
  europa: ["europe", "europa", "europe"],
  asien: ["asia", "asia", "asie"],
  afrika: ["africa", "africa", "afrique"],
  australien: ["australia", "australia", "australie"],
  impressum: ["imprint", "aviso-legal", "mentions-legales"],
  datenschutz: ["privacy-policy", "politica-de-privacidad", "politique-de-confidentialite"],
  agb: ["terms-and-conditions", "condiciones-generales", "conditions-generales"],
  "cookie-richtlinien": ["cookie-policy", "politica-de-cookies", "politique-de-cookies"],
  klebesticks: ["glue-sticks", "barras-de-pegamento", "batons-de-colle"],
  klebegranulate: ["glue-granules", "granulados-adhesivos", "granules-de-colle"],
  haftschmelzklebstoff: ["pressure-sensitive-hot-melt", "adhesivo-termofusible-sensible-a-la-presion", "colle-thermofusible-sensible-a-la-pression"],
  magnolit: ["magnolit", "magnolit", "magnolit"],
  "ms-polymer": ["ms-polymer", "ms-polimero", "ms-polymere"],
  "repair-sticks": ["repair-sticks", "barras-de-reparacion", "batons-de-reparation"],
  shop: ["shop", "tienda", "boutique"],
  artikel: ["item", "articulo", "article"],
  warenkorb: ["cart", "carrito", "panier"],
  kasse: ["checkout", "pedido", "commande"],
  bestaetigung: ["confirmation", "confirmacion", "confirmation"],
  konto: ["account", "cuenta", "compte"],
  anmelden: ["login", "acceso", "connexion"],
  passwort: ["password", "contrasena", "mot-de-passe"],
};

const FREMD = ["en", "es", "fr"];

/** { ansicht: { de: "klebeplotter/gluejet", en: "glue-plotters/gluejet", … } } */
export const ADRESSEN = Object.fromEntries(
  Object.entries(DEUTSCH).map(([ansicht, de]) => {
    const eintrag = { de };
    FREMD.forEach((sprache, i) => {
      eintrag[sprache] = de
        .split("/")
        .filter(Boolean)
        .map((teil) => {
          const u = ABSCHNITTE[teil];
          if (!u) throw new Error(`Adresse: Abschnitt „${teil}“ hat keine Übersetzung`);
          return u[i];
        })
        .join("/");
    });
    return [ansicht, eintrag];
  })
);

// Frühere deutsche Adressen → Ansicht. Wer eine alte Adresse (in irgendeiner Sprache) aufruft,
// wird dauerhaft (301) auf die neue Adresse derselben Sprache weitergeleitet.
const ALT_DEUTSCH = {
  "klebepistolen-klebstoffe": "klebstoffe", // bis 16.12.2026: Übersicht Klebstoffe
};
const ALT = Object.entries(ALT_DEUTSCH).map(([de, ansicht]) => {
  const eintrag = { de };
  FREMD.forEach((sprache, i) => {
    eintrag[sprache] = de.split("/").filter(Boolean).map((teil) => {
      const u = ABSCHNITTE[teil];
      if (!u) throw new Error(`Alte Adresse: Abschnitt „${teil}“ hat keine Übersetzung`);
      return u[i];
    }).join("/");
  });
  return { ansicht, eintrag };
});

/** Ansicht zu einer früheren Adresse (irgendeiner Sprache) oder null */
export function alteAdresse(pfad) {
  for (const { ansicht, eintrag } of ALT) if (Object.values(eintrag).includes(pfad)) return ansicht;
  return null;
}

/** Ansicht zu einer Adresse (ohne Sprache, ohne Schrägstriche am Rand) finden. */
export function ansichtZuAdresse(sprache, pfad) {
  for (const [ansicht, e] of Object.entries(ADRESSEN)) if (e[sprache] === pfad) return ansicht;
  return null;
}

/** Wie ansichtZuAdresse, erkennt zusätzlich Adressen mit ID (z. B. shop/artikel/42) → { ansicht, id } */
export function ansichtUndId(sprache, pfad) {
  const a = ansichtZuAdresse(sprache, pfad);
  if (a) return { ansicht: a, id: null };
  const m = String(pfad).match(/^(.+)\/(\d{1,9})$/);
  if (!m) return null;
  const b = ansichtZuAdresse(sprache, m[1]);
  return b && MIT_ID[b] ? { ansicht: b, id: m[2] } : null;
}
