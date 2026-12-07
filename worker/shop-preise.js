// Bickers Website – Preisanzeige für angemeldete Kunden (nur Anzeige, verbindlich rechnet Odoo)
//
// Bildet die einfachen Odoo-Preislistenregeln nach:
//   • Festpreis („fixed“) oder Prozent-Rabatt auf den Listenpreis („percentage“ mit Basis Listenpreis)
//   • gültig für alle Artikel („3_global“), eine interne Produktkategorie samt Unterkategorien
//     („2_product_category“) oder einen Artikel („1_product“)
//   • Mindestmenge (Staffel) und Gültigkeitszeitraum
// Alles andere (Formeln, Basis „andere Preisliste“ oder „Kosten“, Regeln für einzelne Varianten …)
// gilt als nicht unterstützt: Dann zeigt die Website den Listenpreis mit dem Hinweis
// „Ihr Preis wird im Angebot bestätigt“, und /admin zeigt eine Warnung.
//
// Reihenfolge wie in Odoo (product.pricelist.item, _order):
//   applied_on aufsteigend (Artikel vor Kategorie vor global), Mindestmenge absteigend,
//   Kategorie-ID absteigend, ID absteigend. Die erste passende Regel gewinnt.

export const HINWEIS_UNSICHER = "Ihr Preis wird im Angebot bestätigt";

/** null = unterstützt, sonst Begründung (deutsch, für /admin) */
export function regelNichtUnterstuetzt(r) {
  if (!["3_global", "2_product_category", "1_product"].includes(r.gilt)) {
    return r.gilt === "0_product_variant" ? "Regel für eine einzelne Variante" : `Geltungsbereich „${r.gilt || "unbekannt"}“`;
  }
  if (r.gilt === "2_product_category" && !r.kat) return "Kategorie-Regel ohne Kategorie";
  if (r.gilt === "1_product" && !r.artikel) return "Artikel-Regel ohne Artikel";
  if (r.art === "fixed") return typeof r.fest === "number" ? null : "Festpreis fehlt";
  if (r.art === "percentage") {
    if (r.basis && r.basis !== "list_price") return `Prozent-Rabatt auf Basis „${r.basis === "pricelist" ? "andere Preisliste" : r.basis === "standard_price" ? "Kosten" : r.basis}“`;
    return typeof r.prozent === "number" ? null : "Rabatt fehlt";
  }
  if (r.art === "formula") return "Formel-Regel";
  return `Berechnungsart „${r.art || "unbekannt"}“`;
}

function zeitwert(s) {
  if (!s) return null;
  const t = Date.parse(String(s).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? "" : "Z"));
  return Number.isFinite(t) ? t : null;
}

function gueltigAm(r, jetzt) {
  const von = zeitwert(r.von), bis = zeitwert(r.bis);
  if (von !== null && jetzt < von) return false;
  // Odoo speichert das Enddatum als Zeitpunkt (seit 17 Datum+Uhrzeit). Reines Datum: ganzer Tag gültig.
  if (bis !== null && jetzt > (/^\d{4}-\d\d-\d\d$/.test(String(r.bis)) ? bis + 86400000 - 1 : bis)) return false;
  return true;
}

/** Kategorie samt Oberkategorien (interne Produktkategorien) */
function kategorieKette(katId, eltern) {
  const kette = [];
  let k = katId, schutz = 0;
  while (k && schutz++ < 30) { kette.push(k); k = eltern[k] || null; }
  return kette;
}

function sortiert(regeln) {
  return [...regeln].sort((a, b) =>
    String(a.gilt).localeCompare(String(b.gilt)) || (b.min || 0) - (a.min || 0) || (b.kat || 0) - (a.kat || 0) || b.id - a.id);
}

const rund = (x) => Math.round(x * 100) / 100;

/**
 * Preis eines Artikels für eine Menge.
 * produkt: { id, preis (Listenpreis), interneKat }
 * liste:   { id, aktiv } oder null (keine Preisliste → Listenpreis)
 * regeln:  Regeln dieser Preisliste
 * eltern:  { kategorieId: elternId } der internen Produktkategorien
 * Ergebnis: { preis, unsicher, grund }
 */
export function preisFuer(produkt, menge, liste, regeln, eltern = {}, jetzt = Date.now()) {
  const basis = typeof produkt.preis === "number" ? produkt.preis : null;
  if (basis === null) return { preis: null, unsicher: true, grund: "kein Listenpreis" };
  if (!liste) return { preis: rund(basis), unsicher: false };
  if (liste.fehlt) return { preis: rund(basis), unsicher: true, grund: "Preisliste liegt der Website nicht vor" };
  if (liste.aktiv === false) return { preis: rund(basis), unsicher: true, grund: "Preisliste ist archiviert" };

  let katUnbekannt = false;
  const kette = produkt.interneKat ? kategorieKette(produkt.interneKat, eltern) : [];
  const passend = sortiert(regeln).filter((r) => {
    if (!gueltigAm(r, jetzt)) return false;
    if ((r.min || 0) > menge) return false;
    if (r.gilt === "1_product") return r.artikel === produkt.id;
    if (r.gilt === "2_product_category") {
      if (!produkt.interneKat) { katUnbekannt = true; return false; }
      return kette.includes(r.kat);
    }
    if (r.gilt === "0_product_variant") return r.vorlage === produkt.id || !r.vorlage; // nicht unterstützt, aber erkennen
    return r.gilt === "3_global";
  });
  const r = passend[0];
  if (!r) return katUnbekannt ? { preis: rund(basis), unsicher: true, grund: "Produktkategorie des Artikels unbekannt" } : { preis: rund(basis), unsicher: false };
  const nein = regelNichtUnterstuetzt(r);
  if (nein) return { preis: rund(basis), unsicher: true, grund: nein, regel: r.id };
  // Eine Kategorie-Regel, die bei bekannter Kategorie VOR der gefundenen Regel stünde, könnte fehlen
  if (katUnbekannt && r.gilt === "3_global") return { preis: rund(basis), unsicher: true, grund: "Produktkategorie des Artikels unbekannt" };
  const preis = r.art === "fixed" ? r.fest : basis - basis * (r.prozent / 100);
  return { preis: rund(preis), unsicher: false, regel: r.id };
}

/**
 * Anzeigepreise für einen Kunden: Preis ab 1 Stück und Staffeln (ab Menge → Preis).
 * Ergebnis je Artikel: { preis, staffeln: [{ ab, preis }], unsicher }
 */
export function anzeigePreise(produkte, liste, regeln, eltern, jetzt = Date.now()) {
  const mengen = [...new Set(regeln.filter((r) => (r.min || 0) > 1).map((r) => Math.ceil(r.min)))].sort((a, b) => a - b);
  const aus = {};
  for (const p of produkte) {
    const eins = preisFuer(p, 1, liste, regeln, eltern, jetzt);
    const staffeln = [];
    let zuletzt = eins.preis, unsicher = eins.unsicher;
    for (const m of mengen) {
      const x = preisFuer(p, m, liste, regeln, eltern, jetzt);
      if (x.unsicher) { unsicher = true; break; }
      if (x.preis !== zuletzt) { staffeln.push({ ab: m, preis: x.preis }); zuletzt = x.preis; }
    }
    aus[p.id] = { preis: eins.preis, staffeln: unsicher ? [] : staffeln, unsicher };
  }
  return aus;
}
