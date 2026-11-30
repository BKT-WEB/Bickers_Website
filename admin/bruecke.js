// Bickers Baukasten – Brücke in der Website-Vorschau (läuft nur im Editor, nach gültiger Anmeldung)
//
// Der Worker bindet dieses Skript nur ein, wenn die Seite mit ?bearbeiten=1 und gültiger 2FA-Sitzung
// aufgerufen wird. Es markiert Elemente beim Überfahren, wählt sie per Klick aus, bearbeitet Texte direkt
// (Doppelklick) und verschiebt Elemente frei oder im Raster. Alle Änderungen gehen per postMessage an die
// Verwaltung (/admin), die den Entwurf hält und speichert.
(function () {
  "use strict";
  if (!window.__BEARBEITEN || window.parent === window) return;
  var ELTERN = location.origin;
  var A = window.__bkAnpassungen;
  var Z = { vorschau: false, raster: false, richtung: "beide", gr: 16, achse: "frei", geraet: "desktop", sprache: document.documentElement.lang || "de", gewaehlt: null, bearbeitet: null };
  var senden = function (n) { window.parent.postMessage(Object.assign({ bk: 1 }, n), ELTERN); };

  // ---------- Oberfläche in der Seite (Schatten-DOM, damit die Website-Stile nicht stören) ----------
  var host = document.createElement("div");
  host.setAttribute("data-bk-ui", "");
  host.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;z-index:2147483000";
  var schatten = host.attachShadow({ mode: "open" });
  schatten.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '.box{position:absolute;pointer-events:none;border-radius:2px;display:none}' +
    '.hover{outline:1px solid rgba(30,136,229,.65);outline-offset:2px}' +
    '.wahl{outline:2px solid #1E88E5;outline-offset:2px}' +
    '.wahl.edit{outline-color:#EC6500}' +
    '.marke{position:absolute;left:-2px;top:-24px;background:#1E88E5;color:#fff;font:600 11px/1 system-ui,sans-serif;padding:5px 7px;border-radius:4px 4px 4px 0;white-space:nowrap}' +
    '.hover .marke{background:rgba(30,136,229,.85)}' +
    '.leiste{position:absolute;display:none;gap:1px;background:#fff;border:1px solid #DFE4EA;border-radius:10px;padding:3px;box-shadow:0 10px 28px rgba(20,34,52,.2);align-items:center;font:13px/1.2 system-ui,sans-serif;color:#1C2430;pointer-events:auto;white-space:nowrap}' +
    '.leiste button{border:0;background:none;border-radius:7px;padding:6px 7px;cursor:pointer;display:inline-grid;place-items:center;color:inherit;font:inherit}' +
    '.leiste button:hover{background:#F0F3F6}' +
    '.leiste button[disabled]{opacity:.3;cursor:default}' +
    '.leiste .t{width:1px;align-self:stretch;background:#DFE4EA;margin:3px 2px}' +
    '.leiste .pos{font:11px ui-monospace,Menlo,monospace;color:#667180;padding:0 6px}' +
    '.leiste svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.raster{position:absolute;left:0;top:0;pointer-events:none;display:none}' +
    '</style>' +
    '<div class="raster"></div><div class="box hover"><span class="marke"></span></div><div class="box wahl"><span class="marke"></span></div><div class="leiste" role="toolbar"></div>';
  var $ = function (s) { return schatten.querySelector(s); };
  var hoverBox = $(".box.hover"), wahlBox = $(".box.wahl"), leiste = $(".leiste"), rasterEl = $(".raster");
  function einhaengen() { if (!host.isConnected && document.body) document.body.appendChild(host); }

  var I = {
    hoch: '<path d="M12 19V5M6 11l6-6 6 6"/>', runter: '<path d="M12 5v14M6 13l6 6 6-6"/>', auge: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    weg: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', stift: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>', reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', kopie: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', eltern: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 5 5v6"/>',
    sprache: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  };
  var ic = function (n) { return '<svg viewBox="0 0 24 24">' + I[n] + "</svg>"; };

  // ---------- Hilfen ----------
  function seiteVon(pfad) { return /^[kf]\//.test(pfad) || pfad === "k" || pfad === "f" ? "*" : window.__view || "start"; }
  function daten() { return A.daten() || { seiten: {} }; }
  function posVon(pfad) { var s = daten().seiten[seiteVon(pfad)] || {}; var p = ((s.pos || {})[Z.geraet] || {})[pfad]; return p ? { x: +p.x || 0, y: +p.y || 0 } : { x: 0, y: 0 }; }
  function verstecktVon(pfad) { var s = daten().seiten[seiteVon(pfad)] || {}; return (s.versteckt || []).indexOf(pfad) >= 0; }
  function elVon(pfad) { return document.querySelector('[data-bk="' + String(pfad).replace(/["\\]/g, "") + '"]'); }
  function istUi(el) { return el && el.closest && el.closest("[data-bk-ui]"); }
  function anzeige(el) { return getComputedStyle(el).display; }
  function waehlbar(start) {
    var el = start && start.closest ? start.closest("[data-bk]") : null;
    while (el && !/^(A|BUTTON|IMG|PICTURE|SVG)$/i.test(el.tagName) && anzeige(el) === "inline" && el.parentElement && el.parentElement.closest("[data-bk]")) el = el.parentElement.closest("[data-bk]");
    if (el && el.tagName === "PICTURE") el = el.querySelector("img") || el;
    return el;
  }
  function abschnittVon(el) {
    var app = document.getElementById("app");
    while (el && el.parentElement && el.parentElement !== app) { if (el.parentElement === document.body) return null; el = el.parentElement; }
    return el && el.parentElement === app ? el : null;
  }
  function ordnung() {
    var app = document.getElementById("app"), aus = [];
    for (var c = app && app.firstElementChild; c; c = c.nextElementSibling) if (c.getAttribute("data-bk")) aus.push(c.getAttribute("data-bk"));
    return aus;
  }
  function istText(el) {
    if (!el || /^(IMG|SVG|PICTURE|VIDEO|INPUT|SELECT|TEXTAREA|IFRAME|TABLE|UL|OL)$/i.test(el.tagName)) return false;
    if (!(el.textContent || "").trim()) return false;
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (c.classList.contains("hw") || c.classList.contains("drip")) continue;
      if (/^(BR|WBR)$/.test(c.tagName)) continue;
      var d = anzeige(c);
      if (d !== "inline" && d !== "inline-block" && d !== "none") return false;
    }
    return true;
  }
  var NAMEN = { H1: "Überschrift", H2: "Überschrift", H3: "Zwischenüberschrift", H4: "Zwischenüberschrift", H5: "Zwischenüberschrift", P: "Text", IMG: "Bild", UL: "Liste", OL: "Liste", LI: "Listeneintrag", TABLE: "Tabelle", BUTTON: "Schaltfläche", NAV: "Menü", HEADER: "Kopfbereich", FOOTER: "Fußbereich", FIGURE: "Bild", VIDEO: "Video", FORM: "Formular", LABEL: "Beschriftung" };
  function nameVon(el) {
    if (el.tagName === "A") return /btn|wbtn|button|cta/i.test(el.className) ? "Schaltfläche" : "Link";
    if (abschnittVon(el) === el) return (el.getAttribute("data-bk") || "").indexOf("b:") === 0 ? "Baustein" : "Abschnitt";
    if (/eyebrow/.test(el.className)) return "Überzeile";
    return NAMEN[el.tagName] || (istText(el) ? "Text" : "Bereich");
  }
  function rechteck(el) { var r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }
  function boxSetzen(box, el, text) {
    if (!el || !el.isConnected) { box.style.display = "none"; return; }
    var r = rechteck(el);
    box.style.cssText = "display:block;left:" + r.x + "px;top:" + r.y + "px;width:" + r.w + "px;height:" + r.h + "px";
    box.querySelector(".marke").textContent = text || "";
    box.querySelector(".marke").style.top = r.y < 30 ? "auto" : "-24px";
    box.querySelector(".marke").style.bottom = r.y < 30 ? "-24px" : "auto";
  }

  // ---------- Auswahl ----------
  function info(el) {
    var pfad = el.getAttribute("data-bk"), ab = abschnittVon(el);
    var img = el.tagName === "IMG" ? el : el.children.length <= 3 ? el.querySelector(":scope > img, :scope > picture > img, :scope > * > img") : null;
    var link = el.tagName === "A" ? el : null;
    var hw = el.querySelector(":scope > span.hw");
    return {
      pfad: pfad, seite: seiteVon(pfad), name: nameVon(el), tag: el.tagName.toLowerCase(),
      istText: istText(el), html: istText(el) ? (hw ? el.getAttribute("aria-label") || el.textContent.trim() : el.innerHTML) : null, nurText: !!hw,
      bild: img ? { src: img.getAttribute("src"), alt: img.getAttribute("alt") || "" } : null,
      link: link ? link.getAttribute("href") : null,
      abschnitt: ab ? ab.getAttribute("data-bk") || null : null, istAbschnitt: ab === el,
      baustein: (pfad || "").indexOf("b:") === 0, versteckt: verstecktVon(pfad), pos: posVon(pfad),
      hatEltern: !!(el.parentElement && el.parentElement.closest("[data-bk]") && el !== ab),
    };
  }
  function waehlen(el, still) {
    if (Z.bearbeitet && Z.bearbeitet !== el) textFertig(true);
    Z.gewaehlt = el && el.getAttribute("data-bk") ? el.getAttribute("data-bk") : null;
    zeichnen();
    if (!still) senden({ typ: "auswahl", info: el ? info(el) : null });
  }
  function leisteBauen() {
    var el = Z.gewaehlt && elVon(Z.gewaehlt);
    if (!el || Z.vorschau) { leiste.style.display = "none"; return; }
    var i = info(el), p = i.pos, fremd = Z.sprache !== "de";
    var h = '<span class="pos" title="Verschiebung">' + (p.x || p.y ? (p.x >= 0 ? "+" : "") + p.x + " / " + (p.y >= 0 ? "+" : "") + p.y : i.name) + "</span><span class=t></span>";
    if (i.istText) h += fremd ? '<button data-a="uebersetzen" title="Übersetzung bearbeiten">' + ic("sprache") + "</button>" : '<button data-a="bearbeiten" title="Text bearbeiten (Doppelklick)">' + ic("stift") + "</button>";
    if (i.hatEltern) h += '<button data-a="eltern" title="Übergeordnetes Element wählen">' + ic("eltern") + "</button>";
    if (i.abschnitt) h += '<span class=t></span><button data-a="hoch" title="Abschnitt nach oben">' + ic("hoch") + '</button><button data-a="runter" title="Abschnitt nach unten">' + ic("runter") + "</button>";
    h += '<span class=t></span>';
    if (p.x || p.y) h += '<button data-a="zuruecksetzen" title="Position zurücksetzen">' + ic("reset") + "</button>";
    h += '<button data-a="aus" title="' + (i.versteckt ? "Wieder einblenden" : "Ausblenden") + '">' + ic("auge") + "</button>";
    if (i.abschnitt) h += '<button data-a="plus" title="Abschnitt darunter einfügen">' + ic("plus") + "</button>";
    if (i.baustein && i.istAbschnitt) h += '<button data-a="duplizieren" title="Baustein duplizieren">' + ic("kopie") + '</button><button data-a="loeschen" title="Baustein löschen">' + ic("weg") + "</button>";
    leiste.innerHTML = h;
    var r = rechteck(el);
    leiste.style.display = "flex";
    var lw = leiste.offsetWidth, top = r.y - 44;
    if (top < scrollY + 4) top = r.y + r.h + 8;
    leiste.style.left = Math.max(scrollX + 6, Math.min(r.x + r.w - lw, scrollX + innerWidth - lw - 10)) + "px";
    leiste.style.top = top + "px";
  }
  leiste.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var a = b.dataset.a, el = Z.gewaehlt && elVon(Z.gewaehlt); if (!el) return;
    if (a === "bearbeiten") return textStart(el);
    if (a === "eltern") return waehlen(el.parentElement.closest("[data-bk]"));
    senden({ typ: "aktion", a: a, pfad: Z.gewaehlt, info: info(el) });
  });
  function zeichnen() {
    einhaengen();
    var el = Z.gewaehlt && elVon(Z.gewaehlt);
    boxSetzen(wahlBox, Z.vorschau ? null : el, el ? nameVon(el) : "");
    wahlBox.classList.toggle("edit", !!Z.bearbeitet);
    wahlBox.querySelector(".marke").style.display = "none";
    leisteBauen();
    rasterZeichnen();
  }

  // ---------- Raster ----------
  function rasterZeichnen() {
    if (!Z.raster || Z.vorschau) { rasterEl.style.display = "none"; return; }
    var g = Z.gr, farbe = "rgba(30,136,229,.16)", bilder = [];
    if (Z.richtung !== "waagerecht") bilder.push("repeating-linear-gradient(0deg," + farbe + " 0 1px,transparent 1px " + g + "px)");
    if (Z.richtung !== "senkrecht") bilder.push("repeating-linear-gradient(90deg," + farbe + " 0 1px,transparent 1px " + g + "px)");
    rasterEl.style.cssText = "display:block;width:" + document.documentElement.scrollWidth + "px;height:" + document.documentElement.scrollHeight + "px;background-image:" + bilder.join(",");
  }

  // ---------- Maus ----------
  document.addEventListener("mousemove", function (e) {
    if (Z.vorschau || zug) return;
    if (istUi(e.target)) { hoverBox.style.display = "none"; return; }
    var el = waehlbar(e.target);
    if (!el || el.getAttribute("data-bk") === Z.gewaehlt) { hoverBox.style.display = "none"; return; }
    einhaengen(); boxSetzen(hoverBox, el, nameVon(el));
  }, true);
  document.addEventListener("mouseleave", function () { hoverBox.style.display = "none"; });

  function sperren(e) {
    if (Z.vorschau || istUi(e.target)) return;
    if (Z.bearbeitet && Z.bearbeitet.contains(e.target)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  }
  ["click", "submit", "auxclick"].forEach(function (t) { document.addEventListener(t, function (e) {
    if (Z.vorschau || istUi(e.target)) return;
    if (Z.bearbeitet && Z.bearbeitet.contains(e.target)) return;
    sperren(e);
    if (t === "click" && !nachZug) waehlen(waehlbar(e.target));
    nachZug = false;
  }, true); });
  document.addEventListener("dblclick", function (e) {
    if (Z.vorschau || istUi(e.target)) return;
    sperren(e);
    var el = waehlbar(e.target); if (!el) return;
    if (!istText(el)) { var t = el.closest("[data-bk]"); while (t && !istText(t)) t = t.parentElement && t.parentElement.closest("[data-bk]"); if (t) el = t; }
    if (!istText(el)) return;
    waehlen(el);
    if (Z.sprache !== "de") senden({ typ: "aktion", a: "uebersetzen", pfad: el.getAttribute("data-bk"), info: info(el) });
    else textStart(el);
  }, true);

  // ---------- Verschieben ----------
  var zug = null, nachZug = false;
  document.addEventListener("pointerdown", function (e) {
    if (Z.vorschau || e.button !== 0 || istUi(e.target) || Z.bearbeitet) return;
    var el = Z.gewaehlt && elVon(Z.gewaehlt);
    if (!el || !el.contains(e.target)) return;
    var p = posVon(Z.gewaehlt), r = el.getBoundingClientRect();
    zug = { el: el, pfad: Z.gewaehlt, sx: e.clientX, sy: e.clientY, x0: p.x, y0: p.y, x: p.x, y: p.y, bx: r.left + scrollX - p.x, by: r.top + scrollY - p.y, bewegt: false, id: e.pointerId };
    e.preventDefault();
  }, true);
  document.addEventListener("pointermove", function (e) {
    if (!zug) return;
    var dx = e.clientX - zug.sx, dy = e.clientY - zug.sy;
    if (!zug.bewegt && Math.abs(dx) + Math.abs(dy) < 4) return;
    if (!zug.bewegt) { zug.bewegt = true; document.documentElement.style.cursor = "move"; hoverBox.style.display = "none"; }
    var achse = Z.achse;
    if (e.shiftKey && achse === "frei") achse = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (achse === "x") dy = 0; if (achse === "y") dx = 0;
    var x = Math.round(zug.x0 + dx), y = Math.round(zug.y0 + dy);
    if (Z.raster && !e.altKey) {
      if (Z.richtung !== "senkrecht" && dx) x = Math.round((zug.bx + x) / Z.gr) * Z.gr - Math.round(zug.bx);
      if (Z.richtung !== "waagerecht" && dy) y = Math.round((zug.by + y) / Z.gr) * Z.gr - Math.round(zug.by);
    }
    zug.x = x; zug.y = y;
    zug.el.style.setProperty("translate", x + "px " + y + "px", "important");
    zug.el.style.position = zug.el.style.position || "relative";
    boxSetzen(wahlBox, zug.el, "");
    leiste.querySelector(".pos") && (leiste.querySelector(".pos").textContent = (x >= 0 ? "+" : "") + x + " / " + (y >= 0 ? "+" : "") + y);
  }, true);
  document.addEventListener("pointerup", function () {
    if (!zug) return;
    var z = zug; zug = null; document.documentElement.style.cursor = "";
    if (!z.bewegt) return;
    nachZug = true; setTimeout(function () { nachZug = false; }, 0);
    z.el.style.removeProperty("translate");
    senden({ typ: "pos", pfad: z.pfad, seite: seiteVon(z.pfad), x: z.x, y: z.y });
  }, true);

  // ---------- Text direkt bearbeiten (nur Deutsch; andere Sprachen über die Übersetzung) ----------
  function textStart(el) {
    if (Z.sprache !== "de" || !istText(el)) return;
    if (Z.bearbeitet) textFertig(true);
    var hw = el.querySelector(":scope > span.hw");
    Z.bearbeitet = el;
    Z.vorher = el.innerHTML;
    Z.nurText = !!hw;
    if (hw) { el.textContent = el.getAttribute("aria-label") || el.textContent.trim(); }
    el.setAttribute("contenteditable", Z.nurText ? "plaintext-only" : "true");
    el.focus();
    var r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r);
    zeichnen();
    senden({ typ: "bearbeitet", an: true });
  }
  function textFertig(speichern) {
    var el = Z.bearbeitet; if (!el) return;
    Z.bearbeitet = null;
    el.removeAttribute("contenteditable");
    var neu = Z.nurText ? el.textContent.replace(/\s+/g, " ").trim() : el.innerHTML.replace(/<br\s*\/?>\s*$/i, "").trim();
    var pfad = el.getAttribute("data-bk");
    if (!speichern) { el.innerHTML = Z.vorher; zeichnen(); return; }
    if (Z.nurText) el.innerHTML = Z.vorher;
    senden({ typ: "text", pfad: pfad, seite: seiteVon(pfad), html: neu, vorher: Z.vorher });
    senden({ typ: "bearbeitet", an: false });
    zeichnen();
  }
  document.addEventListener("focusout", function (e) { if (Z.bearbeitet && e.target === Z.bearbeitet) textFertig(true); }, true);
  document.addEventListener("paste", function (e) {
    if (!Z.bearbeitet) return;
    e.preventDefault();
    document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain"));
  }, true);
  document.addEventListener("keydown", function (e) {
    if (Z.bearbeitet) {
      if (e.key === "Escape") { e.preventDefault(); textFertig(false); }
      else if (e.key === "Enter" && (!e.shiftKey || Z.nurText)) { e.preventDefault(); Z.bearbeitet.blur(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); senden({ typ: "taste", k: e.key.toLowerCase() === "y" || e.shiftKey ? "redo" : "undo" }); return; }
    if (Z.vorschau || !Z.gewaehlt) return;
    if (e.key === "Escape") { waehlen(null); return; }
    var m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!m) return;
    e.preventDefault();
    var s = e.shiftKey ? 10 : 1, p = posVon(Z.gewaehlt);
    if (Z.achse === "x") m[1] = 0; if (Z.achse === "y") m[0] = 0;
    senden({ typ: "pos", pfad: Z.gewaehlt, seite: seiteVon(Z.gewaehlt), x: p.x + m[0] * s, y: p.y + m[1] * s });
  }, true);

  addEventListener("scroll", function () { if (Z.gewaehlt) zeichnen(); }, { passive: true });
  addEventListener("resize", function () { zeichnen(); });

  // ---------- Nach jedem Anwenden (Seitenwechsel oder neue Daten) ----------
  var letzteAnsicht = null;
  window.__bkNachAnwenden = function () {
    setTimeout(function () {
      if (window.__view !== letzteAnsicht) { letzteAnsicht = window.__view; Z.gewaehlt = null; senden({ typ: "ansicht", ansicht: window.__view, titel: document.title, pfad: location.pathname }); }
      var el = Z.gewaehlt && elVon(Z.gewaehlt);
      if (Z.gewaehlt && !el) Z.gewaehlt = null;
      senden({ typ: "ordnung", liste: ordnung() });
      zeichnen();
      if (el) senden({ typ: "auswahl", info: info(el), still: true });
    }, 0);
  };

  // ---------- Nachrichten von der Verwaltung ----------
  addEventListener("message", function (e) {
    if (e.origin !== ELTERN || e.source !== window.parent || !e.data || !e.data.bk) return;
    var n = e.data;
    if (n.typ === "modus") { Z.vorschau = !!n.vorschau; if (Z.vorschau) { textFertig(true); hoverBox.style.display = "none"; } zeichnen(); }
    else if (n.typ === "raster") { ["raster", "richtung", "gr", "achse", "geraet"].forEach(function (k) { if (n[k] !== undefined) Z[k] = n[k]; }); zeichnen(); }
    else if (n.typ === "daten") {
      var y = scrollY;
      if (n.auswahl !== undefined) Z.gewaehlt = n.auswahl;
      A.setzen(n.daten);
      scrollTo(0, y);
    }
    else if (n.typ === "waehle" && !n.pfad) { waehlen(null, true); }
    else if (n.typ === "waehle") { var el = elVon(n.pfad); if (el) { waehlen(el); el.scrollIntoView({ block: "center", behavior: "smooth" }); } }
    else if (n.typ === "gehe") { var a = document.createElement("a"); a.href = "#" + n.ansicht; Z.vorschauAlt = Z.vorschau; Z.vorschau = true; document.body.appendChild(a); a.click(); a.remove(); Z.vorschau = Z.vorschauAlt; scrollTo(0, 0); }
    else if (n.typ === "eintraege") { var el2 = elVon(n.pfad); senden({ typ: "eintraege", pfad: n.pfad, liste: el2 && window.__ueEditor ? window.__ueEditor.eintraege(el2) : [] }); }
    else if (n.typ === "korrektur") { if (window.__ueEditor) { window.__ueEditor.setzen(n.schluessel, n.wert); if (/^[kf]/.test(n.pfad || "")) location.reload(); else if (typeof window.route === "function") { var y2 = scrollY; window.route(); scrollTo(0, y2); } } }
  });

  // Start
  function bereit() {
    einhaengen();
    var titel = {};
    try { if (typeof TITLES !== "undefined") titel = TITLES; } catch (x) {}
    letzteAnsicht = window.__view;
    senden({ typ: "bereit", ansicht: window.__view || window.__ANSICHT, sprache: Z.sprache, titel: titel, pfad: location.pathname, ordnung: ordnung() });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bereit); else bereit();
})();
