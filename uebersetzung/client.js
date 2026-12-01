// Bickers Website – automatische Übersetzung im Browser
//
// Wird nur auf /en/, /es/, /fr/ geladen. Der Worker legt das Wörterbuch der Sprache in
// window.__UEBERSETZUNG. Dieses Skript ersetzt die deutschen Texte der Seite durch die Übersetzung,
// beobachtet Änderungen (Seitenwechsel, Formulare, Rechner) und holt fehlende Übersetzungen
// über /api/uebersetzung (DeepL, danach dauerhaft gespeichert).
//
// Ganze Sätze mit Links oder Fettdruck werden als Einheit übersetzt. Die Elemente selbst bleiben
// erhalten (Klick-Funktionen gehen nicht verloren), nur ihr Text wird ersetzt.

import { maskiere, normLeer, schluesselFuerText, textAusUebersetzung, zahlenEinsetzen, hatBuchstaben } from "./kern.js";

const K = window.__UEBERSETZUNG;
if (K && K.sprache && K.sprache !== K.quelle) start(K);

function start(K) {
  const woerterbuch = new Map(Object.entries(K.woerterbuch || {}));
  const SPRACHE = K.sprache;
  const BEREICHE = K.bereiche || "[translate=no],.notranslate";
  const NUR_DEUTSCH = new Set(K.nurDeutsch || []);
  const MEDIEN = K.medien || {};
  const SITE = K.site || "";

  // Inline-Elemente: gehören zum Satz drumherum
  const INLINE = new Set("A ABBR B BDI BDO CITE DATA DFN EM I KBD MARK Q S SAMP SMALL SPAN STRONG SUB SUP TIME U VAR LABEL FONT DEL INS".split(" "));
  // Elemente ohne übersetzbaren Inhalt, die im Satz stehen bleiben
  const LEER = new Set("BR WBR IMG SVG INPUT PICTURE VIDEO AUDIO CANVAS IFRAME OBJECT EMBED".split(" "));
  // Gar nicht anfassen
  const UEBERSPRINGEN = new Set("SCRIPT STYLE NOSCRIPT TEMPLATE TEXTAREA CODE PRE TITLE HEAD SVG MATH".split(" "));
  const ATTRIBUTE = ["alt", "title", "placeholder", "aria-label"];
  const BLOCK_SELEKTOR = "*:not(" + [...INLINE, ...LEER].map((t) => t.toLowerCase()).join("):not(") + ")";

  const eigeneTexte = new WeakSet(); // von uns eingesetzte Textknoten
  const eigeneAttribute = new WeakMap(); // Element → { attribut: übersetzter Wert }
  const fehlend = new Set();
  const angefragt = new Set();
  // Nur im Baukasten (/admin): welche Wörterbuch-Einträge zu welchem Element gehören
  const EDITOR = !!window.__BEARBEITEN;
  const schluesselVon = new WeakMap();
  const vermerken = (el, s) => {
    if (!EDITOR || !el) return;
    if (!schluesselVon.has(el)) schluesselVon.set(el, new Set());
    schluesselVon.get(el).add(s);
  };

  // ---------------- Hilfen ----------------

  const istLeer = (el) => LEER.has(el.tagName.toUpperCase());
  // Die Website stellt ® hoch, indem sie Textknoten in <span class="reg-t"> mit <sup class="reg"> verpackt
  const istReg = (el) => (el.tagName === "SPAN" && el.classList.contains("reg-t")) || (el.tagName === "SUP" && el.classList.contains("reg"));
  const istInline = (el) =>
    istLeer(el) || (INLINE.has(el.tagName.toUpperCase()) && !el.querySelector(BLOCK_SELEKTOR));
  const ausgeschlossen = (el) => el.matches(BEREICHE);
  const seiteNurDeutsch = () => NUR_DEUTSCH.has(window.__view);

  function nachschlagen(schluessel) {
    const u = woerterbuch.get(schluessel);
    if (u === undefined && !angefragt.has(schluessel)) fehlend.add(schluessel);
    return u;
  }

  // ---------------- Textblöcke ----------------

  function element(el) {
    if (!el || el.nodeType !== 1) return;
    const tag = el.tagName.toUpperCase();
    if (tag === "SVG" && !ausgeschlossen(el)) return svgTexte(el);
    if (UEBERSPRINGEN.has(tag) || ausgeschlossen(el)) return;
    if (el.id === "app" && seiteNurDeutsch()) return;

    if (wortUeberschrift(el)) return;

    if (tag === "OPTION" && !el.hasAttribute("value")) {
      // Formular-Werte bleiben deutsch, auch wenn der angezeigte Text übersetzt wird
      el.setAttribute("value", el.textContent);
    }
    attribute(el);

    let lauf = [];
    for (const kind of [...el.childNodes]) {
      if (kind.nodeType === 3 || (kind.nodeType === 1 && istInline(kind))) {
        lauf.push(kind);
      } else {
        abschnitt(el, lauf);
        lauf = [];
        if (kind.nodeType === 1) element(kind);
      }
    }
    abschnitt(el, lauf);
  }

  // Eine Folge aus Text und Inline-Elementen innerhalb eines Blocks
  function abschnitt(eltern, knoten) {
    if (!knoten.length) return;
    const direkterText = knoten.some((k) => k.nodeType === 3 && /\p{L}/u.test(k.data));
    if (!direkterText) {
      // Nur Elemente ohne Text dazwischen (z. B. Menüeinträge, Schaltflächen nebeneinander):
      // jedes Element einzeln übersetzen statt alles zu einem "Satz" zu verbinden
      for (const k of knoten) if (k.nodeType === 1) istLeer(k) ? attribute(k) : element(k);
      return;
    }

    // Schon übersetzt?
    const texte = [];
    const sammeln = (k) => {
      if (k.nodeType === 3) texte.push(k);
      else if (k.nodeType === 1 && !istLeer(k) && !ausgeschlossen(k)) k.childNodes.forEach(sammeln);
    };
    knoten.forEach(sammeln);
    if (texte.every((t) => eigeneTexte.has(t) || !/\p{L}/u.test(t.data))) return;

    // Platzhalter-Text bauen
    const bezuege = [];
    const zahlen = [];
    let roh = "";
    const serialisieren = (k) => {
      if (k.nodeType === 3) roh += maskiere(normLeer(k.data), zahlen);
      else if (k.nodeType === 1 && istReg(k)) {
        // Hochgestelltes ® der Website (<span class="reg-t">…<sup class="reg">®</sup>) wie normalen Text behandeln
        if (k.tagName === "SUP") roh += "®";
        else k.childNodes.forEach(serialisieren);
      } else if (k.nodeType === 1) {
        if (istLeer(k) || ausgeschlossen(k) || UEBERSPRINGEN.has(k.tagName.toUpperCase())) {
          attribute(k);
          roh += `<v${bezuege.push(k) - 1}/>`;
        } else {
          attribute(k);
          const i = bezuege.push(k) - 1;
          roh += `<g${i}>`;
          k.childNodes.forEach(serialisieren);
          roh += `</g${i}>`;
        }
      }
    };
    knoten.forEach(serialisieren);
    roh = normLeer(roh);
    const schluessel = roh.trim();
    if (!hatBuchstaben(schluessel)) return;
    vermerken(eltern, schluessel);

    const u = nachschlagen(schluessel);
    if (u === undefined) return;
    if (u === schluessel) {
      texte.forEach((t) => eigeneTexte.add(t));
      return;
    }
    const vorne = /^\s/.test(roh) ? " " : "";
    const hinten = /\s$/.test(roh) && roh.trim() ? " " : "";
    einsetzen(eltern, knoten, u, bezuege, zahlen, vorne, hinten);
  }

  function einsetzen(eltern, knoten, uebersetzung, bezuege, zahlen, vorne, hinten) {
    const xml = new DOMParser().parseFromString(`<r>${zahlenEinsetzen(uebersetzung, zahlen, SPRACHE)}</r>`, "application/xml");
    if (xml.getElementsByTagName("parsererror").length) return;

    // Marke setzen, bevor Elemente in das neue Fragment wandern
    const marke = document.createComment("");
    eltern.insertBefore(marke, knoten[0]);

    const benutzt = new Set();
    const text = (t) => {
      const n = document.createTextNode(t);
      eigeneTexte.add(n);
      return n;
    };
    const bauen = (quelle, ziel) => {
      for (const k of [...quelle.childNodes]) {
        if (k.nodeType === 3 || k.nodeType === 4) {
          ziel.appendChild(text(k.data));
          continue;
        }
        if (k.nodeType !== 1) continue;
        const m = k.nodeName.match(/^([gv])(\d+)$/);
        const ref = m && bezuege[Number(m[2])];
        if (!ref) {
          bauen(k, ziel); // unbekanntes Tag: nur Inhalt übernehmen
        } else if (m[1] === "v") {
          if (!benutzt.has(ref)) {
            benutzt.add(ref);
            ziel.appendChild(ref);
          }
        } else if (benutzt.has(ref)) {
          bauen(k, ziel); // doppelt: nur Text
        } else {
          benutzt.add(ref);
          while (ref.firstChild) ref.removeChild(ref.firstChild);
          bauen(k, ref);
          ziel.appendChild(ref);
        }
      }
    };

    const neu = document.createDocumentFragment();
    if (vorne) neu.appendChild(text(vorne));
    bauen(xml.documentElement, neu);
    if (hinten) neu.appendChild(text(hinten));
    // Nichts verlieren: nicht verwendete Elemente (z. B. Icons) hinten anhängen
    bezuege.forEach((ref) => {
      if (!benutzt.has(ref) && !bezuege.some((andere) => andere !== ref && andere.contains(ref))) neu.appendChild(ref);
    });

    knoten.forEach((k) => k.parentNode === eltern && eltern.removeChild(k));
    eltern.insertBefore(neu, marke);
    eltern.removeChild(marke);
  }

  // ---------------- Attribute, Medien ----------------

  // Animierte Überschriften, die die Website in einzelne Wörter zerlegt (<span class="hw">):
  // als ganzen Satz übersetzen (aus aria-label) und danach wieder in Wörter zerlegen
  function wortUeberschrift(h) {
    const woerter = [...h.children].filter((k) => k.tagName === "SPAN" && k.classList.contains("hw"));
    if (!woerter.length) return false;
    const deutsch = h.getAttribute("aria-label");
    if (!deutsch || h.dataset.ueHw === deutsch) return true; // fehlt oder schon übersetzt
    const { schluessel, zahlen } = schluesselFuerText(deutsch);
    vermerken(h, schluessel);
    const u = nachschlagen(schluessel);
    if (u === undefined) return true; // kommt mit der nächsten Runde
    const neu = textAusUebersetzung(u, zahlen, SPRACHE);
    const liste = neu.split(/\s+/).filter(Boolean);
    const vor = woerter[0];
    liste.forEach((w, i) => {
      const span = document.createElement("span");
      span.className = "hw";
      span.setAttribute("aria-hidden", "true");
      span.style.setProperty("--i", i);
      const t = document.createTextNode(w);
      eigeneTexte.add(t);
      span.appendChild(t);
      h.insertBefore(span, vor);
      if (i < liste.length - 1) {
        const leer = document.createTextNode(" ");
        eigeneTexte.add(leer);
        h.insertBefore(leer, vor);
      }
    });
    // alte Wörter und Leerzeichen dazwischen entfernen
    let k = vor;
    while (k) {
      const naechster = k.nextSibling;
      if (k.nodeType === 3 && !k.data.trim()) {
        if (naechster && naechster.nodeType === 1 && !naechster.classList.contains("hw")) {
          h.removeChild(k);
          break;
        }
        h.removeChild(k);
      } else if (k.nodeType === 1 && k.classList.contains("hw")) h.removeChild(k);
      else break;
      k = naechster;
    }
    const tropfen = h.querySelector(":scope > .drip");
    if (tropfen) tropfen.style.setProperty("--n", liste.length);
    eigeneAttribute.set(h, { ...(eigeneAttribute.get(h) || {}), "aria-label": neu });
    h.setAttribute("aria-label", neu);
    h.dataset.ueHw = neu;
    return true;
  }

  // Beschriftungen in SVG-Grafiken (<text>, <tspan>)
  function svgTexte(svg) {
    svg.querySelectorAll("text, tspan").forEach((t) => {
      if (t.children.length || t.closest(BEREICHE)) return;
      const knoten = t.firstChild;
      if (!knoten || knoten.nodeType !== 3 || eigeneTexte.has(knoten) || !/\p{L}/u.test(knoten.data)) return;
      const { schluessel, zahlen } = schluesselFuerText(knoten.data);
      const u = nachschlagen(schluessel);
      if (u === undefined) return;
      const neu = document.createTextNode(textAusUebersetzung(u, zahlen, SPRACHE));
      eigeneTexte.add(neu);
      t.replaceChild(neu, knoten);
    });
  }

  function attribute(el) {
    if (el.tagName.toLowerCase() === "svg") svgTexte(el);
    const eigen = eigeneAttribute.get(el) || {};
    const liste = [...ATTRIBUTE];
    if (el.tagName === "INPUT" && /^(button|submit|reset)$/i.test(el.type)) liste.push("value");
    if (el.tagName === "META" && /^(description|og:title|og:description|twitter:title|twitter:description)$/.test(el.getAttribute("name") || el.getAttribute("property") || "")) liste.push("content");
    for (const a of liste) {
      const wert = el.getAttribute(a);
      if (!wert || eigen[a] === wert || !/\p{L}/u.test(wert)) continue;
      const { schluessel, zahlen } = schluesselFuerText(wert);
      const u = nachschlagen(schluessel);
      if (u === undefined) continue;
      const neu = textAusUebersetzung(u, zahlen, SPRACHE);
      eigen[a] = neu;
      if (neu !== wert) el.setAttribute(a, neu);
    }
    eigeneAttribute.set(el, eigen);
    medien(el);
  }

  function medien(el) {
    for (const a of ["src", "href", "poster", "data-src"]) {
      const wert = el.getAttribute(a);
      if (!wert) continue;
      const m = wert.match(/^((?:https?:\/\/[^/]+)?\/?(?:[a-z]{2}\/)?)(.*)$/i);
      const ziel = m && MEDIEN[m[2]];
      if (ziel) el.setAttribute(a, m[1] + ziel);
    }
    // Interne Links auf die deutsche Startseite in der Sprache halten
    if (el.tagName === "A" && !el.hasAttribute("hreflang") && !(el.closest && el.closest(BEREICHE))) {
      const href = el.getAttribute("href");
      if (href === "/" || href === "/de/") el.setAttribute("href", `/${SPRACHE}/`);
    }
  }

  // ---------------- Titel, Meta-Angaben, Canonical, strukturierte Daten ----------------

  let letzterTitel = null;
  function kopfdaten() {
    const titel = document.title;
    if (titel && titel !== letzterTitel) {
      const { schluessel, zahlen } = schluesselFuerText(titel);
      const u = nachschlagen(schluessel);
      if (u !== undefined) {
        letzterTitel = textAusUebersetzung(u, zahlen, SPRACHE);
        if (letzterTitel !== titel) document.title = letzterTitel;
      }
    }
    document.querySelectorAll("meta[name],meta[property]").forEach(attribute);

    const deutsch = SITE + "/de/";
    const sprachAdresse = (wert) => (wert && wert.startsWith(deutsch) ? SITE + "/" + SPRACHE + "/" + wert.slice(deutsch.length) : wert);
    const kanon = document.querySelector('link[rel="canonical"]');
    if (kanon) {
      const neu = sprachAdresse(kanon.getAttribute("href"));
      if (neu !== kanon.getAttribute("href")) kanon.setAttribute("href", neu);
    }
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) {
      const neu = sprachAdresse(ogUrl.getAttribute("content"));
      if (neu !== ogUrl.getAttribute("content")) ogUrl.setAttribute("content", neu);
    }
    if (!document.querySelector('meta[property="og:locale"]')) {
      const m = document.createElement("meta");
      m.setAttribute("property", "og:locale");
      m.setAttribute("content", { en: "en_GB", es: "es_ES", fr: "fr_FR" }[SPRACHE] || SPRACHE);
      document.head.appendChild(m);
    }

    document.querySelectorAll('script[type="application/ld+json"]:not([data-ue])').forEach((s) => {
      let daten;
      try {
        daten = JSON.parse(s.textContent);
      } catch {
        return;
      }
      let vollstaendig = true;
      const durchgehen = (wert, schluesselName) => {
        if (Array.isArray(wert)) return wert.map((w) => durchgehen(w, schluesselName));
        if (wert && typeof wert === "object") {
          for (const k of Object.keys(wert)) wert[k] = durchgehen(wert[k], k);
          return wert;
        }
        if (typeof wert !== "string") return wert;
        if (/^(item|url|@id|logo|image)$/.test(schluesselName)) return sprachAdresse(wert);
        if (/^(name|description|text|headline)$/.test(schluesselName) && /\p{L}/u.test(wert)) {
          const { schluessel, zahlen } = schluesselFuerText(wert);
          const u = nachschlagen(schluessel);
          if (u === undefined) {
            vollstaendig = false;
            return wert;
          }
          return textAusUebersetzung(u, zahlen, SPRACHE);
        }
        return wert;
      };
      durchgehen(daten);
      if (vollstaendig) {
        s.setAttribute("data-ue", "1");
        s.textContent = JSON.stringify(daten);
      }
    });
  }

  // ---------------- Fehlende Übersetzungen holen ----------------

  let holTimer = null;
  function fehlendeHolen() {
    if (!fehlend.size) return Promise.resolve();
    clearTimeout(holTimer);
    return new Promise((fertig) => {
      holTimer = setTimeout(async () => {
        const liste = [...fehlend];
        fehlend.clear();
        liste.forEach((s) => angefragt.add(s));
        const pakete = [];
        for (let i = 0; i < liste.length; i += 100) pakete.push(liste.slice(i, i + 100));
        await Promise.all(
          pakete.map(async (texte) => {
            try {
              const r = await fetch("/api/uebersetzung", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sprache: SPRACHE, texte }),
              });
              const d = await r.json();
              for (const [s, u] of Object.entries((d && d.uebersetzungen) || {})) woerterbuch.set(s, u);
            } catch (e) {
              console.warn("Übersetzung konnte nicht geladen werden", e);
            }
          })
        );
        durchlauf([document.body]);
        fertig();
      }, 30);
    });
  }

  // ---------------- Durchlauf und Beobachtung ----------------

  function sichtbar() {
    if (fehlend.size) return; // es wird noch etwas geholt
    clearTimeout(durchlauf.notfall);
    document.documentElement.classList.remove("ue-inhalt-laedt");
  }

  let beobachter = null;
  function durchlauf(wurzeln) {
    // Nur äußerste Wurzeln bearbeiten
    const liste = wurzeln.filter((w) => w && w.isConnected && !wurzeln.some((a) => a !== w && a && a.contains(w)));
    for (const w of liste) {
      const block = w.nodeType === 1 ? w : w.parentElement;
      if (!block || (block.closest && block.closest(BEREICHE))) continue;
      if (block.closest && block.closest("#app") && seiteNurDeutsch()) continue;
      element(block);
    }
    kopfdaten();
    if (beobachter) beobachter.takeRecords(); // eigene Änderungen nicht erneut verarbeiten
    if (fehlend.size) {
      // Statt kurz Deutsch zu zeigen: Seite ausblenden, bis die Übersetzung da ist (höchstens 2,5 s)
      // (beim ersten Laden ist ohnehin die ganze Seite verdeckt, danach nur der Inhaltsbereich)
      document.documentElement.classList.add("ue-inhalt-laedt");
      clearTimeout(durchlauf.notfall);
      durchlauf.notfall = setTimeout(() => document.documentElement.classList.remove("ue-inhalt-laedt"), 2500);
      return fehlendeHolen().then(sichtbar);
    }
    return Promise.resolve();
  }

  function blockVon(knoten) {
    let el = knoten && (knoten.nodeType === 1 ? knoten : knoten.parentElement);
    const svg = el && el.closest && el.closest("svg");
    if (svg) el = svg;
    while (el && el !== document.body && istInline(el)) el = el.parentElement;
    return el;
  }

  let geplant = new Set();
  beobachter = new MutationObserver((eintraege) => {
    for (const e of eintraege) {
      if (e.type === "characterData") {
        eigeneTexte.delete(e.target);
        geplant.add(blockVon(e.target));
      } else if (e.type === "childList") {
        // Hat die Website einen unserer übersetzten Texte nur für das ® neu verpackt? Dann bleibt er übersetzt.
        if ([...e.removedNodes].some((n) => eigeneTexte.has(n))) {
          for (const n of e.addedNodes) {
            if (n.nodeType !== 1 || !istReg(n)) continue;
            const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
            while (w.nextNode()) eigeneTexte.add(w.currentNode);
          }
        }
        geplant.add(blockVon(e.target));
      } else if (e.type === "attributes") {
        // Sprachumschalter und „nicht übersetzen“-Bereiche nie anfassen
        if (e.target.closest && e.target.closest(BEREICHE)) continue;
        attribute(e.target);
        geplant.add(null); // Durchlauf anstoßen, damit fehlende Texte geholt werden
      }
    }
    // Sofort übersetzen (noch bevor der Browser zeichnet), damit nie Deutsch aufblitzt
    const wurzeln = [...geplant].filter(Boolean);
    geplant = new Set();
    durchlauf(wurzeln);
  });

  if (EDITOR) {
    window.__ueEditor = {
      sprache: SPRACHE,
      // Einträge eines Elements (und seiner Kinder), höchstens 30
      eintraege(el) {
        const aus = new Map();
        const alle = [el, ...el.querySelectorAll("*")];
        for (const e of alle) for (const s of schluesselVon.get(e) || []) if (aus.size < 30) aus.set(s, woerterbuch.get(s));
        return [...aus].map(([schluessel, wert]) => ({ schluessel, wert }));
      },
      setzen(schluessel, wert) { woerterbuch.set(schluessel, wert); },
    };
  }

  // Sprachumschalter & Co. sollen die Sprache kennen
  document.documentElement.lang = SPRACHE;

  const erster = durchlauf([document.body]);
  beobachter.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRIBUTE, "value", "content", "src", "href", "poster"],
  });
  // Seite zeigen, sobald übersetzt (spätestens nach 2,5 Sekunden)
  Promise.race([erster, new Promise((r) => setTimeout(r, 2500))]).then(() => {
    clearTimeout(durchlauf.notfall);
    document.documentElement.classList.remove("ue-laedt");
  });
}
