// Bickers Website – Übersetzung: gemeinsame Funktionen für Browser (client.js) und Cloudflare Worker.
//
// Ein Text wird als "Schlüssel" gespeichert: Deutsch, Leerraum vereinheitlicht, &<> maskiert,
// Zahlen durch Platzhalter <z0/>, <z1/> … ersetzt. So teilen sich z. B. "Amortisation nach 14 Monaten"
// und "Amortisation nach 9 Monaten" eine Übersetzung, und DeepL wird nur einmal bezahlt.
// Platzhalter für Inline-Elemente (Links, Fettdruck): <g0>…</g0>; für Elemente, die stehen bleiben
// (Bilder, Icons, Zeilenumbrüche, ausgeschlossene Begriffe im HTML): <v0/>.
// (Ältere Einträge nutzen <n0/> statt <z0/> für Zahlen; beide werden verstanden.)

export const ZAHL = /\d+(?:[.,]\d+)*/g;

/** Leerraum vereinheitlichen (geschützte Leerzeichen bleiben erhalten). */
export function normLeer(text) {
  return String(text).replace(/[ \t\n\r\f]+/g, " ");
}

export function escXml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function unescXml(text) {
  return String(text)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/**
 * Text maskieren: escapen und Zahlen durch <zX/> ersetzen.
 * zahlen: Array, in das die gefundenen Zahlen geschrieben werden (wird über mehrere Aufrufe weitergezählt).
 */
export function maskiere(text, zahlen) {
  return escXml(text).replace(ZAHL, (z) => `<z${zahlen.push(z) - 1}/>`);
}

/** Schlüssel für einen einfachen Text (Attribut, Titel, Meta-Beschreibung). */
export function schluesselFuerText(text) {
  const zahlen = [];
  return { schluessel: maskiere(normLeer(text).trim(), zahlen), zahlen };
}

/**
 * Deutsche Zahl im Format der Zielsprache: Englisch 3,000 / 2.0, Französisch 3 000 / 2,0,
 * Spanisch wie Deutsch (3.000 / 2,0).
 */
export function zahlFormat(z, sprache) {
  if (sprache === "en") return z.replace(/[.,]/g, (c) => (c === "." ? "," : "."));
  if (sprache === "fr") return z.replace(/\.(?=\d{3}(?!\d))/g, "\u202f");
  return z;
}

/** Zahlen-Platzhalter wieder durch die (maskierten) Zahlen ersetzen. */
export function zahlenEinsetzen(uebersetzung, zahlen, sprache) {
  return uebersetzung.replace(/<[nz](\d+)\s*\/>|<[nz](\d+)>\s*<\/[nz]\d+>/g, (m, a, b) => {
    const z = zahlen[Number(a ?? b)];
    return z === undefined ? "" : escXml(zahlFormat(z, sprache));
  });
}

/** Übersetzung eines einfachen Textes als Klartext (ohne Platzhalter). */
export function textAusUebersetzung(uebersetzung, zahlen, sprache) {
  return unescXml(zahlenEinsetzen(uebersetzung, zahlen, sprache).replace(/<\/?[a-z][^>]*>/gi, ""));
}

/** Enthält der Text Buchstaben (also etwas zu übersetzen)? */
export function hatBuchstaben(text) {
  return /\p{L}/u.test(String(text).replace(/<[^>]*>/g, ""));
}
