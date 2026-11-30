// Bickers Website – automatische Nachbearbeitung der DeepL-Übersetzungen
//
// Wird beim Ausliefern auf jedes Wörterbuch angewendet (auch auf schon gespeicherte Übersetzungen):
//  • Leerzeichen neben Zahlen so wie im deutschen Original („Leopoldstraße15“ → „Leopoldstraße 15“)
//  • Groß-/Kleinschreibung am Anfang wie im Original (Menüpunkt „Musterverklebung“ → „Sample bonding“,
//    Stichpunkt „neu einrichten …“ → „set up …“)
//  • von DeepL zerteilte Links/Fettdrucke wieder zusammenfügen
//    („<g0>GLUEJET</g0>®<g0> XY glue plotters</g0>“ → „<g0>GLUEJET® XY glue plotters</g0>“)

const MARKEN = /^(GLUEJET|TAPEJET|Bickers|DuraBlue|Exakt|Magnolit|Elcoleit|TRIPLE|Nordson|Meler|Lamina|JMP|CAD|DXF|XY|PDF|FAQ|POS)/;

export function bereinigen(quelle, ziel, sprache) {
  if (typeof ziel !== "string" || typeof quelle !== "string") return ziel;
  let t = ziel;
  if (sprache === "en") {
    // „Bickers’ glue guns“ → „Bickers glue guns“ (Markenname, kein Besitz)
    t = t.replace(/Bickers(?:’s|'s|’|')(?=[\s<])/g, "Bickers");
    // Software: „program“ (auch im britischen Englisch)
    t = t.replace(/\b([Pp])rogramme(s|d)?\b/g, (m, p, e) => p + "rogram" + (e === "d" ? "med" : e || ""));
    t = t.replace(/\b([Pp])rogramme-/g, "$1rogram-");
  }
  t = zerteilteTagsZusammenfuegen(t);
  t = zahlenLeerzeichen(quelle, t);
  t = anfangsbuchstabe(quelle, t);
  // fehlende Leerzeichen an geschützten Namen („deBickers“, „JMPsur“)
  t = t.replace(/(\p{Ll})(Bickers|GLUEJET|TAPEJET|JMP|Nordson|Meler|Lamina)/gu, "$1 $2");
  t = t.replace(/(Bickers|GLUEJET|TAPEJET|JMP|Nordson|Meler|Lamina)(?=\p{Ll}{2})/gu, "$1 ");
  if (sprache === "fr") {
    // Französisch: Markennamen ohne Elision („l'GLUEJET“ → „le GLUEJET“)
    t = t.replace(/\b([lL])['’](?=(?:<[^>]+>)*(GLUEJET|TAPEJET))/g, (m, l) => (l === "L" ? "Le " : "le "));
    t = t.replace(/\b([dD])['’](?=(?:<[^>]+>)*(GLUEJET|TAPEJET))/g, (m, d) => (d === "D" ? "De " : "de "));
  }
  t = t.replace(/(\S) {2,}(?=\S)/g, "$1 "); // doppelte Leerzeichen
  return t;
}

function zerteilteTagsZusammenfuegen(t) {
  // <gX>a</gX> b <gX>c</gX> → <gX>a b c</gX>, solange dazwischen kein anderes Tag geöffnet/geschlossen wird
  // Satzzeichen, die DeepL in eine Kopie eines schon verwendeten Tags gepackt hat: <g0>,</g0> → ,
  const gesehen = new Set();
  t = t.replace(/<g(\d+)>([\s,.;:!?·–-]*)<\/g\1>|<g(\d+)>/g, (ganz, nr, inhalt, offen) => {
    if (offen !== undefined) { gesehen.add(offen); return ganz; }
    if (gesehen.has(nr)) return inhalt;
    gesehen.add(nr);
    return ganz;
  });
  let vorher;
  do {
    vorher = t;
    t = t.replace(/<\/g(\d+)>((?:(?!<\/?g\d+>)[\s\S]){0,40}?)<g\1>/g, "$2");
  } while (t !== vorher);
  return t;
}

function zahlenLeerzeichen(quelle, t) {
  return t.replace(/(.?)<([nz])(\d+)\/>(.?)/gu, (ganz, vor, art, nr, nach) => {
    const m = quelle.match(new RegExp(`(.?)<${art}${nr}/>(.?)`, "u"));
    if (!m) return ganz;
    const [, qVor, qNach] = m;
    let v = vor, n = nach;
    if (qVor === " " && /[\p{L}]/u.test(vor)) v = vor + " ";
    if (qNach === " " && /[\p{L}]/u.test(nach)) n = " " + nach;
    return `${v}<${art}${nr}/>${n}`;
  });
}

function anfangsbuchstabe(quelle, t) {
  const erster = (s) => s.replace(/^(?:<[^>]+>|\s|[„“"'(«¿¡‚‘])*/u, "");
  // Beginnt der Text mit einer Zahl („12 Monate“), Schreibweise nicht anfassen
  if (/^(?:\s|<[gv]\d+>)*<[nz]\d+\/>/.test(quelle)) return t;
  const q = erster(quelle), z = erster(t);
  if (!q || !z) return t;
  const qb = q[0], zb = z[0];
  if (!/\p{L}/u.test(qb) || !/\p{L}/u.test(zb)) return t;
  const pos = t.length - z.length;
  if (qb === qb.toUpperCase() && qb !== qb.toLowerCase() && zb !== zb.toUpperCase()) {
    return t.slice(0, pos) + zb.toUpperCase() + t.slice(pos + 1);
  }
  if (qb === qb.toLowerCase() && qb !== qb.toUpperCase() && zb === zb.toUpperCase() && zb !== zb.toLowerCase()) {
    // nicht bei Marken, Abkürzungen oder ganz großgeschriebenen Wörtern
    const wort = z.match(/^[\p{L}-]+/u)?.[0] || "";
    if (MARKEN.test(z) || (wort.length > 1 && wort === wort.toUpperCase())) return t;
    return t.slice(0, pos) + zb.toLowerCase() + t.slice(pos + 1);
  }
  return t;
}

/** Ganzes Wörterbuch bereinigen (gibt ein neues Objekt zurück). */
export function woerterbuchBereinigen(daten, sprache) {
  const aus = {};
  for (const [q, z] of Object.entries(daten)) aus[q] = bereinigen(q, z, sprache);
  return aus;
}
