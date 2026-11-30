// Bickers Website – Prüfung gespeicherter Übersetzungen gegen Glossar und geschützte Begriffe
//
// Ändern sich Glossar oder „nichtUebersetzen“, werden gespeicherte Übersetzungen, die nicht dazu passen,
// einmalig verworfen und beim nächsten Aufruf mit den neuen Regeln von DeepL neu übersetzt.
// Beispiel: „Klebeplotter“ steht im spanischen Glossar als „plotter de encolado“. Eine alte Übersetzung
// mit „cortadora de vinilo“ wird verworfen; eine mit „plotters de encolado“ bleibt.

function klartext(s) {
  return String(s)
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function ohneAkzente(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function woerter(s) {
  return ohneAkzente(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// Begriff steht am Wortanfang (davor kein Buchstabe), z. B. „Klebeplotter“ in „XY-Klebeplottern“
function enthaeltBegriff(text, begriff) {
  const i = text.indexOf(begriff);
  if (i < 0) return false;
  return i === 0 || !/\p{L}/u.test(text[i - 1]);
}

/** Passt die Übersetzung zu Glossar und geschützten Begriffen? */
export function passtZuRegeln(quelle, ziel, glossar, geschuetzt) {
  const q = klartext(quelle), z = klartext(ziel);
  for (const begriff of geschuetzt) {
    if (enthaeltBegriff(q, begriff) && !z.includes(begriff)) return false;
  }
  const zw = woerter(z);
  for (const [de, uebersetzt] of Object.entries(glossar || {})) {
    if (!enthaeltBegriff(q, de)) continue;
    // Zielbegriff muss zusammenhängend vorkommen (Mehrzahl erlaubt: „glue plotters“ passt zu „glue plotter“)
    const noetig = woerter(uebersetzt);
    const gefunden = zw.some((_, i) => noetig.every((w, j) => zw[i + j] && zw[i + j].startsWith(w)));
    if (!gefunden) return false;
  }
  return true;
}

/** Kurze Prüfsumme der Regeln einer Sprache (ändert sich, wenn Glossar oder Schutzliste geändert werden). */
export function regelnPruefsumme(glossar, geschuetzt) {
  const text = JSON.stringify([glossar || {}, geschuetzt]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
