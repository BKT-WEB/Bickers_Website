// Bickers Website – Verwaltung unter /admin: Anmeldung mit Zwei-Faktor (TOTP), Zugänge, Baukasten-Daten
//
// • Ersteinrichtung: Gibt es noch kein Konto, schickt /admin einen einmaligen Link an info@bickers.de.
// • Anmeldung: E-Mail + Passwort, danach 6-stelliger Code aus einer Authenticator-App (oder Notfall-Code).
// • Sitzung: Cookie „bk_admin“ (HttpOnly, Secure, SameSite=Strict), 8 Stunden.
// • Baukasten: Entwurf speichern, veröffentlichen (Versionen), Übersetzungskorrekturen.
// Alle Daten liegen im Durable Object „AdminSpeicher“ (eine Instanz, stark konsistent).
// Veröffentlichte Anpassungen werden nach KV gespiegelt („anpassungen:live“), von dort liest die Website.

import { DurableObject } from "cloudflare:workers";
import { EmailMessage } from "cloudflare:email";

const COOKIE = "bk_admin";
const SITZUNG_MS = 8 * 60 * 60 * 1000;
const ZWISCHENSCHRITT_MS = 15 * 60 * 1000; // Zeit für den Code nach dem Passwort
const EINRICHTUNG_MS = 60 * 60 * 1000;
const EINLADUNG_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FEHLVERSUCHE = 5;
const SPERRE_MS = 15 * 60 * 1000;
const EINRICHTUNG_AN = "info@bickers.de";
const ABSENDER = "website@formular.bickers.de";
const ROLLEN = ["admin", "redaktion"];

// ---------------------------------------------------------------------------
// Krypto-Helfer
// ---------------------------------------------------------------------------

const enc = new TextEncoder();
const zufall = (n) => crypto.getRandomValues(new Uint8Array(n));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function sha256(text) { return hex(await crypto.subtle.digest("SHA-256", enc.encode(text))); }
function gleich(a, b) { if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

async function passwortHash(passwort, salzHex) {
  const salz = salzHex ? Uint8Array.from(salzHex.match(/../g).map((h) => parseInt(h, 16))) : zufall(16);
  const schluessel = await crypto.subtle.importKey("raw", enc.encode(passwort), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salz, iterations: 100000, hash: "SHA-256" }, schluessel, 256);
  return { hash: hex(bits), salz: hex(salz) };
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32(bytes) { let bits = 0, wert = 0, aus = ""; for (const b of bytes) { wert = (wert << 8) | b; bits += 8; while (bits >= 5) { aus += B32[(wert >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) aus += B32[(wert << (5 - bits)) & 31]; return aus; }
function base32Bytes(s) { let bits = 0, wert = 0; const aus = []; for (const c of s.replace(/[\s=]/g, "").toUpperCase()) { const i = B32.indexOf(c); if (i < 0) continue; wert = (wert << 5) | i; bits += 5; if (bits >= 8) { aus.push((wert >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(aus); }
async function totp(geheim, zaehler) {
  const key = await crypto.subtle.importKey("raw", base32Bytes(geheim), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const buf = new ArrayBuffer(8); new DataView(buf).setUint32(4, zaehler);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
  const o = h[19] & 15;
  const zahl = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(zahl % 1000000).padStart(6, "0");
}
async function totpPruefen(geheim, code, zuletzt) {
  code = String(code || "").replace(/\D/g, "");
  if (code.length !== 6) return null;
  const jetzt = Math.floor(Date.now() / 30000);
  for (const d of [0, -1, 1]) {
    const z = jetzt + d;
    if (zuletzt && z <= zuletzt) continue; // jeder Code nur einmal
    if (gleich(await totp(geheim, z), code)) return z;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Durable Object: alle Verwaltungsdaten
// ---------------------------------------------------------------------------

export class AdminSpeicher extends DurableObject {
  async g(k, s) { const v = await this.ctx.storage.get(k); return v === undefined ? s : v; }
  async p(k, v) { await this.ctx.storage.put(k, v); }

  async eingerichtet() { return Object.keys(await this.g("nutzer", {})).length > 0; }

  // ---- Fehlversuche (je E-Mail bzw. Adresse)
  async gesperrt(schluessel) { const v = (await this.g("versuche", {}))[schluessel]; return v && v.bis > Date.now() ? Math.ceil((v.bis - Date.now()) / 60000) : 0; }
  async fehlversuch(schluessel) {
    const alle = await this.g("versuche", {}); const v = alle[schluessel] || { n: 0, bis: 0 };
    if (v.bis && v.bis < Date.now()) { v.n = 0; v.bis = 0; }
    v.n++; if (v.n >= MAX_FEHLVERSUCHE) { v.bis = Date.now() + SPERRE_MS; v.n = 0; }
    alle[schluessel] = v; await this.p("versuche", alle);
  }
  async erfolg(schluessel) { const alle = await this.g("versuche", {}); delete alle[schluessel]; await this.p("versuche", alle); }

  // ---- Ersteinrichtung
  async einrichtungStarten() {
    if (await this.eingerichtet()) return { fehler: "Die Verwaltung ist bereits eingerichtet." };
    const alt = await this.g("einrichtung", null);
    if (alt && alt.gesendet > Date.now() - 5 * 60 * 1000) return { fehler: "Der Link wurde gerade verschickt. Bitte in ein paar Minuten erneut versuchen." };
    const token = b64url(zufall(24));
    await this.p("einrichtung", { hash: await sha256(token), bis: Date.now() + EINRICHTUNG_MS, gesendet: Date.now() });
    return { token };
  }
  async einrichtungZuruecksetzen() { await this.ctx.storage.delete("einrichtung"); }
  async einrichtungKonto(token, name, email, passwort) {
    if (await this.eingerichtet()) return { fehler: "Die Verwaltung ist bereits eingerichtet." };
    const e = await this.g("einrichtung", null);
    if (!e || e.bis < Date.now() || !gleich(e.hash, await sha256(String(token || "")))) return { fehler: "Der Einrichtungslink ist ungültig oder abgelaufen." };
    const r = await this.nutzerAnlegen(name, email, passwort, "admin");
    if (r.fehler) return r;
    await this.ctx.storage.delete("einrichtung");
    return { ...r, sitzung: await this.sitzungNeu(r.email, "2fa-einrichten") };
  }

  async nutzerAnlegen(name, email, passwort, rolle) {
    email = String(email || "").trim().toLowerCase(); name = String(name || "").trim().slice(0, 80);
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return { fehler: "Bitte eine gültige E-Mail-Adresse angeben." };
    if (!name) return { fehler: "Bitte einen Namen angeben." };
    if (String(passwort || "").length < 12) return { fehler: "Das Passwort muss mindestens 12 Zeichen lang sein." };
    if (!ROLLEN.includes(rolle)) rolle = "redaktion";
    const nutzer = await this.g("nutzer", {});
    if (nutzer[email]) return { fehler: "Für diese E-Mail-Adresse gibt es schon einen Zugang." };
    const { hash, salz } = await passwortHash(passwort);
    const geheim = base32(zufall(20));
    nutzer[email] = { name, email, rolle, hash, salz, geheim, totpAktiv: false, notfall: [], erstellt: Date.now(), totpZuletzt: 0 };
    await this.p("nutzer", nutzer);
    return { email, geheim, otpauth: otpauth(email, geheim) };
  }

  // ---- Sitzungen: phase „voll“, „2fa“ (Code fehlt noch) oder „2fa-einrichten“
  async sitzungNeu(email, phase) {
    const token = b64url(zufall(32)); const s = await this.g("sitzungen", {});
    for (const [k, v] of Object.entries(s)) if (v.bis < Date.now()) delete s[k];
    s[await sha256(token)] = { email, phase, bis: Date.now() + (phase === "voll" ? SITZUNG_MS : ZWISCHENSCHRITT_MS) };
    await this.p("sitzungen", s); return token;
  }
  async sitzung(token) {
    if (!token) return null;
    const s = await this.g("sitzungen", {}); const v = s[await sha256(token)];
    if (!v || v.bis < Date.now()) return null;
    const n = (await this.g("nutzer", {}))[v.email]; if (!n) return null;
    return { email: n.email, name: n.name, rolle: n.rolle, phase: v.phase, bis: v.bis };
  }
  async sitzungEnde(token) { const s = await this.g("sitzungen", {}); delete s[await sha256(token || "")]; await this.p("sitzungen", s); }
  async sitzungHoch(token) { const s = await this.g("sitzungen", {}); const h = await sha256(token); s[h].phase = "voll"; s[h].bis = Date.now() + SITZUNG_MS; await this.p("sitzungen", s); }

  async anmelden(email, passwort) {
    email = String(email || "").trim().toLowerCase();
    const min = await this.gesperrt("mail:" + email); if (min) return { fehler: `Zu viele Fehlversuche. Bitte in ${min} Minuten erneut versuchen.` };
    const n = (await this.g("nutzer", {}))[email];
    const pruef = await passwortHash(String(passwort || ""), n ? n.salz : "00000000000000000000000000000000");
    if (!n || !gleich(pruef.hash, n.hash)) { await this.fehlversuch("mail:" + email); return { fehler: "E-Mail oder Passwort ist falsch." }; }
    const phase = n.totpAktiv ? "2fa" : "2fa-einrichten";
    return { sitzung: await this.sitzungNeu(email, phase), phase, otpauth: n.totpAktiv ? undefined : otpauth(email, n.geheim), geheim: n.totpAktiv ? undefined : n.geheim };
  }

  async zweiterFaktor(token, code) {
    const s = await this.sitzung(token); if (!s || s.phase === "voll") return { fehler: "Bitte zuerst mit E-Mail und Passwort anmelden." };
    const min = await this.gesperrt("mail:" + s.email); if (min) return { fehler: `Zu viele Fehlversuche. Bitte in ${min} Minuten erneut versuchen.` };
    const nutzer = await this.g("nutzer", {}); const n = nutzer[s.email];
    let ok = await totpPruefen(n.geheim, code, n.totpZuletzt);
    let notfallGenutzt = false;
    if (!ok && s.phase === "2fa") { // Notfall-Code
      const h = await sha256(String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
      const i = n.notfall.indexOf(h); if (i >= 0) { n.notfall.splice(i, 1); ok = n.totpZuletzt; notfallGenutzt = true; }
    }
    if (!ok) { await this.fehlversuch("mail:" + s.email); return { fehler: "Der Code stimmt nicht. Bitte den aktuellen Code aus der App eingeben." }; }
    await this.erfolg("mail:" + s.email);
    let notfallCodes;
    if (s.phase === "2fa-einrichten") {
      n.totpAktiv = true;
      notfallCodes = Array.from({ length: 10 }, () => base32(zufall(5)).slice(0, 8).replace(/(.{4})/, "$1-"));
      n.notfall = await Promise.all(notfallCodes.map((c) => sha256(c.replace("-", ""))));
    }
    n.totpZuletzt = notfallGenutzt ? n.totpZuletzt : ok;
    await this.p("nutzer", nutzer);
    await this.sitzungHoch(token);
    return { ok: true, notfallCodes, restNotfall: n.notfall.length };
  }

  // ---- Zugänge
  async zugaenge() { return Object.values(await this.g("nutzer", {})).map((n) => ({ name: n.name, email: n.email, rolle: n.rolle, totpAktiv: n.totpAktiv, erstellt: n.erstellt })); }
  async einladen(name, email, rolle) {
    email = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return { fehler: "Bitte eine gültige E-Mail-Adresse angeben." };
    if ((await this.g("nutzer", {}))[email]) return { fehler: "Für diese E-Mail-Adresse gibt es schon einen Zugang." };
    const token = b64url(zufall(24)); const e = await this.g("einladungen", {});
    e[await sha256(token)] = { name: String(name || "").trim(), email, rolle: ROLLEN.includes(rolle) ? rolle : "redaktion", bis: Date.now() + EINLADUNG_MS };
    await this.p("einladungen", e); return { token };
  }
  async einladungInfo(token) { const v = (await this.g("einladungen", {}))[await sha256(String(token || ""))]; return v && v.bis > Date.now() ? { name: v.name, email: v.email } : null; }
  async einladungAnnehmen(token, passwort) {
    const e = await this.g("einladungen", {}); const h = await sha256(String(token || "")); const v = e[h];
    if (!v || v.bis < Date.now()) return { fehler: "Die Einladung ist ungültig oder abgelaufen." };
    const r = await this.nutzerAnlegen(v.name, v.email, passwort, v.rolle); if (r.fehler) return r;
    delete e[h]; await this.p("einladungen", e);
    return { ...r, sitzung: await this.sitzungNeu(r.email, "2fa-einrichten") };
  }
  async zugangEntfernen(email, vonEmail) {
    const nutzer = await this.g("nutzer", {}); email = String(email || "").toLowerCase();
    if (email === vonEmail) return { fehler: "Den eigenen Zugang bitte nicht selbst entfernen." };
    if (!nutzer[email]) return { fehler: "Zugang nicht gefunden." };
    delete nutzer[email]; await this.p("nutzer", nutzer);
    const s = await this.g("sitzungen", {}); for (const [k, v] of Object.entries(s)) if (v.email === email) delete s[k]; await this.p("sitzungen", s);
    return { ok: true };
  }
  async zweiFaktorZuruecksetzen(email) {
    const nutzer = await this.g("nutzer", {}); const n = nutzer[String(email || "").toLowerCase()]; if (!n) return { fehler: "Zugang nicht gefunden." };
    n.geheim = base32(zufall(20)); n.totpAktiv = false; n.notfall = []; n.totpZuletzt = 0; await this.p("nutzer", nutzer); return { ok: true };
  }
  async passwortAendern(email, alt, neu) {
    const nutzer = await this.g("nutzer", {}); const n = nutzer[email];
    if (!gleich((await passwortHash(String(alt || ""), n.salz)).hash, n.hash)) return { fehler: "Das bisherige Passwort stimmt nicht." };
    if (String(neu || "").length < 12) return { fehler: "Das neue Passwort muss mindestens 12 Zeichen lang sein." };
    Object.assign(n, await passwortHash(neu)); await this.p("nutzer", nutzer); return { ok: true };
  }

  // ---- Baukasten: Entwurf, Veröffentlichen, Versionen
  async entwurf() { return (await this.g("entwurf", null)) || (await this.g("live", null)) || { daten: leereAnpassungen(), version: 0 }; }
  async entwurfSpeichern(daten, basisVersion, von) {
    const akt = await this.entwurf();
    if (basisVersion != null && akt.version !== basisVersion) return { fehler: "Jemand anderes hat inzwischen gespeichert. Bitte die Seite neu laden.", konflikt: true };
    const neu = { daten, version: akt.version + 1, von, zeit: Date.now() };
    await this.p("entwurf", neu); return { ok: true, version: neu.version };
  }
  async veroeffentlichen(von) {
    const e = await this.entwurf(); const versionen = await this.g("versionen", []);
    const nr = (versionen[0]?.nr || 0) + 1;
    const live = { daten: e.daten, version: e.version, nr, von, zeit: Date.now() };
    versionen.unshift({ nr, von, zeit: live.zeit, daten: e.daten }); versionen.length = Math.min(versionen.length, 20);
    await this.p("live", live); await this.p("versionen", versionen);
    await this.env.UEBERSETZUNG.put("anpassungen:live", JSON.stringify(e.daten));
    return { ok: true, nr };
  }
  async versionen() { return (await this.g("versionen", [])).map((v) => ({ nr: v.nr, von: v.von, zeit: v.zeit })); }
  async versionLaden(nr, von) {
    const v = (await this.g("versionen", [])).find((x) => x.nr === Number(nr)); if (!v) return { fehler: "Version nicht gefunden." };
    const akt = await this.entwurf(); await this.p("entwurf", { daten: v.daten, version: akt.version + 1, von, zeit: Date.now() });
    return { ok: true };
  }
  async live() { return (await this.g("live", null))?.daten || null; }
  async liveInfo() { const l = await this.g("live", null); return l ? { version: l.version, nr: l.nr, zeit: l.zeit, von: l.von } : { version: 0 }; }
  async verwerfen(von) {
    const l = await this.g("live", null); const akt = await this.entwurf(); const version = akt.version + 1;
    await this.p("entwurf", { daten: l ? l.daten : leereAnpassungen(), version, von, zeit: Date.now() });
    if (l) { l.version = version; await this.p("live", l); }
    return { ok: true, version };
  }
}

export function leereAnpassungen() { return { seiten: {}, korrekturen: { en: {}, es: {}, fr: {} } }; }
function otpauth(email, geheim) { return `otpauth://totp/${encodeURIComponent("Bickers Website:" + email)}?secret=${geheim}&issuer=${encodeURIComponent("Bickers Website")}&algorithm=SHA1&digits=6&period=30`; }

// ---------------------------------------------------------------------------
// HTTP: /admin und /admin/api/…
// ---------------------------------------------------------------------------

const speicher = (env) => env.ADMIN.get(env.ADMIN.idFromName("verwaltung"));
const cookieLesen = (request) => { const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)bk_admin=([^;]+)/); return m ? m[1] : null; };
const cookieSetzen = (token, ms) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.floor(ms / 1000)}`;
const cookieLoeschen = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
function json(obj, status = 200, kopf = {}) { return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...kopf } }); }

/** Angemeldete, vollständige Sitzung (nach 2FA) oder null */
export async function adminSitzung(request, env) {
  if (!env.ADMIN) return null;
  const s = await speicher(env).sitzung(cookieLesen(request));
  return s && s.phase === "voll" ? s : null;
}
export async function anpassungenEntwurf(env) { return (await speicher(env).entwurf()).daten; }

export async function adminRoute(request, env, ctx) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/admin")) return null;
  if (!env.ADMIN) return new Response("Verwaltung nicht eingerichtet (Durable Object ADMIN fehlt).", { status: 500 });

  if (!url.pathname.startsWith("/admin/api/")) {
    // Oberfläche (statische Dateien in /admin/); nie in Suchmaschinen
    if (url.pathname === "/admin") return Response.redirect(url.origin + "/admin/", 301);
    const r = await env.ASSETS.fetch(request);
    const k = new Headers(r.headers); k.set("X-Robots-Tag", "noindex, nofollow"); k.set("Cache-Control", "no-store");
    k.set("Content-Security-Policy", "frame-ancestors 'self'"); k.set("X-Frame-Options", "SAMEORIGIN");
    return new Response(r.body, { status: r.status, headers: k });
  }

  // Nur Anfragen von der eigenen Seite
  const origin = request.headers.get("Origin");
  if (request.method !== "GET" && (!origin || origin !== url.origin)) return json({ fehler: "Nicht erlaubt." }, 403);

  const ds = speicher(env);
  const pfad = url.pathname.slice("/admin/api/".length);
  const daten = request.method === "GET" ? {} : await request.json().catch(() => ({}));
  const token = cookieLesen(request);
  const ip = request.headers.get("CF-Connecting-IP") || "?";

  try {
    // ---- ohne Anmeldung
    if (pfad === "status") {
      const s = await ds.sitzung(token);
      return json({ eingerichtet: await ds.eingerichtet(), sitzung: s ? { name: s.name, email: s.email, rolle: s.rolle, phase: s.phase } : null });
    }
    if (pfad === "einrichtung/start") {
      const r = await ds.einrichtungStarten(); if (r.fehler) return json(r, 400);
      const link = `${url.origin}/admin/#einrichten=${r.token}`;
      try {
        await mailSenden(env, EINRICHTUNG_AN, "Bickers Website: Verwaltung einrichten",
          `Hallo,\n\nfür die Verwaltung der Bickers Website wurde die Ersteinrichtung angefordert.\n\nMit diesem Link legen Sie das erste Administratorkonto an (gültig 1 Stunde):\n${link}\n\nWenn Sie das nicht angefordert haben, ignorieren Sie diese E-Mail einfach.\n`);
      } catch (e) {
        console.error("Einrichtungslink nicht versendet:", e && e.stack ? e.stack : e);
        await ds.einrichtungZuruecksetzen();
        return json({ fehler: "Die E-Mail konnte nicht gesendet werden. Ist info@bickers.de in Cloudflare Email Routing als Zieladresse bestätigt? (" + String((e && e.message) || e).slice(0, 120) + ")" }, 502);
      }
      return json({ ok: true, an: EINRICHTUNG_AN.replace(/^(.).*@/, "$1…@") });
    }
    if (pfad === "einrichtung/konto") {
      const r = await ds.einrichtungKonto(daten.token, daten.name, daten.email, daten.passwort); if (r.fehler) return json(r, 400);
      return json({ ok: true, otpauth: r.otpauth, geheim: r.geheim }, 200, { "Set-Cookie": cookieSetzen(r.sitzung, ZWISCHENSCHRITT_MS) });
    }
    if (pfad === "anmelden") {
      const min = await ds.gesperrt("ip:" + ip); if (min) return json({ fehler: `Zu viele Fehlversuche. Bitte in ${min} Minuten erneut versuchen.` }, 429);
      const r = await ds.anmelden(daten.email, daten.passwort);
      if (r.fehler) { await ds.fehlversuch("ip:" + ip); return json(r, 401); }
      return json({ ok: true, phase: r.phase, otpauth: r.otpauth, geheim: r.geheim }, 200, { "Set-Cookie": cookieSetzen(r.sitzung, ZWISCHENSCHRITT_MS) });
    }
    if (pfad === "zweiter-faktor") {
      const r = await ds.zweiterFaktor(token, daten.code); if (r.fehler) return json(r, 401);
      return json(r, 200, { "Set-Cookie": cookieSetzen(token, SITZUNG_MS) });
    }
    if (pfad === "einladung") { const r = await ds.einladungInfo(url.searchParams.get("token")); return r ? json(r) : json({ fehler: "Die Einladung ist ungültig oder abgelaufen." }, 404); }
    if (pfad === "einladung/annehmen") {
      const r = await ds.einladungAnnehmen(daten.token, daten.passwort); if (r.fehler) return json(r, 400);
      return json({ ok: true, otpauth: r.otpauth, geheim: r.geheim }, 200, { "Set-Cookie": cookieSetzen(r.sitzung, ZWISCHENSCHRITT_MS) });
    }
    if (pfad === "abmelden") { await ds.sitzungEnde(token); return json({ ok: true }, 200, { "Set-Cookie": cookieLoeschen() }); }

    // ---- ab hier nur mit vollständiger Anmeldung
    const s = await ds.sitzung(token);
    if (!s || s.phase !== "voll") return json({ fehler: "Bitte anmelden." }, 401);
    const admin = s.rolle === "admin";

    if (pfad === "entwurf" && request.method === "GET") return json({ ...(await ds.entwurf()), live: await ds.liveInfo(), ich: { name: s.name, email: s.email, rolle: s.rolle } });
    if (pfad === "verwerfen") return json(await ds.verwerfen(s.name));
    if (pfad === "entwurf" && request.method === "PUT") {
      if (JSON.stringify(daten.daten || {}).length > 900000) return json({ fehler: "Zu viele Änderungen auf einmal." }, 413);
      const r = await ds.entwurfSpeichern(daten.daten, daten.version, s.name); return json(r, r.fehler ? 409 : 200);
    }
    if (pfad === "veroeffentlichen") return json(await ds.veroeffentlichen(s.name));
    if (pfad === "versionen") return json(await ds.versionen());
    if (pfad === "version-laden") { const r = await ds.versionLaden(daten.nr, s.name); return json(r, r.fehler ? 404 : 200); }
    if (pfad === "woerterbuch") {
      const sprache = url.searchParams.get("sprache");
      if (!["en", "es", "fr"].includes(sprache)) return json({ fehler: "Unbekannte Sprache." }, 400);
      return json((await env.UEBERSETZUNG.get(`woerterbuch:${sprache}`, { type: "json" })) || {});
    }
    if (pfad === "passwort") { const r = await ds.passwortAendern(s.email, daten.alt, daten.neu); return json(r, r.fehler ? 400 : 200); }

    if (pfad === "zugaenge") return json(await ds.zugaenge());
    if (!admin) return json({ fehler: "Nur für Administratoren." }, 403);
    if (pfad === "einladen") { const r = await ds.einladen(daten.name, daten.email, daten.rolle); return r.fehler ? json(r, 400) : json({ link: `${url.origin}/admin/#einladung=${r.token}` }); }
    if (pfad === "zugang-entfernen") { const r = await ds.zugangEntfernen(daten.email, s.email); return json(r, r.fehler ? 400 : 200); }
    if (pfad === "2fa-zuruecksetzen") { const r = await ds.zweiFaktorZuruecksetzen(daten.email); return json(r, r.fehler ? 400 : 200); }
    return json({ fehler: "Unbekannte Anfrage." }, 404);
  } catch (e) {
    console.error("Admin-Fehler:", e && e.stack ? e.stack : e);
    return json({ fehler: "Interner Fehler. Bitte später erneut versuchen." }, 500);
  }
}

async function mailSenden(env, an, betreff, text) {
  const b64 = (s) => btoa(String.fromCharCode(...enc.encode(s)));
  const roh = [
    `From: Bickers Website <${ABSENDER}>`, `To: <${an}>`, `Subject: =?UTF-8?B?${b64(betreff)}?=`,
    `Date: ${new Date().toUTCString()}`, `Message-ID: <${crypto.randomUUID()}@formular.bickers.de>`,
    "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "",
    b64(text.replace(/\r?\n/g, "\r\n")).replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
  if (env.ADMIN_TESTMAIL) { console.log("TESTMAIL an", an, "\n", text); return; } // nur lokal
  await env.FORMULAR.send(new EmailMessage(ABSENDER, an, roh));
}
