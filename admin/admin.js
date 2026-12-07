// Bickers Baukasten – Verwaltungsoberfläche unter /admin
// Anmeldung (Passwort + Authenticator-Code), Ersteinrichtung und der Baukasten selbst. Genau ein Zugang.
// Die Website wird in einem iframe mit ?bearbeiten=1 geladen; dort läuft /admin/bruecke.js.

import { BAUSTEINE, KATEGORIEN } from "/admin/bausteine.js";
import { ADRESSEN } from "/uebersetzung/adressen.js";
import { escXml, unescXml } from "/uebersetzung/kern.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const SPR = [["de", "Deutsch"], ["en", "English"], ["es", "Español"], ["fr", "Français"]];
const SN = Object.fromEntries(SPR);
const BREITE = { desktop: 1280, tablet: 820, mobil: 390 };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------
async function api(pfad, daten, methode) {
  const r = await fetch("/admin/api/" + pfad, {
    method: methode || (daten === undefined ? "GET" : "POST"),
    headers: daten === undefined ? {} : { "Content-Type": "application/json" },
    body: daten === undefined ? undefined : JSON.stringify(daten),
    credentials: "same-origin",
  });
  const j = await r.json().catch(() => ({ fehler: "Keine Verbindung zum Server." }));
  if (!r.ok || j.fehler) { const e = new Error(j.fehler || "Fehler " + r.status); e.status = r.status; e.daten = j; throw e; }
  return j;
}
function toast(x) { const e = $("#toast"); e.textContent = x; e.classList.add("zeigen"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("zeigen"), 2600); }

// ---------------------------------------------------------------------------
// Ansichten: Anmeldung & Einrichtung
// ---------------------------------------------------------------------------
function zeige(id) { $$("body > [id^='v-']").forEach((v) => (v.hidden = v.id !== "v-" + id)); const f = $("#v-" + id + " input"); if (f) setTimeout(() => f.focus(), 30); }
const hashWert = (k) => { const m = location.hash.match(new RegExp("[#&]" + k + "=([^&]+)")); return m ? decodeURIComponent(m[1]) : null; };
let konto = { modus: null, token: null };

async function start() {
  const einrichten = hashWert("einrichten");
  if (einrichten) {
    konto = { modus: "einrichtung", token: einrichten };
    $("#kontoTitel").textContent = "Zugang anlegen"; zeige("konto"); return;
  }
  let st;
  try { st = await api("status"); } catch (x) { $("#v-laden").textContent = x.message; return; }
  if (!st.eingerichtet) return zeige("start");
  if (st.sitzung && st.sitzung.phase === "voll") return uebersicht();
  if (st.sitzung && st.sitzung.phase === "2fa") return zeige("code");
  zeige("anmeldung");
}

$("#startKnopf").onclick = async () => {
  $("#startFehler").textContent = "";
  try { await api("einrichtung/start", {}); $("#startKnopf").disabled = true; $("#v-start p").textContent = "Der Link ist unterwegs an die hinterlegte Firmenadresse. Bitte das Postfach öffnen und dem Link folgen (1 Stunde gültig)."; }
  catch (x) { $("#startFehler").textContent = x.message; }
};

$("#startCodeKnopf").onclick = async () => {
  $("#startFehler").textContent = "";
  try {
    const r = await api("einrichtung/code", { code: $("#startCode").value });
    $("#startCode").value = "";
    konto = { modus: "einrichtung", token: r.token };
    $("#kontoTitel").textContent = "Zugang anlegen"; zeige("konto");
  } catch (x) { $("#startFehler").textContent = x.message; }
};

$("#kontoForm").onsubmit = async (e) => {
  e.preventDefault(); $("#kontoFehler").textContent = "";
  if ($("#kPw").value !== $("#kPw2").value) return ($("#kontoFehler").textContent = "Die Passwörter stimmen nicht überein.");
  try {
    const r = await api("einrichtung/konto", { token: konto.token, name: $("#kName").value, passwort: $("#kPw").value });
    history.replaceState(null, "", "/admin/");
    zweiFaktorEinrichten(r);
  } catch (x) { $("#kontoFehler").textContent = x.message; }
};

$("#loginForm").onsubmit = async (e) => {
  e.preventDefault(); $("#loginFehler").textContent = "";
  try {
    const r = await api("anmelden", { passwort: $("#lPw").value });
    $("#lPw").value = "";
    if (r.phase === "2fa-einrichten") zweiFaktorEinrichten(r); else zeige("code");
  } catch (x) { $("#loginFehler").textContent = x.message; }
};

$("#codeForm").onsubmit = async (e) => {
  e.preventDefault(); $("#codeFehler").textContent = "";
  try {
    const r = await api("zweiter-faktor", { code: $("#codeFeld").value });
    $("#codeFeld").value = "";
    if (r.restNotfall !== undefined && r.restNotfall < 3) toast(`Hinweis: nur noch ${r.restNotfall} Notfall-Codes übrig.`);
    uebersicht();
  } catch (x) {
    if (x.status === 401 && /zuerst/.test(x.message)) return zeige("anmeldung");
    $("#codeFehler").textContent = x.message;
  }
};

function zweiFaktorEinrichten(r) {
  const qr = qrcode(0, "M"); qr.addData(r.otpauth); qr.make();
  $("#qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  $("#geheim").textContent = r.geheim.replace(/(.{4})/g, "$1 ").trim();
  zeige("2fa");
}
$("#zweiForm").onsubmit = async (e) => {
  e.preventDefault(); $("#zweiFehler").textContent = "";
  try {
    const r = await api("zweiter-faktor", { code: $("#zweiCode").value });
    $("#notfallCodes").innerHTML = (r.notfallCodes || []).map((c) => `<span>${esc(c)}</span>`).join("");
    zeige("notfall");
  } catch (x) { $("#zweiFehler").textContent = x.message; }
};
$("#codesKopieren").onclick = () => { navigator.clipboard.writeText($$("#notfallCodes span").map((s) => s.textContent).join("\n")).then(() => toast("Codes kopiert")); };
$("#codesDrucken").onclick = () => print();
$("#zumBaukasten").onclick = () => { $("#notfallCodes").innerHTML = ""; uebersicht(); }; // Codes danach nirgends mehr im Browser

// ---------------------------------------------------------------------------
// Baukasten: Zustand
// ---------------------------------------------------------------------------
const S = {
  daten: null, version: 0, live: { version: 0 }, ich: null,
  sprache: "de", geraet: "desktop", vorschau: false, ansicht: "start", titel: {}, ordnung: [],
  auswahl: null, eintraege: null, raster: false, richtung: "beide", gr: 16, achse: "frei",
  zurueck: [], vor: [], speichern: null, speichertGerade: false, bereit: false,
};
try { Object.assign(S, JSON.parse(localStorage.getItem("bk-editor") || "{}") || {}); } catch {}
const merkeEinstellungen = () => { try { localStorage.setItem("bk-editor", JSON.stringify({ geraet: S.geraet, raster: S.raster, richtung: S.richtung, gr: S.gr, achse: S.achse })); } catch {} };

const frame = $("#seite");
const anFrame = (n) => frame.contentWindow && frame.contentWindow.postMessage({ bk: 1, ...n }, location.origin);
const seiteDaten = (seite) => { const d = S.daten.seiten[seite] || (S.daten.seiten[seite] = {}); return d; };
const leer = (o) => !o || (Array.isArray(o) ? !o.length : !Object.keys(o).length);
function aufraeumen() {
  for (const [k, s] of Object.entries(S.daten.seiten)) {
    for (const f of ["texte", "attr"]) if (leer(s[f])) delete s[f];
    if (s.pos) { for (const g of Object.keys(s.pos)) if (leer(s.pos[g])) delete s.pos[g]; if (leer(s.pos)) delete s.pos; }
    for (const f of ["versteckt", "bloecke", "ordnung"]) if (leer(s[f])) delete s[f];
    if (leer(s)) delete S.daten.seiten[k];
  }
  for (const l of ["en", "es", "fr"]) S.daten.korrekturen[l] = S.daten.korrekturen[l] || {};
}

function aendern(fn, auswahl) {
  S.zurueck.push(JSON.stringify(S.daten)); if (S.zurueck.length > 150) S.zurueck.shift(); S.vor = [];
  fn(S.daten); aufraeumen();
  datenSenden(auswahl); speichernPlanen(); knoepfe();
}
function datenSenden(auswahl) { anFrame({ typ: "daten", daten: { seiten: S.daten.seiten }, auswahl }); }
function rueckgaengig(vor) {
  const von = vor ? S.vor : S.zurueck, nach = vor ? S.zurueck : S.vor;
  if (!von.length) return;
  nach.push(JSON.stringify(S.daten)); S.daten = JSON.parse(von.pop());
  datenSenden(); speichernPlanen(); knoepfe();
  if (S.sprache !== "de") frameLaden(); // Übersetzungen neu laden
}
$("#undo").onclick = () => rueckgaengig(false);
$("#redo").onclick = () => rueckgaengig(true);
addEventListener("keydown", (e) => {
  if ($("#v-baukasten").hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); rueckgaengig(e.key.toLowerCase() === "y" || e.shiftKey); }
});

function speichernPlanen() {
  $("#speicherStatus").textContent = "Wird gespeichert …";
  clearTimeout(S.speichern); S.speichern = setTimeout(speichernJetzt, 900);
}
async function speichernJetzt() {
  clearTimeout(S.speichern); S.speichern = null;
  if (S.speichertGerade) { S.speichern = setTimeout(speichernJetzt, 400); return; }
  S.speichertGerade = true;
  try {
    const r = await api("entwurf", { daten: S.daten, version: S.version }, "PUT");
    S.version = r.version; $("#speicherStatus").textContent = "Entwurf gespeichert";
  } catch (x) {
    $("#speicherStatus").textContent = "Nicht gespeichert";
    if (x.status === 401) { toast("Sitzung abgelaufen. Bitte neu anmelden."); zeige("anmeldung"); }
    else toast(x.message);
  } finally { S.speichertGerade = false; knoepfe(); }
}
function knoepfe() {
  $("#undo").disabled = !S.zurueck.length; $("#redo").disabled = !S.vor.length;
  const offen = S.version !== S.live.version || !!S.speichern;
  $("#publish").disabled = !offen;
  $("#publishText").textContent = offen ? "Veröffentlichen" : "Veröffentlicht";
  $("#entwurfInfo").textContent = offen ? "Es gibt Änderungen, die noch nicht live sind. Sie werden automatisch als Entwurf gespeichert." : "Der Entwurf entspricht der Live-Version.";
}
$("#publish").onclick = async () => {
  if (S.speichern || S.speichertGerade) await speichernJetzt();
  if (!confirm("Alle Änderungen jetzt auf der Website veröffentlichen? Übersetzungen für neue Texte entstehen beim ersten Aufruf automatisch.")) return;
  try { const r = await api("veroeffentlichen", {}); S.live = { version: S.version, nr: r.nr }; knoepfe(); toast(`Veröffentlicht (Version ${r.nr}). Live in spätestens einer Minute.`); versionenLaden(); }
  catch (x) { toast(x.message); }
};

// ---------------------------------------------------------------------------
// Übersicht: Was möchten Sie tun? (Shop-Kacheln nur für die Rolle „admin“)
// ---------------------------------------------------------------------------
async function uebersicht() {
  let st;
  try { st = await api("status"); } catch (x) { toast(x.message); return; }
  if (!st.sitzung || st.sitzung.phase !== "voll") return zeige("anmeldung");
  if (st.sitzung.rolle !== "admin") return baukastenStarten(); // ohne Shop-Rechte gibt es nur den Baukasten
  $$("#v-auswahl [data-nur-admin]").forEach((k) => (k.hidden = false));
  zeige("auswahl");
  try { // Zahlen an den Kacheln
    const d = await api("shop/uebersicht");
    const neu = d.antraege.filter((a) => a.status === "neu").length;
    const fehler = d.bestellungen.filter((b) => b.status === "fehler" || b.status === "wiederholen").length;
    const setze = (id, text) => { const e = $(id); e.hidden = !text; e.textContent = text || ""; };
    setze("#awNeu", [neu ? `${neu} neu` : "", fehler ? `${fehler} nicht übertragen` : ""].filter(Boolean).join(" · "));
    setze("#awTest", d.testmodus ? "Testdaten geladen" : "");
    setze("#awWarn", d.warnungen.length ? `${d.warnungen.length} Hinweis${d.warnungen.length === 1 ? "" : "e"}` : "");
  } catch {}
}
let baukastenGeladen = false;
async function zuBaukasten() { if (baukastenGeladen) { zeige("baukasten"); return; } await baukastenStarten(); baukastenGeladen = true; }
$$("#v-auswahl [data-ziel]").forEach((k) => (k.onclick = async () => {
  const ziel = k.dataset.ziel;
  await zuBaukasten();
  if (ziel !== "baukasten" && window.shopOeffnen) window.shopOeffnen(ziel, true);
}));
window.zurUebersicht = async () => { if (S.speichern) await speichernJetzt().catch(() => {}); uebersicht(); };
$("#zurUebersicht").onclick = () => window.zurUebersicht();
$("#awAbmelden").onclick = async () => { if (S.speichern) await speichernJetzt().catch(() => {}); await api("abmelden", {}).catch(() => {}); location.replace("/admin/"); };

// ---------------------------------------------------------------------------
// Baukasten: Start, iframe, Geräte, Sprache
// ---------------------------------------------------------------------------
async function baukastenStarten() {
  let e;
  try { e = await api("entwurf"); } catch (x) { if (x.status === 401) return zeige("anmeldung"); toast(x.message); return; }
  S.daten = e.daten || { seiten: {}, korrekturen: {} }; S.daten.seiten = S.daten.seiten || {}; S.daten.korrekturen = S.daten.korrekturen || {}; aufraeumen();
  S.version = e.version; S.live = e.live || { version: 0 }; S.ich = e.ich;
  const bis = new Date(S.ich.bis).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  $("#kontoName").textContent = S.ich.name; $("#kontoMail").textContent = `2FA aktiv · automatische Abmeldung um ${bis} Uhr`;
  // Nach 4 Stunden: Entwurf sichern und zur Anmeldung
  clearTimeout(S.ablauf); clearTimeout(S.warnung);
  const rest = S.ich.bis - Date.now();
  S.warnung = setTimeout(() => toast("In 5 Minuten werden Sie automatisch abgemeldet. Änderungen sind gespeichert."), Math.max(0, rest - 5 * 60000));
  S.ablauf = setTimeout(async () => { if (S.speichern) await speichernJetzt().catch(() => {}); zeige("anmeldung"); toast("Sie wurden nach 4 Stunden automatisch abgemeldet."); }, Math.max(0, rest));
  zeige("baukasten");
  geraetSetzen(S.geraet); rasterUi(); knoepfe(); spracheUi(); frameLaden();
}
function adresse(ansicht, sprache) { const a = (ADRESSEN[ansicht] || {})[sprache]; return `/${sprache}/${a ? a + "/" : ""}`; }
function frameLaden() {
  $("#laedt").hidden = false; S.bereit = false;
  frame.src = adresse(S.ansicht, S.sprache) + "?bearbeiten=1";
}
function geraetSetzen(g) {
  S.geraet = g; merkeEinstellungen();
  $$("#geraete button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.g === g)));
  groesse(); rasterSenden();
}
$$("#geraete button").forEach((b) => (b.onclick = () => geraetSetzen(b.dataset.g)));
function groesse() {
  const st = $("#stage"), w = BREITE[S.geraet];
  const frei = st.clientWidth - 48, hoch = st.clientHeight - 40;
  const m = Math.min(1, frei / w);
  frame.style.width = w + "px"; frame.style.height = hoch / m + "px"; frame.style.transform = `scale(${m})`;
  $("#frame").style.width = w * m + "px"; $("#frame").style.height = hoch + "px";
}
addEventListener("resize", groesse);
new ResizeObserver(groesse).observe($("#stage"));

function spracheUi() {
  $("#spracheName").textContent = SN[S.sprache];
  $("#sprachMenue").innerHTML = SPR.map(([k, n]) => `<button type="button" data-l="${k}" aria-current="${k === S.sprache}"><span class="code">${k.toUpperCase()}</span>${n}<span class="rest">${k === "de" ? "Quelle" : Object.keys(S.daten.korrekturen[k] || {}).length + " korrigiert"}</span></button>`).join("");
  $("#seiteUrl").textContent = adresse(S.ansicht, S.sprache);
  $("#sprachListe").innerHTML = SPR.map(([k, n]) => `<button type="button" class="sprache" data-l="${k}" aria-current="${k === S.sprache}"><span class="code">${k.toUpperCase()}</span><span><b>${n}</b><br><span class="hinweis">${k === "de" ? "Quelle, hier Texte ändern" : "automatisch (DeepL) · " + Object.keys(S.daten.korrekturen[k] || {}).length + " korrigiert"}</span></span></button>`).join("");
  $("#korrekturListe").innerHTML = S.sprache === "de" ? '<li class="hinweis">Sprache oben umschalten, um Korrekturen zu sehen.</li>' :
    (Object.entries(S.daten.korrekturen[S.sprache] || {}).map(([k, v]) => `<li><span>${esc(anzeige(v)).slice(0, 120)}</span><button class="btn mini" type="button" data-weg="${esc(k)}" title="Korrektur entfernen (wieder automatische Übersetzung)">×</button></li>`).join("") || '<li class="hinweis">Noch keine Korrekturen in dieser Sprache.</li>');
}
$("#spracheKnopf").onclick = (e) => { e.stopPropagation(); const m = $("#sprachMenue"); m.hidden = !m.hidden; $("#spracheKnopf").setAttribute("aria-expanded", String(!m.hidden)); };
document.addEventListener("click", (e) => {
  if (!e.target.closest("#sprachMenue")) $("#sprachMenue").hidden = true;
  if (!e.target.closest("#seitenMenue") && !e.target.closest("#seiteKnopf")) $("#seitenMenue").hidden = true;
  const l = e.target.closest("[data-l]");
  if (l && (l.closest("#sprachMenue") || l.closest("#sprachListe"))) { S.sprache = l.dataset.l; $("#sprachMenue").hidden = true; spracheUi(); auswahlLeeren(); frameLaden(); toast(`Sie bearbeiten jetzt: ${SN[S.sprache]}`); }
  const w = e.target.closest("[data-weg]");
  if (w) { const k = w.dataset.weg; aendern((d) => { delete d.korrekturen[S.sprache][k]; }); spracheUi(); frameLaden(); }
});

$("#vorschau").onclick = () => {
  S.vorschau = !S.vorschau; $("#vorschau").setAttribute("aria-pressed", String(S.vorschau));
  $("#vorschau span").textContent = S.vorschau ? "Bearbeiten" : "Vorschau";
  anFrame({ typ: "modus", vorschau: S.vorschau }); if (S.vorschau) auswahlLeeren();
};

// ---------------------------------------------------------------------------
// Nachrichten aus der Website-Vorschau
// ---------------------------------------------------------------------------
addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data || !e.data.bk) return;
  const n = e.data;
  if (n.typ === "bereit") {
    S.bereit = true; $("#laedt").hidden = true;
    if (n.titel && Object.keys(n.titel).length) S.titel = n.titel;
    if (n.ordnung) S.ordnung = n.ordnung;
    ansichtGewechselt(n.ansicht);
    anFrame({ typ: "modus", vorschau: S.vorschau }); rasterSenden();
  } else if (n.typ === "ansicht") { ansichtGewechselt(n.ansicht); auswahlLeeren(true); }
  else if (n.typ === "ordnung") S.ordnung = n.liste;
  else if (n.typ === "auswahl") { S.auswahl = n.info; if (!n.still) S.eintraege = null; inspektor(); if (n.info && S.sprache !== "de" && n.info.istText && !n.still) eintraegeHolen(); }
  else if (n.typ === "text") {
    if (n.html === n.vorher) return;
    aendern((d) => { const s = d.seiten[n.seite] || (d.seiten[n.seite] = {}); (s.texte || (s.texte = {}))[n.pfad] = n.html; }, n.pfad);
  } else if (n.typ === "pos") posSetzen(n.pfad, n.seite, n.x, n.y);
  else if (n.typ === "aktion") aktion(n.a, n.pfad, n.info);
  else if (n.typ === "eintraege") { if (S.auswahl && n.pfad === S.auswahl.pfad) { S.eintraege = n.liste; inspektor(); } }
  else if (n.typ === "taste") rueckgaengig(n.k === "redo");
});
function ansichtGewechselt(a) {
  if (!a) return;
  S.ansicht = a;
  $("#seiteName").textContent = seitenName(a);
  $("#seiteUrl").textContent = adresse(a, S.sprache);
  seitenListe();
}
function seitenName(a) {
  const t = S.titel[a];
  if (t) return t.replace(/\s*\|.*$/, "").replace(/^Bickers Klebetechnik$/, "Startseite");
  if (a === "start") return "Startseite";
  const d = (ADRESSEN[a] || {}).de || a; const teil = d.split("/").pop();
  return teil.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// Bearbeiten: Positionen, Abschnitte, Bausteine
// ---------------------------------------------------------------------------
function posSetzen(pfad, seite, x, y) {
  aendern((d) => {
    const s = d.seiten[seite] || (d.seiten[seite] = {}); const pos = s.pos || (s.pos = {}); const g = pos[S.geraet] || (pos[S.geraet] = {});
    if (x || y) g[pfad] = { x: Math.round(x), y: Math.round(y) }; else delete g[pfad];
  }, pfad);
}
function ordnungAendern(fn) {
  aendern((d) => { const s = seiteDaten(S.ansicht); s.ordnung = fn([...S.ordnung]); S.ordnung = s.ordnung; void d; }, S.auswahl && S.auswahl.pfad);
}
function aktion(a, pfad, info) {
  const seite = info ? info.seite : S.ansicht;
  if (a === "hoch" || a === "runter") {
    const k = info.abschnitt, i = S.ordnung.indexOf(k), j = i + (a === "hoch" ? -1 : 1);
    if (i < 0 || j < 0 || j >= S.ordnung.length) return toast(a === "hoch" ? "Schon ganz oben." : "Schon ganz unten.");
    ordnungAendern((o) => { [o[i], o[j]] = [o[j], o[i]]; return o; });
  } else if (a === "aus") {
    aendern((d) => { const s = d.seiten[seite] || (d.seiten[seite] = {}); const v = s.versteckt || (s.versteckt = []); const i = v.indexOf(pfad); if (i >= 0) v.splice(i, 1); else v.push(pfad); }, pfad);
    toast(info.versteckt ? "Wieder eingeblendet" : "Ausgeblendet (auf der Website unsichtbar, hier blass)");
  } else if (a === "zuruecksetzen") posSetzen(pfad, seite, 0, 0);
  else if (a === "plus") bibliothek(info.abschnitt);
  else if (a === "loeschen") {
    if (!confirm("Diesen Baustein löschen?")) return;
    const id = pfad.slice(2);
    aendern((d) => {
      const s = seiteDaten(S.ansicht); s.bloecke = (s.bloecke || []).filter((b) => b.id !== id);
      if (s.ordnung) s.ordnung = s.ordnung.filter((k) => k !== pfad);
      for (const f of ["texte", "attr"]) for (const k of Object.keys(s[f] || {})) if (k === pfad || k.startsWith(pfad + "/")) delete s[f][k];
      for (const g of Object.values(s.pos || {})) for (const k of Object.keys(g)) if (k === pfad || k.startsWith(pfad + "/")) delete g[k];
      if (s.versteckt) s.versteckt = s.versteckt.filter((k) => !(k === pfad || k.startsWith(pfad + "/")));
      void d;
    }, null);
    auswahlLeeren();
  } else if (a === "duplizieren") {
    const id = pfad.slice(2), neu = neueId();
    aendern((d) => {
      const s = seiteDaten(S.ansicht); const b = (s.bloecke || []).find((x) => x.id === id); if (!b) return;
      s.bloecke.push({ ...b, id: neu });
      const umbenennen = (k) => "b:" + neu + k.slice(pfad.length);
      for (const f of ["texte", "attr"]) for (const [k, v] of Object.entries(s[f] || {})) if (k === pfad || k.startsWith(pfad + "/")) s[f][umbenennen(k)] = JSON.parse(JSON.stringify(v));
      for (const g of Object.values(s.pos || {})) for (const [k, v] of Object.entries(g)) if (k === pfad || k.startsWith(pfad + "/")) g[umbenennen(k)] = { ...v };
      const o = [...S.ordnung]; o.splice(o.indexOf(pfad) + 1, 0, "b:" + neu); s.ordnung = o; S.ordnung = o;
      void d;
    }, "b:" + neu);
  } else if (a === "uebersetzen") { if (S.sprache === "de") return; eintraegeHolen(); }
}
const neueId = () => Math.random().toString(36).slice(2, 8);

// ---------- Bibliothek ----------
let einfuegenNach = null, bibKat = "alle";
function bibliothek(nach) { einfuegenNach = nach === undefined ? (S.auswahl && S.auswahl.abschnitt) || null : nach; $("#bibliothek").hidden = false; $("#bibSuche").value = ""; bibZeichnen(); setTimeout(() => $("#bibSuche").focus(), 30); }
function bibZeichnen() {
  const q = $("#bibSuche").value.trim().toLowerCase();
  $("#bibKats").innerHTML = KATEGORIEN.map(([t, ks]) => `<h3>${esc(t)}</h3>` + ks.map(([k, n]) => `<button type="button" data-kat="${k}" aria-current="${k === bibKat && !q}">${esc(n)}<span>${k === "alle" ? BAUSTEINE.filter((b) => ["einstieg", "produkte", "uebersicht", "kontakt", "news"].includes(b.kat)).length : BAUSTEINE.filter((b) => b.kat === k).length}</span></button>`).join("")).join("");
  const liste = BAUSTEINE.filter((b) => (q ? (b.name + " " + b.info).toLowerCase().includes(q) : bibKat === "alle" ? ["einstieg", "produkte", "uebersicht", "kontakt", "news"].includes(b.kat) : b.kat === bibKat));
  $("#bibListe").innerHTML = liste.map((b) => `<button type="button" class="baustein" data-b="${b.id}"><div class="vb${b.d ? " d" : ""}">${b.v}</div><b>${esc(b.name)}</b><small>${esc(b.info)}</small></button>`).join("") || '<p class="leer-bib">Kein Baustein gefunden.</p>';
}
$("#bibKats").onclick = (e) => { const b = e.target.closest("[data-kat]"); if (b) { bibKat = b.dataset.kat; $("#bibSuche").value = ""; bibZeichnen(); } };
$("#bibSuche").oninput = bibZeichnen;
$("#bibZu").onclick = () => ($("#bibliothek").hidden = true);
$("#bibliothek").onclick = (e) => { if (e.target.id === "bibliothek") $("#bibliothek").hidden = true; };
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#bibliothek").hidden) $("#bibliothek").hidden = true; });
$("#bibListe").onclick = (e) => {
  const k = e.target.closest("[data-b]"); if (!k) return;
  const b = BAUSTEINE.find((x) => x.id === k.dataset.b), id = neueId(), key = "b:" + id;
  aendern(() => {
    const s = seiteDaten(S.ansicht);
    (s.bloecke || (s.bloecke = [])).push({ id, typ: b.id, html: b.html });
    const o = [...S.ordnung]; const i = einfuegenNach ? o.indexOf(einfuegenNach) : -1;
    o.splice(i >= 0 ? i + 1 : o.length, 0, key); s.ordnung = o; S.ordnung = o;
  }, key);
  $("#bibliothek").hidden = true;
  toast(`„${b.name}“ eingefügt. Doppelklick auf einen Text zum Bearbeiten.`);
  setTimeout(() => anFrame({ typ: "waehle", pfad: key }), 250);
};
$("#railPlus").onclick = () => bibliothek();

// ---------------------------------------------------------------------------
// Eigenschaften rechts
// ---------------------------------------------------------------------------
let bilder = null;
async function bilderLaden() { if (!bilder) bilder = await (await fetch("/admin/bilder.json")).json(); return bilder; }
function auswahlLeeren(still) { S.auswahl = null; S.eintraege = null; $("#inspektor").hidden = true; if (!still) anFrame({ typ: "waehle", pfad: "" }); groesse(); }
$("#iZu").onclick = () => auswahlLeeren();

const anzeige = (s) => unescXml(String(s ?? "").replace(/<g(\d+)>/g, "⟨$1⟩").replace(/<\/g(\d+)>/g, "⟨/$1⟩").replace(/<v(\d+)\/>/g, "⟨•$1⟩").replace(/<[zn](\d+)\/>/g, "⟨#$1⟩"));
const zuruck = (t) => escXml(t).replace(/⟨\/(\d+)⟩/g, "</g$1>").replace(/⟨•(\d+)⟩/g, "<v$1/>").replace(/⟨#(\d+)⟩/g, "<z$1/>").replace(/⟨(\d+)⟩/g, "<g$1>");
const marken = (s) => (String(s).match(/<\/?[gvzn]\d+\/?>/g) || []).map((m) => m.replace(/^<n/, "<z")).sort().join(" ");

function inspektor() {
  const i = S.auswahl, box = $("#iInhalt");
  if (!i || S.vorschau) { $("#inspektor").hidden = true; groesse(); return; }
  $("#inspektor").hidden = false;
  $("#iTitel").textContent = i.name;
  const s = S.daten.seiten[i.seite] || {};
  const p = i.pos || { x: 0, y: 0 };
  let h = `<p class="pfad">${esc(i.seite === "*" ? "Alle Seiten (Kopf/Fuß)" : seitenName(S.ansicht))} · ${esc(i.pfad)}</p>`;
  if (S.sprache === "de") {
    if (i.istText) {
      const einfach = i.nurText || !/<(?!br\b)[a-z]/i.test(i.html || "");
      h += `<div class="grp"><h3>Text</h3>` + (einfach
        ? `<textarea class="inp" id="iText" rows="4">${esc(i.nurText ? i.html : (i.html || "").replace(/<br\s*\/?>/gi, "\n"))}</textarea><div class="knoepfe"><button class="btn mini" type="button" id="iTextOk">Übernehmen</button>${(s.texte || {})[i.pfad] != null ? '<button class="btn mini" type="button" id="iTextReset">Originaltext</button>' : ""}</div>`
        : `<p class="hinweis">Dieser Text enthält Links oder Hervorhebungen. Bitte direkt in der Seite bearbeiten (Doppelklick).</p>${(s.texte || {})[i.pfad] != null ? '<button class="btn mini" type="button" id="iTextReset">Originaltext</button>' : ""}`) +
        `<p class="hinweis">Tipp: Doppelklick auf den Text in der Seite. Enter übernimmt, Esc bricht ab. Die anderen Sprachen werden nach dem Veröffentlichen automatisch übersetzt.</p></div>`;
    }
  } else if (i.istText || (S.eintraege && S.eintraege.length)) {
    h += `<div class="grp"><h3>Übersetzung ${S.sprache.toUpperCase()}</h3>`;
    if (!S.eintraege) h += `<p class="hinweis">Wird geladen …</p>`;
    else if (!S.eintraege.length) h += `<p class="hinweis">Für dieses Element gibt es keinen übersetzten Text.</p>`;
    else h += S.eintraege.map((e, n) => {
      const korr = (S.daten.korrekturen[S.sprache] || {})[e.schluessel] != null;
      return `<div class="ue"><div class="de">DE: ${esc(anzeige(e.schluessel))}</div><textarea class="inp" data-ue="${n}">${esc(anzeige(e.wert ?? ""))}</textarea><div class="reihe"><span class="pill ${korr ? "ok" : ""}">${korr ? "geprüft" : "DeepL"}</span><span class="knoepfe">${korr ? `<button class="btn mini" type="button" data-ue-weg="${n}">Automatisch</button>` : ""}<button class="btn mini" type="button" data-ue-ok="${n}">Speichern</button></span></div></div>`;
    }).join("") + `<p class="hinweis">Zeichen wie ⟨1⟩…⟨/1⟩ markieren Links oder Hervorhebungen, ⟨#0⟩ Zahlen. Bitte stehen lassen.</p>`;
    h += `</div>`;
  }
  if (i.link != null && S.sprache === "de") h += `<div class="grp"><h3>Link</h3><input class="inp" id="iLink" value="${esc(((s.attr || {})[i.pfad] || {}).href || i.link)}" placeholder="#kontakt oder https://…"><div class="knoepfe"><button class="btn mini" type="button" id="iLinkOk">Übernehmen</button></div><p class="hinweis">Interne Seiten mit #, z. B. #kontakt, #gluejet.</p></div>`;
  if (i.bild && S.sprache === "de") h += `<div class="grp"><h3>Bild</h3><img class="vorschaubild" src="/${esc(String(i.bild.src || "").replace(/^\//, ""))}" alt=""><div class="field"><label for="iAlt">Bildbeschreibung (für Google und Screenreader)</label><input class="inp" id="iAlt" value="${esc(i.bild.alt)}"></div><button class="btn mini" type="button" id="iAltOk">Beschreibung übernehmen</button><div class="bilder" id="iBilder"><span class="hinweis">Bilder werden geladen …</span></div></div>`;
  h += `<div class="grp"><h3>Position · ${{ desktop: "Desktop", tablet: "Tablet", mobil: "Handy" }[S.geraet]}</h3><div class="zwei"><div class="field"><label for="iX">Seitlich (px)</label><input class="inp mono" id="iX" type="number" value="${p.x}"></div><div class="field"><label for="iY">Hoch/runter (px)</label><input class="inp mono" id="iY" type="number" value="${p.y}"></div></div><div class="knoepfe"><button class="btn mini" type="button" id="iPosNull">Zurücksetzen</button></div><p class="hinweis">Oder in der Seite ziehen. Raster und Richtung unter „Raster“ links.</p></div>`;
  h += `<div class="grp"><h3>Sichtbarkeit</h3><label class="zeile" for="iAus"><span>${i.versteckt ? "Ausgeblendet" : "Sichtbar"} (alle Sprachen und Geräte)</span><input type="checkbox" id="iAus" ${i.versteckt ? "" : "checked"}></label></div>`;
  if (i.abschnitt) h += `<div class="grp"><h3>Abschnitt</h3><div class="knoepfe"><button class="btn mini" type="button" data-akt="hoch"><svg class="i"><use href="#i-hoch"/></svg>Nach oben</button><button class="btn mini" type="button" data-akt="runter"><svg class="i"><use href="#i-runter"/></svg>Nach unten</button><button class="btn mini" type="button" data-akt="plus"><svg class="i"><use href="#i-plus"/></svg>Darunter einfügen</button>${i.baustein && i.istAbschnitt ? '<button class="btn mini" type="button" data-akt="duplizieren"><svg class="i"><use href="#i-kopie"/></svg>Duplizieren</button><button class="btn mini" type="button" data-akt="loeschen"><svg class="i"><use href="#i-weg"/></svg>Löschen</button>' : ""}</div></div>`;
  box.innerHTML = h;
  groesse();

  const ok = (id, fn) => { const b = box.querySelector(id); if (b) b.onclick = fn; };
  ok("#iTextOk", () => {
    const v = $("#iText").value.trim(); const html = i.nurText ? v.replace(/\s+/g, " ") : esc(v).replace(/\n/g, "<br>");
    aendern((d) => { const t = (d.seiten[i.seite] || (d.seiten[i.seite] = {})); (t.texte || (t.texte = {}))[i.pfad] = html; }, i.pfad);
  });
  ok("#iTextReset", () => aendern((d) => { const t = d.seiten[i.seite]; if (t && t.texte) delete t.texte[i.pfad]; }, i.pfad));
  ok("#iLinkOk", () => attrSetzen(i, { href: $("#iLink").value.trim() }));
  ok("#iAltOk", () => attrSetzen(i, { alt: $("#iAlt").value }));
  ok("#iPosNull", () => posSetzen(i.pfad, i.seite, 0, 0));
  const posFeld = () => posSetzen(i.pfad, i.seite, +$("#iX").value || 0, +$("#iY").value || 0);
  if ($("#iX")) { $("#iX").onchange = posFeld; $("#iY").onchange = posFeld; }
  if ($("#iAus")) $("#iAus").onchange = () => aktion("aus", i.pfad, i);
  box.querySelectorAll("[data-akt]").forEach((b) => (b.onclick = () => aktion(b.dataset.akt, i.pfad, i)));
  box.querySelectorAll("[data-ue-ok]").forEach((b) => (b.onclick = () => {
    const e = S.eintraege[+b.dataset.ueOk]; const t = box.querySelector(`[data-ue="${b.dataset.ueOk}"]`).value.trim();
    const wert = zuruck(t);
    if (marken(wert) !== marken(e.schluessel)) return toast("Bitte die Zeichen ⟨…⟩ unverändert lassen (sie markieren Links und Zahlen).");
    aendern((d) => { (d.korrekturen[S.sprache] || (d.korrekturen[S.sprache] = {}))[e.schluessel] = wert; }, i.pfad);
    e.wert = wert; anFrame({ typ: "korrektur", schluessel: e.schluessel, wert, pfad: i.pfad }); spracheUi(); inspektor(); toast("Übersetzung gespeichert (geprüft)");
  }));
  box.querySelectorAll("[data-ue-weg]").forEach((b) => (b.onclick = () => {
    const e = S.eintraege[+b.dataset.ueWeg];
    aendern((d) => { delete d.korrekturen[S.sprache][e.schluessel]; }, i.pfad); spracheUi(); frameLaden(); auswahlLeeren(true);
  }));
  if ($("#iBilder")) bilderLaden().then((l) => {
    const akt = String(i.bild.src || "").replace(/^\//, "");
    $("#iBilder").innerHTML = l.map((b) => `<button type="button" data-bild="${esc(b)}" aria-current="${b === akt}" title="${esc(b.replace("img/", ""))}"><img src="/${esc(b)}" alt="" loading="lazy"></button>`).join("");
    $("#iBilder").onclick = (e) => { const b = e.target.closest("[data-bild]"); if (b) attrSetzen(i, { src: b.dataset.bild }); };
  });
}
function attrSetzen(i, werte) {
  aendern((d) => { const s = d.seiten[i.seite] || (d.seiten[i.seite] = {}); const a = s.attr || (s.attr = {}); a[i.pfad] = { ...(a[i.pfad] || {}), ...werte }; }, i.pfad);
}
function eintraegeHolen() { if (S.auswahl) anFrame({ typ: "eintraege", pfad: S.auswahl.pfad }); }

// ---------------------------------------------------------------------------
// Linke Leiste: Seiten, Raster, Sprachen, Verlauf, Konto
// ---------------------------------------------------------------------------
const DT = { seiten: "Seiten", design: "Raster & Verschieben", sprachen: "Sprachen", verlauf: "Verlauf", konto: "Konto" };
function drawer(d) {
  const dr = $("#drawer");
  if (dr.dataset.zu === "false" && dr.dataset.aktiv === d) return zu();
  dr.dataset.zu = "false"; dr.dataset.aktiv = d; $("#drawerTitel").textContent = DT[d];
  $$("#drawer .inhalt").forEach((x) => (x.hidden = x.dataset.d !== d));
  $$(".rail [data-d]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.d === d)));
  if (d === "verlauf") versionenLaden();
  if (d === "sprachen") spracheUi();
  if (d === "seiten") seitenListe();
  setTimeout(groesse, 20);
}
function zu() { $("#drawer").dataset.zu = "true"; $$(".rail [data-d]").forEach((b) => b.setAttribute("aria-pressed", "false")); setTimeout(groesse, 20); }
$$(".rail [data-d]").forEach((b) => (b.onclick = () => drawer(b.dataset.d)));
$("#drawerZu").onclick = zu;

function seitenListe() {
  const q = ($("#seitenSuche").value || "").trim().toLowerCase();
  const liste = Object.keys(ADRESSEN).filter((a) => !q || seitenName(a).toLowerCase().includes(q) || a.includes(q));
  const html = liste.map((a) => `<li class="${(ADRESSEN[a].de || "").includes("/") ? "unter" : ""}"><button type="button" data-s="${a}" aria-current="${a === S.ansicht}"><svg class="i"><use href="#i-seiten"/></svg>${esc(seitenName(a))}${S.daten && S.daten.seiten[a] ? '<span class="aus">geändert</span>' : ""}</button></li>`).join("");
  $("#seitenListe").innerHTML = html;
  $("#seitenMenue").innerHTML = liste.map((a) => `<button type="button" data-s="${a}" aria-current="${a === S.ansicht}">${esc(seitenName(a))}<span class="rest">${esc(adresse(a, S.sprache))}</span></button>`).join("");
}
$("#seitenSuche").oninput = seitenListe;
const seiteWaehlen = (e) => { const b = e.target.closest("[data-s]"); if (!b) return; $("#seitenMenue").hidden = true; auswahlLeeren(true); anFrame({ typ: "gehe", ansicht: b.dataset.s }); };
$("#seitenListe").onclick = seiteWaehlen;
$("#seitenMenue").onclick = seiteWaehlen;
$("#seiteKnopf").onclick = () => { seitenListe(); const m = $("#seitenMenue"); m.hidden = !m.hidden; };

function rasterUi() {
  $("#rasterAn").checked = S.raster; $("#rasterGr").value = S.gr; $("#rasterWert").textContent = S.gr + " px";
  $$("input[name=richtung]").forEach((r) => (r.checked = r.value === S.richtung));
  $$("input[name=achse]").forEach((r) => (r.checked = r.value === S.achse));
}
function rasterSenden() { anFrame({ typ: "raster", raster: S.raster, richtung: S.richtung, gr: S.gr, achse: S.achse, geraet: S.geraet }); }
$("#rasterAn").onchange = () => { S.raster = $("#rasterAn").checked; merkeEinstellungen(); rasterSenden(); };
$("#rasterGr").oninput = () => { S.gr = +$("#rasterGr").value; $("#rasterWert").textContent = S.gr + " px"; merkeEinstellungen(); rasterSenden(); };
$$("input[name=richtung]").forEach((r) => (r.onchange = () => { S.richtung = r.value; if (!S.raster) { S.raster = true; $("#rasterAn").checked = true; } merkeEinstellungen(); rasterSenden(); }));
$$("input[name=achse]").forEach((r) => (r.onchange = () => { S.achse = r.value; merkeEinstellungen(); rasterSenden(); }));

const zeit = (t) => new Date(t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
async function versionenLaden() {
  try {
    const l = await api("versionen");
    $("#versionListe").innerHTML = l.map((v) => `<li>Version ${v.nr} · ${esc(v.von)}<span class="mono">${zeit(v.zeit)}</span><button class="btn mini" type="button" data-nr="${v.nr}">Laden</button></li>`).join("") || '<li class="hinweis">Noch nichts veröffentlicht.</li>';
  } catch (x) { toast(x.message); }
}
$("#versionListe").onclick = async (e) => {
  const b = e.target.closest("[data-nr]"); if (!b) return;
  if (!confirm(`Version ${b.dataset.nr} als Entwurf laden? Der aktuelle Entwurf wird ersetzt (live ändert sich erst beim Veröffentlichen).`)) return;
  await speichernJetzt();
  try { await api("version-laden", { nr: +b.dataset.nr }); S.zurueck = []; S.vor = []; await baukastenStarten(); toast("Version als Entwurf geladen"); } catch (x) { toast(x.message); }
};
$("#verwerfen").onclick = async () => {
  if (!confirm("Alle unveröffentlichten Änderungen verwerfen?")) return;
  clearTimeout(S.speichern); S.speichern = null;
  try { await api("verwerfen", {}); S.zurueck = []; S.vor = []; await baukastenStarten(); toast("Entwurf verworfen"); } catch (x) { toast(x.message); }
};

$("#pwAendern").onclick = async () => {
  try { await api("passwort", { alt: $("#pwAlt").value, neu: $("#pwNeu").value }); $("#pwAlt").value = $("#pwNeu").value = ""; toast("Passwort geändert"); } catch (x) { toast(x.message); }
};
$("#abmelden").onclick = async () => { if (S.speichern) await speichernJetzt(); await api("abmelden", {}).catch(() => {}); location.replace("/admin/"); };
addEventListener("beforeunload", (e) => { if (S.speichern || S.speichertGerade) { e.preventDefault(); e.returnValue = ""; } });

addEventListener("hashchange", () => { if (hashWert("einrichten")) start(); });
start();
