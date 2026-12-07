// Bickers Verwaltung – Bereich „Shop“ (nur Rolle „admin“; der Server prüft das zusätzlich)
// Anträge zuordnen oder ablehnen, Bestellungen an Odoo (erneut) senden, Kundenkonten verwalten,
// Datenstand der Odoo-Webhooks und Warnungen. Server: /admin/api/shop/… (worker/shop.js)

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const zeit = (t) => (t ? new Date(t).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "–");
const vor = (t) => { if (!t) return "noch nie"; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "gerade eben" : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tagen`; };
const zeilen = (t) => esc(t || "").replace(/\n/g, "<br>");

async function api(pfad, daten) {
  const r = await fetch("/admin/api/shop/" + pfad, { method: daten === undefined ? "GET" : "POST", credentials: "same-origin",
    headers: daten === undefined ? {} : { "Content-Type": "application/json" }, body: daten === undefined ? undefined : JSON.stringify(daten) });
  const j = await r.json().catch(() => ({ fehler: "Keine Verbindung zum Server." }));
  if (!r.ok || j.fehler) throw new Error(j.fehler || "Fehler " + r.status);
  return j;
}
function toast(x) { const e = $("#toast"); e.textContent = x; e.classList.add("zeigen"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("zeigen"), 3200); }

const S = { tab: "antraege", daten: null, filter: "neu" };
const bereich = $("#shopBereich"), knopf = $("#railShop");

// Knopf nur für die Rolle „admin“ zeigen, sobald der Baukasten offen ist
new MutationObserver(pruefen).observe($("#v-baukasten"), { attributes: true, attributeFilter: ["hidden"] });
async function pruefen() {
  if ($("#v-baukasten").hidden) return;
  try { const st = await fetch("/admin/api/status", { credentials: "same-origin" }).then((r) => r.json()); knopf.hidden = !(st.sitzung && st.sitzung.rolle === "admin"); } catch {}
}
pruefen();
knopf.onclick = () => (bereich.hidden ? oeffnen() : schliessen());
$("#shopZu").onclick = schliessen;
function oeffnen() { bereich.hidden = false; knopf.setAttribute("aria-pressed", "true"); laden(); }
function schliessen() {
  bereich.hidden = true; knopf.setAttribute("aria-pressed", "false");
  if (S.vonUebersicht && window.zurUebersicht) { S.vonUebersicht = false; window.zurUebersicht(); }
}
// Aus der Übersicht: direkt einen Bereich öffnen; „Schließen“ führt dann zurück zur Übersicht
window.shopOeffnen = (tab, vonUebersicht) => { S.tab = tab; S.vonUebersicht = !!vonUebersicht; if (tab === "antraege") S.filter = "neu"; oeffnen(); };
bereich.addEventListener("click", (e) => { const t = e.target.closest("[data-tab]"); if (t) { S.tab = t.dataset.tab; zeichnen(); } });
$("#shopNeu").onclick = laden;

async function laden() {
  $("#shopInhalt").innerHTML = '<p class="hinweis">Wird geladen …</p>';
  try { S.daten = await api("uebersicht"); zeichnen(); }
  catch (x) { $("#shopInhalt").innerHTML = `<p class="fehler">${esc(x.message)}</p>`; }
}

function zeichnen() {
  const d = S.daten; if (!d) return;
  const neu = d.antraege.filter((a) => a.status === "neu").length;
  const fehler = d.bestellungen.filter((b) => b.status === "fehler" || b.status === "wiederholen").length;
  $("#shopTabs").innerHTML = [["antraege", "Anträge", neu], ["bestellungen", "Bestellungen", fehler], ["konten", "Konten", 0], ["daten", "Odoo-Anbindung", d.warnungen.length], ["testen", "Shop testen", 0]]
    .map(([k, n, z]) => `<button type="button" data-tab="${k}" aria-pressed="${S.tab === k}">${n}${z ? `<span class="zahl${k === "antraege" ? "" : " warn"}">${z}</span>` : ""}</button>`).join("");
  $("#shopInhalt").innerHTML = { antraege: antraegeHTML, bestellungen: bestellungenHTML, konten: kontenHTML, daten: datenHTML, testen: testenHTML }[S.tab](d);
  if (S.tab === "antraege") antraegeBinden();
  if (S.tab === "bestellungen") bestellungenBinden();
  if (S.tab === "konten") kontenBinden();
  if (S.tab === "testen") testenBinden();
}
function testenBinden() {
  document.querySelectorAll("#shopInhalt [data-test]").forEach((b) => (b.onclick = async () => {
    const an = b.dataset.test === "an";
    if (!an && !confirm("Alle Testdaten entfernen? Auch Testbestellungen sowie Anträge und Konten, die Testkunden zugeordnet sind, werden gelöscht.")) return;
    b.disabled = true;
    try { const r = await api("testdaten", { an }); toast(an ? "Testdaten geladen. Der Shop zeigt sie nach spätestens 30 Sekunden." : "Testdaten entfernt"); laden(); }
    catch (x) { toast(x.message); b.disabled = false; } }));
}

// ---------------------------------------------------------------------------
// Anträge
// ---------------------------------------------------------------------------
const STATUS_A = { neu: ["neu", "warn"], zugeordnet: ["zugeordnet", "ok"], abgelehnt: ["abgelehnt", ""] };
function positionenHTML(b) {
  if (!b) return '<p class="hinweis">Keine Bestellung angehängt.</p>';
  return `<table class="tab"><thead><tr><th>Menge</th><th>Artikel</th><th>Art.-Nr.</th><th>Odoo-ID</th></tr></thead><tbody>${b.positionen.map((p) => `<tr><td class="mono">${p.menge}</td><td>${esc(p.name)}</td><td class="mono">${esc(p.code)}</td><td class="mono">${p.id}</td></tr>`).join("")}</tbody></table>
    <p class="hinweis">Bestellung <span class="mono">${esc(b.id)}</span> · Status: <b>${esc(bestStatus(b))}</b>${b.bestellnummer ? ` · Bestellnummer des Kunden: <span class="mono">${esc(b.bestellnummer)}</span>` : ""}</p>`;
}
function antraegeHTML(d) {
  const L = d.antraege.filter((a) => S.filter === "alle" || a.status === S.filter);
  const fil = ["neu", "zugeordnet", "abgelehnt", "alle"].map((f) => `<button type="button" data-filter="${f}" aria-pressed="${S.filter === f}">${f === "alle" ? "Alle" : f[0].toUpperCase() + f.slice(1)}</button>`).join("");
  return `<div class="seg filter">${fil}</div>
  ${L.length ? L.map((a) => `<article class="antrag" data-antrag="${esc(a.id)}">
    <header><div><b>${esc(a.firma)}</b> <span class="pill ${STATUS_A[a.status][1]}">${STATUS_A[a.status][0]}</span><br><span class="hinweis">${zeit(a.zeit)} · Antrag <span class="mono">${esc(a.id)}</span></span></div>
      <button class="btn ghost mini" type="button" data-loeschen="${esc(a.id)}" title="Antrag mit allen Angaben löschen"><svg class="i"><use href="#i-weg"/></svg></button></header>
    <div class="spalten">
      <dl><dt>Ansprechpartner</dt><dd>${esc(a.ansprechpartner)}</dd><dt>E-Mail</dt><dd><a href="mailto:${esc(a.email)}">${esc(a.email)}</a></dd><dt>Telefon</dt><dd>${esc(a.telefon)}</dd>
        <dt>USt-IdNr.</dt><dd class="mono">${esc(a.ustid || "–")}</dd><dt>Kundennr. (Angabe)</dt><dd class="mono">${esc(a.kundennummer || "–")}</dd>
        <dt>Kundenkonto</dt><dd>${a.kontoGewuenscht ? (a.konto ? "gewünscht" : "gewünscht, " + esc(a.kontoHinweis)) : "nicht gewünscht"}</dd></dl>
      <dl><dt>Rechnungsadresse</dt><dd>${zeilen(a.rechnungsadresse)}</dd><dt>Lieferadresse</dt><dd>${a.lieferadresse ? zeilen(a.lieferadresse) : "wie Rechnungsadresse"}</dd>
        ${a.bemerkung ? `<dt>Bemerkung</dt><dd>${zeilen(a.bemerkung)}</dd>` : ""}</dl>
    </div>
    ${positionenHTML(a.bestellungDaten)}
    ${a.status === "neu" ? `<div class="zuordnen">
      <h4>Odoo-Kunden zuordnen</h4>
      <p class="hinweis">Suche nach Kundennummer (Odoo-Feld „Referenz“) unter den Kontakten mit dem Schlagwort „Webshop“. Gibt es den Kunden noch nicht: in Odoo anlegen, Kundennummer und Schlagwort „Webshop“ setzen, dann hier neu laden.</p>
      <input class="inp" type="search" data-suche value="${esc(a.kundennummer)}" placeholder="Kundennummer oder Firmenname" aria-label="Kunden suchen">
      <div class="treffer" data-treffer></div>
      <label class="zeile"><span><b>Kundenkonto freischalten</b><br><span class="hinweis">${a.konto ? "Der Kunde kann sich danach anmelden und sieht seine Preise." : "Kein Kontoantrag vorhanden."}</span></span><input type="checkbox" data-konto ${a.konto ? "checked" : "disabled"}></label>
      <div class="knoepfe"><button class="btn primary" type="button" data-zuordnen disabled>Zuordnen und freigeben</button><button class="btn" type="button" data-ablehnen-auf>Ablehnen</button></div>
      <div class="ablehnen" hidden><textarea class="inp" data-grund placeholder="Begründung (optional, für den Kunden)"></textarea>
        <label class="zeile"><span>Kunden per E-Mail benachrichtigen${d.mailDienst ? "" : ' <span class="hinweis">(kein E-Mail-Dienst eingerichtet)</span>'}</span><input type="checkbox" data-benachrichtigen ${d.mailDienst ? "" : "disabled"}></label>
        <button class="btn" type="button" data-ablehnen>Antrag und Bestellung verwerfen</button></div>
    </div>` : a.status === "zugeordnet" ? `<p class="ok-zeile">Zugeordnet zu <b class="mono">${esc(a.kunde.ref)}</b> ${esc(a.kunde.name)} am ${zeit(a.entschieden)}${a.kontoAktiviert ? ", Konto freigeschaltet" : ""}.</p>`
    : `<p class="hinweis">Abgelehnt am ${zeit(a.entschieden)}${a.grund ? ": " + esc(a.grund) : ""}. Wird 30 Tage nach der Ablehnung automatisch gelöscht.</p>`}
  </article>`).join("") : '<p class="leer">Keine Anträge in dieser Ansicht.</p>'}`;
}
function kundenTreffer(box, liste, gewaehlt) {
  box.innerHTML = liste.length ? liste.map((k) => `<label class="kunde"><input type="radio" name="${box.dataset.name}" value="${k.id}" ${gewaehlt === k.id ? "checked" : ""}><span class="mono">${esc(k.ref || "ohne Nr.")}</span><span>${esc(k.name)}</span><span class="hinweis">${k.preisliste ? "Preisliste: " + esc(k.preisliste) : "Listenpreise"}</span></label>`).join("")
    : '<p class="hinweis">Kein Webshop-Kunde gefunden.</p>';
}
function sucheBinden(el, onWahl) {
  const inp = $("[data-suche]", el), box = $("[data-treffer]", el);
  box.dataset.name = "k" + Math.random().toString(36).slice(2);
  let t;
  const suchen = async () => {
    try { const L = await api("kunden?q=" + encodeURIComponent(inp.value.trim()));
      const exakt = L.find((k) => (k.ref || "").toLowerCase() === inp.value.trim().toLowerCase());
      kundenTreffer(box, L, exakt ? exakt.id : null); if (exakt) onWahl(exakt.id); else onWahl(null); }
    catch (x) { box.innerHTML = `<p class="fehler">${esc(x.message)}</p>`; }
  };
  inp.oninput = () => { clearTimeout(t); t = setTimeout(suchen, 250); };
  box.onchange = (e) => onWahl(Number(e.target.value));
  suchen();
}
function antraegeBinden() {
  $("#shopInhalt .filter").onclick = (e) => { const b = e.target.closest("[data-filter]"); if (b) { S.filter = b.dataset.filter; zeichnen(); } };
  document.querySelectorAll("#shopInhalt [data-loeschen]").forEach((b) => (b.onclick = async () => {
    if (!confirm("Antrag mit allen Angaben löschen? Eine bereits an Odoo übertragene Bestellung bleibt in Odoo bestehen.")) return;
    try { await api("antrag-loeschen", { antrag: b.dataset.loeschen }); toast("Antrag gelöscht"); laden(); } catch (x) { toast(x.message); } }));
  document.querySelectorAll("#shopInhalt .antrag").forEach((el) => {
    const z = $(".zuordnen", el); if (!z) return;
    let kunde = null; const btn = $("[data-zuordnen]", z);
    sucheBinden(z, (id) => { kunde = id; btn.disabled = !id; });
    btn.onclick = async () => {
      btn.disabled = true;
      try { const r = await api("zuordnen", { antrag: el.dataset.antrag, kunde, kontoAktiv: $("[data-konto]", z).checked });
        toast(r.bestellStatus === "gesendet" ? "Zugeordnet. Die Bestellung ist als Angebot an Odoo übertragen." : `Zugeordnet. Bestellung: ${r.bestellStatus || "–"} (wird automatisch wiederholt).`); laden(); }
      catch (x) { toast(x.message); btn.disabled = false; } };
    $("[data-ablehnen-auf]", z).onclick = () => { const a = $(".ablehnen", z); a.hidden = !a.hidden; };
    $("[data-ablehnen]", z).onclick = async () => {
      if (!confirm("Antrag ablehnen? Die angehängte Bestellung wird verworfen.")) return;
      try { await api("ablehnen", { antrag: el.dataset.antrag, grund: $("[data-grund]", z).value, benachrichtigen: $("[data-benachrichtigen]", z).checked }); toast("Antrag abgelehnt"); laden(); }
      catch (x) { toast(x.message); } };
  });
}

// ---------------------------------------------------------------------------
// Bestellungen
// ---------------------------------------------------------------------------
function bestStatus(b) {
  return { wartet: "wartet auf Zuordnung", gespeichert: "gespeichert, wird gesendet", wiederholen: `Fehler, neuer Versuch ${zeit(b.naechster)} (Versuch ${b.versuche})`, gesendet: "an Odoo übertragen", fehler: "nicht übertragen", verworfen: "verworfen" }[b.status] || b.status;
}
const ODOO_STATE = { draft: "Angebot", sent: "Angebot gesendet", sale: "Auftrag bestätigt", done: "erledigt", cancel: "storniert" };
function bestellungenHTML(d) {
  if (!d.bestellungen.length) return '<p class="leer">Noch keine Bestellungen.</p>';
  return `<table class="tab"><thead><tr><th>Bestellung</th><th>Kunde</th><th>Positionen</th><th>Website</th><th>Odoo</th><th></th></tr></thead><tbody>
  ${d.bestellungen.map((b) => `<tr class="${b.status === "fehler" || b.status === "wiederholen" ? "warnzeile" : ""}">
    <td><span class="mono">${esc(b.id)}</span><br><span class="hinweis">${zeit(b.zeit)}</span></td>
    <td><span class="mono">${esc(b.ref || "–")}</span><br>${esc(b.firma)}</td>
    <td>${b.positionen.map((p) => `${p.menge} × ${esc(p.name)}`).join("<br>")}</td>
    <td><span class="pill ${b.status === "gesendet" ? "ok" : b.status === "verworfen" ? "" : "warn"}">${esc(bestStatus(b))}</span>${b.fehler && b.status !== "gesendet" ? `<br><span class="hinweis">${esc(b.fehler)}</span>` : ""}</td>
    <td>${b.odoo && b.odoo.name ? `<span class="mono">${esc(b.odoo.name)}</span><br><span class="hinweis">${esc(ODOO_STATE[b.odoo.state] || b.odoo.state || "")}</span>` : '<span class="hinweis">noch keine Rückmeldung</span>'}</td>
    <td class="knoepfe">${["fehler", "wiederholen", "gespeichert"].includes(b.status) ? `<button class="btn mini" type="button" data-b="${esc(b.id)}" data-a="senden">Jetzt senden</button>` : ""}
      ${b.status === "gesendet" ? `<button class="btn mini" type="button" data-b="${esc(b.id)}" data-a="erneut-uebertragen" title="Nur nötig, wenn das Angebot in Odoo fehlt. Odoo legt dieselbe Bestell-ID nicht doppelt an.">Nochmals übertragen</button>` : ""}
      ${["fehler", "wiederholen", "gespeichert"].includes(b.status) ? `<button class="btn ghost mini" type="button" data-b="${esc(b.id)}" data-a="verwerfen">Verwerfen</button>` : ""}
      ${b.odoo && b.odoo.test ? `<button class="btn mini" type="button" data-b="${esc(b.id)}" data-a="test-bestaetigt" title="Testmodus: Bestätigung in Odoo nachspielen">Test: bestätigen</button> <button class="btn ghost mini" type="button" data-b="${esc(b.id)}" data-a="test-storniert" title="Testmodus: Stornierung in Odoo nachspielen">Test: stornieren</button>` : ""}</td>
  </tr>`).join("")}</tbody></table>
  <p class="hinweis">Fehlgeschlagene Übertragungen wiederholt die Website automatisch nach 1, 5, 15, 60 Minuten, 3, 12 und 24 Stunden. Danach steht die Bestellung auf „nicht übertragen“.</p>`;
}
function bestellungenBinden() {
  document.querySelectorAll("#shopInhalt [data-b]").forEach((b) => (b.onclick = async () => {
    if (b.dataset.a === "verwerfen" && !confirm("Bestellung verwerfen? Sie wird nicht mehr an Odoo gesendet.")) return;
    b.disabled = true;
    try { const r = await api("bestellung", { bestellung: b.dataset.b, aktion: b.dataset.a }); toast(r.fehler ? "Nicht übertragen: " + r.fehler : r.status === "gesendet" ? (b.dataset.a.startsWith("test-") ? "Erledigt" : "An Odoo übertragen") : "Erledigt"); laden(); }
    catch (x) { toast(x.message); b.disabled = false; } }));
}

// ---------------------------------------------------------------------------
// Konten
// ---------------------------------------------------------------------------
const STATUS_K = { beantragt: ["beantragt", "warn"], aktiv: ["aktiv", "ok"], gesperrt: ["gesperrt", ""] };
function kontenHTML(d) {
  if (!d.konten.length) return '<p class="leer">Noch keine Kundenkonten.</p>';
  return `<table class="tab"><thead><tr><th>Konto</th><th>Odoo-Kunde</th><th>Status</th><th>Letzte Anmeldung</th><th></th></tr></thead><tbody>
  ${d.konten.map((k) => `<tr data-k="${esc(k.id)}">
    <td><b>${esc(k.name)}</b><br>${esc(k.email)}<br><span class="hinweis">${esc(k.firma)}</span></td>
    <td>${k.kunde ? (k.kunde.entfernt ? '<span class="pill warn">nicht mehr Webshop-Kunde</span>' : `<span class="mono">${esc(k.kunde.ref)}</span><br>${esc(k.kunde.name)}`) : '<span class="hinweis">nicht zugeordnet</span>'}</td>
    <td><span class="pill ${STATUS_K[k.status][1]}">${STATUS_K[k.status][0]}</span></td>
    <td class="hinweis">${zeit(k.letzteAnmeldung)}</td>
    <td class="knoepfe">${k.status === "aktiv" ? '<button class="btn mini" type="button" data-a="sperren">Sperren</button>' : k.status === "gesperrt" ? '<button class="btn mini" type="button" data-a="entsperren">Entsperren</button>' : ""}
      ${k.status !== "beantragt" ? '<button class="btn mini" type="button" data-a="zuordnung">Zuordnung ändern</button><button class="btn mini" type="button" data-a="reset">Link „Passwort zurücksetzen“</button>' : '<span class="hinweis">Freischalten über „Anträge“</span>'}
      <button class="btn ghost mini" type="button" data-a="loeschen" title="Konto löschen"><svg class="i"><use href="#i-weg"/></svg></button></td>
  </tr><tr class="unterzeile" data-unter="${esc(k.id)}" hidden><td colspan="5"></td></tr>`).join("")}</tbody></table>`;
}
function kontenBinden() {
  document.querySelectorAll("#shopInhalt [data-k] [data-a]").forEach((b) => (b.onclick = async () => {
    const id = b.closest("[data-k]").dataset.k, a = b.dataset.a, unter = $(`[data-unter="${CSS.escape(id)}"]`), zelle = unter.firstElementChild;
    try {
      if (a === "loeschen") {
        if (!confirm("Konto auf der Website löschen? Anträge und Bestellkopien dieses Kontos werden ebenfalls gelöscht. Aufträge in Odoo bleiben bestehen.")) return;
        await api("konto", { konto: id, aktion: "loeschen" }); toast("Konto gelöscht"); return laden();
      }
      if (a === "reset") {
        const r = await api("konto", { konto: id, aktion: "reset" });
        unter.hidden = false;
        zelle.innerHTML = `<div class="grp"><b>Link zum Zurücksetzen für ${esc(r.email)}</b><p class="hinweis">${r.gueltigStunden} Stunden gültig, nur einmal verwendbar. Bitte selbst per E-Mail an den Kunden schicken.</p>
          <div class="knoepfe"><input class="inp mono" readonly value="${esc(r.link)}"><button class="btn mini" type="button" data-kopie>Kopieren</button></div></div>`;
        $("[data-kopie]", zelle).onclick = () => navigator.clipboard.writeText(r.link).then(() => toast("Link kopiert"));
        return;
      }
      if (a === "zuordnung") {
        unter.hidden = !unter.hidden;
        zelle.innerHTML = `<div class="zuordnen"><input class="inp" type="search" data-suche placeholder="Kundennummer oder Firmenname"><div class="treffer" data-treffer></div><button class="btn primary mini" type="button" data-ok disabled>Zuordnung speichern</button></div>`;
        let kunde = null; const ok = $("[data-ok]", zelle);
        sucheBinden(zelle, (k) => { kunde = k; ok.disabled = !k; });
        ok.onclick = async () => { try { await api("konto", { konto: id, aktion: "zuordnen", kunde }); toast("Zuordnung gespeichert"); laden(); } catch (x) { toast(x.message); } };
        return;
      }
      await api("konto", { konto: id, aktion: a }); toast(a === "sperren" ? "Konto gesperrt, Sitzungen beendet" : "Konto entsperrt"); laden();
    } catch (x) { toast(x.message); }
  }));
}

// ---------------------------------------------------------------------------
// Shop testen (ohne Odoo)
// ---------------------------------------------------------------------------
function testenHTML(d) {
  const test = d.testmodus
    ? `<div class="grp testmodus an"><h3>Testmodus ist an</h3>
      <p>Im Shop stehen die <b>mechanischen Klebepistolen</b> (5) und <b>alle Klebesticks</b> (27) aus Ihrem Sortiment, mit Artikelnummern und Bildern von der Website. Die Preise sind <b>Testpreise</b>. Zum Zuordnen gibt es zwei Testkunden: <span class="mono">TEST-1001</span> (Listenpreise) und <span class="mono">TEST-1002</span> (Preisliste −10 %, Klebestick 040 gelblich Ø 11,3 mm ab 10 Stück 11,00 €).</p>
      <p class="hinweis">Bestellungen von Testkunden gehen nicht an Odoo. Die Website tut so, als hätte Odoo ein Angebot angelegt. Unter „Bestellungen“ können Sie „bestätigt“ oder „storniert“ nachspielen.</p>
      <p><button class="btn" type="button" data-test="aus">Testdaten entfernen</button> <span class="hinweis">löscht Testartikel, Testkunden, Testbestellungen sowie Anträge und Konten, die dazu gehören</span></p></div>`
    : `<div class="grp testmodus"><h3>Testmodus</h3>
      <p>Den Shop ohne Odoo ausprobieren: die mechanischen Klebepistolen und alle Klebesticks aus Ihrem Sortiment (mit Testpreisen), eine Testpreisliste und zwei Testkunden anlegen. Testdaten erscheinen nicht in der Sitemap und werden nicht von Suchmaschinen erfasst.</p>
      <p><button class="btn primary" type="button" data-test="an">Testdaten laden</button></p></div>`;
  return `${test}
  <div class="grp"><h3>So spielen Sie den Ablauf durch</h3>
  <ol class="schritte">
    <li><b>Testdaten laden</b> (oben). Danach den Shop öffnen; ist er noch leer, nach 30 Sekunden neu laden.
      <br><a class="btn mini" href="/de/shop/" target="_blank" rel="noopener">Shop in neuem Tab öffnen</a></li>
    <li><b>Als Gast:</b> Artikel in den Warenkorb legen, „Bestellung anfragen“ ausfüllen und ein Kundenkonto mit Passwort beantragen. Als Kundennummer z. B. <span class="mono">TEST-1002</span> eintragen. Gäste sehen keine Preise.</li>
    <li><b>Hier in /admin:</b> Reiter „Anträge“ → Testkunden auswählen → „Zuordnen und freigeben“. Die Bestellung steht danach unter „Bestellungen“ mit einer TEST-Angebotsnummer.</li>
    <li><b>Als Kunde anmelden</b> (am besten in einem privaten Fenster): Preise ansehen (TEST-1002: −10 %, Klebestick 040 gelblich Ø 11,3 mm ab 10 Stück 11,00 €), direkt bestellen, „Mein Konto“ ansehen.</li>
    <li><b>Status nachspielen:</b> unter „Bestellungen“ auf „Test: bestätigen“ oder „Test: stornieren“ klicken und „Mein Konto“ neu laden.</li>
    <li><b>Konten ausprobieren:</b> unter „Konten“ sperren, entsperren, einen Passwort-Link erzeugen.</li>
    <li>Zum Schluss <b>Testdaten entfernen</b>.</li>
  </ol>
  <p class="hinweis">Solange Odoo nicht angebunden ist, gehen Bestellungen echter Kunden nicht verloren: Sie bleiben gespeichert und stehen unter „Bestellungen“ mit dem Hinweis, dass die Odoo-Angaben fehlen.</p></div>`;
}

// ---------------------------------------------------------------------------
// Daten aus Odoo
// ---------------------------------------------------------------------------
function datenHTML(d) {
  const check = (ok, t, h) => `<li><span class="punkt ${ok ? "" : "warn"}"></span><span><b>${t}</b><br><span class="hinweis">${h}</span></span></li>`;
  return `<div class="grp"><h3>Einrichtung</h3><ul class="checks">
    ${check(d.eingangToken, "Empfang aus Odoo", d.eingangToken ? "Secret ODOO_EINGANG_TOKEN ist gesetzt." : "Secret ODOO_EINGANG_TOKEN fehlt (mind. 24 Zeichen). Ohne es nimmt die Website keine Daten an.")}
    ${check(d.bestellUrl, "Bestellungen an Odoo", d.bestellUrl ? "ODOO_BESTELL_URL und ODOO_BESTELL_SECRET sind gesetzt." : "ODOO_BESTELL_URL oder ODOO_BESTELL_SECRET fehlt. Bestellungen bleiben gespeichert und werden wiederholt.")}
    ${check(d.mailDienst, "E-Mails an Kunden", d.mailDienst ? "E-Mail-Dienst eingerichtet." : "Kein E-Mail-Dienst: Gäste bekommen eine Bestätigungsseite zum Ausdrucken, Passwort-Links verschicken Sie selbst (Konten → Link).")}
  </ul></div>
  <div class="grp"><h3>Warnungen</h3>${d.warnungen.length ? `<ul class="warnliste">${d.warnungen.map((w) => `<li>${esc(w.text)}</li>`).join("")}</ul>` : '<p class="hinweis">Keine Warnungen.</p>'}</div>
  <div class="grp"><h3>Letzte Daten je Bereich</h3>
  <table class="tab"><thead><tr><th>Bereich</th><th>Odoo-Modell</th><th>Zuletzt empfangen</th><th>Datensätze empfangen</th><th>Felder im letzten Webhook</th></tr></thead><tbody>
  ${d.stand.map((s) => `<tr class="${s.zeit ? "" : "warnzeile"}"><td><b>${esc(s.name)}</b></td><td class="mono">${esc(s.modell)}</td><td>${s.zeit ? `${zeit(s.zeit)}<br><span class="hinweis">${vor(s.zeit)}${s.aktion && s.aktion !== "aktualisiert" ? " · " + esc(s.aktion) : ""}</span>` : '<span class="hinweis">noch nie</span>'}</td><td class="mono">${s.anzahl || 0}</td><td class="mono klein">${esc((s.felder || []).join(", "))}</td></tr>`).join("")}
  </tbody></table>
  <p class="hinweis">Aktuell sichtbar: ${d.zahlen.artikel} Artikel, ${d.zahlen.kunden} Webshop-Kunden, ${d.zahlen.preislisten} Preislisten mit ${d.zahlen.preisregeln} Regeln. Odoo wiederholt fehlgeschlagene Webhooks nicht. Fehlt etwas: in Odoo die Datensätze in der Listenansicht markieren → Aktion → „Website: … senden“ (siehe SHOP.md, „Abgleich“).</p></div>`;
}
