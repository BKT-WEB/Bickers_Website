// Bickers Website – Änderungen aus dem Baukasten (/admin) auf die Seite anwenden.
//
// Der Worker schreibt den veröffentlichten Stand (bzw. im Editor den Entwurf) als window.__ANPASSUNGEN in den <head>.
// Dieses Skript läuft vor dem Übersetzer: Es ändert die deutschen Texte, fügt Bausteine ein, blendet aus und
// verschiebt. Danach übersetzt /uebersetzung/client.js wie gewohnt alles, was auf der Seite steht.
//
// Aufbau von __ANPASSUNGEN.seiten[ansicht] (ansicht „*“ = Kopf- und Fußbereich auf allen Seiten):
//   texte:     { pfad: "deutscher Text (HTML)" }
//   attr:      { pfad: { src, alt, href } }
//   versteckt: [ pfad, … ]
//   pos:       { desktop|tablet|mobil: { pfad: { x, y } } }   (Verschiebung in Pixeln, ohne das Layout zu ändern)
//   bloecke:   [ { id, typ, html } ]                           (neue Abschnitte, deutsch)
//   ordnung:   [ "a/0", "b:xyz", … ]                           (Reihenfolge der Abschnitte)
// Pfade: "a/…" im Inhaltsbereich #app, "k/…" im Kopf, "f/…" im Fuß, "b:<id>/…" in einem eingefügten Baustein.
(function () {
  "use strict";
  var daten = window.__ANPASSUNGEN || { seiten: {} };
  var BEARBEITEN = !!window.__BEARBEITEN;
  var MEDIEN = { desktop: "(min-width:1025px)", tablet: "(min-width:641px) and (max-width:1024px)", mobil: "(max-width:640px)" };
  var original = new WeakMap(); // Element → ursprüngliches innerHTML (für Kopf/Fuß, die nicht neu gezeichnet werden)
  var stil = null;

  function ansicht() { return window.__view || window.__ANSICHT || "start"; }
  function seite(a) { return (daten.seiten && daten.seiten[a]) || {}; }
  function anker() {
    return { a: document.getElementById("app"), k: document.querySelector("header.site"), f: document.querySelector("footer.site") };
  }

  // ---------- Pfade ----------
  function kinder(el) { var l = []; for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (!c.hasAttribute("data-bk-neu")) l.push(c); return l; }
  function finden(pfad, wurzeln) {
    var teile = pfad.split("/"), el = null, kopf = teile.shift();
    if (kopf.indexOf("b:") === 0) el = document.querySelector('[data-bk="' + kopf.replace(/"/g, "") + '"]');
    else el = wurzeln[kopf];
    for (var i = 0; el && i < teile.length; i++) el = kinder(el)[+teile[i]] || null;
    return el;
  }
  function allesMarkieren(el, pfad) {
    el.setAttribute("data-bk", pfad);
    var k = kinder(el);
    for (var i = 0; i < k.length; i++) allesMarkieren(k[i], pfad + "/" + i);
  }

  // ---------- Sicherheit: nur harmloses HTML ----------
  function sauber(html) {
    var t = document.createElement("template");
    t.innerHTML = String(html || "");
    var alle = t.content.querySelectorAll("*");
    for (var i = 0; i < alle.length; i++) {
      var e = alle[i];
      if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|BASE|FORM)$/.test(e.tagName)) { e.remove(); continue; }
      for (var j = e.attributes.length - 1; j >= 0; j--) {
        var a = e.attributes[j];
        if (/^on/i.test(a.name) || (/^(href|src|action|formaction|xlink:href)$/i.test(a.name) && /^\s*(javascript|data|vbscript):/i.test(a.value) && !/^\s*data:image\//i.test(a.value))) e.removeAttribute(a.name);
      }
    }
    return t.innerHTML;
  }
  function linkErlaubt(u) { return !/^\s*(javascript|data|vbscript):/i.test(String(u || "")); }

  // ---------- Text setzen (Überschriften mit Wort-Animation beibehalten) ----------
  function textSetzen(el, html) {
    if (!original.has(el)) original.set(el, el.innerHTML);
    var hw = el.querySelectorAll(":scope > span.hw");
    if (hw.length) {
      var d = document.createElement("div"); d.innerHTML = html;
      var woerter = (d.textContent || "").trim().split(/\s+/).filter(Boolean);
      var tropfen = el.querySelector(":scope > .drip");
      el.setAttribute("aria-label", woerter.join(" "));
      el.innerHTML = woerter.map(function (w, i) { var s = document.createElement("span"); s.className = "hw"; s.setAttribute("aria-hidden", "true"); s.style.setProperty("--i", i); s.textContent = w; return s.outerHTML; }).join(" ");
      if (tropfen) { tropfen.style.setProperty("--n", woerter.length); el.appendChild(tropfen); }
      return;
    }
    el.innerHTML = sauber(html);
  }

  // ---------- Anwenden ----------
  var gemerkt = []; // Kopf/Fuß-Elemente, die wir geändert haben
  function anwenden() {
    var w = anker();
    if (!w.a) return;
    var v = ansicht();
    var s = seite(v), g = seite("*");

    // Kopf/Fuß: vorherige Änderungen zurücknehmen (falls sie im Editor rückgängig gemacht wurden)
    gemerkt.forEach(function (x) { if (original.has(x.el)) { x.el.innerHTML = original.get(x.el); original.delete(x.el); } for (var n in x.attr) { if (x.attr[n] == null) x.el.removeAttribute(n); else x.el.setAttribute(n, x.attr[n]); } });
    gemerkt = [];

    // 1) Markieren, solange die Struktur noch unverändert ist
    if (BEARBEITEN) {
      allesMarkieren(w.a, "a"); w.a.removeAttribute("data-bk");
      if (w.k) { allesMarkieren(w.k, "k"); } if (w.f) { allesMarkieren(w.f, "f"); }
    }
    var ziele = {};
    function merken(pfad) { if (ziele[pfad] === undefined) { var el = finden(pfad, w); ziele[pfad] = el; if (el && !BEARBEITEN) el.setAttribute("data-bk", pfad); } return ziele[pfad]; }
    [s, g].forEach(function (x) {
      Object.keys(x.texte || {}).forEach(merken); Object.keys(x.attr || {}).forEach(merken);
      (x.versteckt || []).forEach(merken);
      Object.keys(x.pos || {}).forEach(function (d) { Object.keys(x.pos[d] || {}).forEach(merken); });
    });

    // 2) Bausteine einfügen
    (s.bloecke || []).forEach(function (b) {
      var t = document.createElement("template"); t.innerHTML = sauber(b.html);
      var el = t.content.firstElementChild; if (!el) return;
      el.setAttribute("data-bk", "b:" + b.id);
      el.setAttribute("data-bk-typ", b.typ || "");
      w.a.appendChild(el);
      if (BEARBEITEN) kinder(el).forEach(function (k, i) { allesMarkieren(k, "b:" + b.id + "/" + i); });
    });
    // Pfade innerhalb von Bausteinen erst jetzt auflösen
    [s].forEach(function (x) {
      Object.keys(x.texte || {}).concat(Object.keys(x.attr || {}), x.versteckt || []).forEach(function (p) { if (p.indexOf("b:") === 0 && !ziele[p]) { ziele[p] = undefined; merken(p); } });
      Object.keys(x.pos || {}).forEach(function (d) { Object.keys(x.pos[d] || {}).forEach(function (p) { if (p.indexOf("b:") === 0 && !ziele[p]) { ziele[p] = undefined; merken(p); } }); });
    });

    // 3) Texte und Attribute
    [s, g].forEach(function (x, global) {
      Object.keys(x.texte || {}).forEach(function (p) {
        var el = ziele[p]; if (!el) return;
        if (global) gemerkt.push({ el: el, attr: {} });
        textSetzen(el, x.texte[p]);
      });
      Object.keys(x.attr || {}).forEach(function (p) {
        var el = ziele[p], a = x.attr[p]; if (!el || !a) return;
        var img = el.tagName === "IMG" ? el : el.querySelector("img");
        var link = el.closest ? (el.tagName === "A" ? el : el.querySelector("a")) : null;
        var alt = { };
        if (a.src && img && linkErlaubt(a.src)) { alt.src = { el: img, n: "src", v: img.getAttribute("src") }; img.setAttribute("src", a.src); img.removeAttribute("srcset"); var q = img.parentElement && img.parentElement.tagName === "PICTURE" ? img.parentElement.querySelectorAll("source") : []; for (var i = 0; i < q.length; i++) q[i].remove(); }
        if (a.alt != null && img) { alt.alt = { el: img, n: "alt", v: img.getAttribute("alt") }; img.setAttribute("alt", a.alt); }
        if (a.href && link && linkErlaubt(a.href)) { alt.href = { el: link, n: "href", v: link.getAttribute("href") }; link.setAttribute("href", a.href); }
        if (global) Object.keys(alt).forEach(function (k) { var r = {}; r[alt[k].n] = alt[k].v; gemerkt.push({ el: alt[k].el, attr: r }); });
      });
    });

    // 4) Reihenfolge der Abschnitte
    if (s.ordnung && s.ordnung.length) {
      var liste = kinder(w.a).concat([].slice.call(w.a.querySelectorAll(":scope > [data-bk-neu]")));
      var schluessel = function (el, i) { var b = el.getAttribute("data-bk"); return b && b.indexOf("b:") === 0 ? b : "a/" + i; };
      var mitIndex = kinder(w.a).map(function (el, i) { return { el: el, k: schluessel(el, i), i: i }; });
      mitIndex.sort(function (x, y) {
        var a = s.ordnung.indexOf(x.k), b = s.ordnung.indexOf(y.k);
        if (a < 0) a = s.ordnung.length + x.i; if (b < 0) b = s.ordnung.length + y.i;
        return a - b;
      });
      mitIndex.forEach(function (x) { w.a.appendChild(x.el); });
      void liste;
    }

    // 5) Ausblenden und Verschieben per Stylesheet
    var css = "";
    var sel = function (p) { return '[data-bk="' + p.replace(/["\\]/g, "") + '"]'; };
    [s, g].forEach(function (x) {
      (x.versteckt || []).forEach(function (p) {
        css += BEARBEITEN ? sel(p) + "{opacity:.28!important;outline:2px dashed #B25E00!important;outline-offset:-2px}" : sel(p) + "{display:none!important}";
      });
      Object.keys(MEDIEN).forEach(function (d) {
        var pos = (x.pos || {})[d] || {}, r = "";
        Object.keys(pos).forEach(function (p) { var o = pos[p]; if (o && (o.x || o.y)) r += sel(p) + "{translate:" + (+o.x || 0) + "px " + (+o.y || 0) + "px;position:relative;z-index:2}"; });
        if (r) css += "@media " + MEDIEN[d] + "{" + r + "}";
      });
    });
    if (!stil) { stil = document.createElement("style"); stil.id = "bk-anpassungen"; (document.head || document.documentElement).appendChild(stil); }
    stil.textContent = css;

    if (BEARBEITEN && window.__bkNachAnwenden) window.__bkNachAnwenden();
  }

  // Bei jedem Seitenwechsel (#app wird neu gezeichnet) anwenden – vor dem Übersetzer, dessen Beobachter später entsteht
  var beobachter = new MutationObserver(function (eintraege) {
    var neu = false;
    for (var i = 0; i < eintraege.length; i++) {
      var e = eintraege[i];
      if (e.target.id === "app" && e.type === "childList") {
        for (var j = 0; j < e.addedNodes.length; j++) { var n = e.addedNodes[j]; if (n.nodeType === 1 && !(n.getAttribute("data-bk") || "").startsWith("b:") && !n.hasAttribute("data-bk-ok")) { neu = true; break; } }
      }
      if (neu) break;
    }
    if (!neu) return;
    anwenden();
    // Eigene Umstellungen nicht erneut auslösen
    beobachter.takeRecords();
  });
  beobachter.observe(document.documentElement, { childList: true, subtree: true });

  // Für den Editor: neue Daten übernehmen und Seite neu zeichnen
  window.__bkAnpassungen = {
    daten: function () { return daten; },
    setzen: function (neu) {
      daten = neu || { seiten: {} };
      if (typeof window.route === "function") window.route(); else anwenden();
    },
    anwenden: anwenden,
  };
})();
