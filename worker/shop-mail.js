// Bickers Website – E-Mails an Kunden über einen austauschbaren E-Mail-Dienst
//
// Cloudflare (send_email) darf nur an bestätigte Bickers-Adressen senden. E-Mails an Kunden
// (Bestätigung einer Gast-Anfrage, „Passwort vergessen“, Ablehnung) gehen deshalb über einen
// externen Dienst. Ein Anbieter ist bewusst NICHT fest gewählt:
//
//   MAIL_API_KEY   (Secret)  API-Schlüssel des Dienstes. Ohne ihn verschickt die Website keine Kunden-E-Mails.
//   MAIL_ANBIETER  (Text)    "resend", "postmark", "brevo" oder "mailgun"
//   MAIL_ABSENDER  (Text)    Absenderadresse, beim Anbieter verifiziert, z. B. shop@bickers.de
//   MAIL_DOMAIN    (Text)    nur Mailgun: Versanddomain, z. B. mg.bickers.de
//   MAIL_REGION    (Text)    nur Mailgun: "eu" (Standard) oder "us"
//
// Neuer Anbieter: eine Funktion in ANBIETER ergänzen. Sie bekommt (env, { an, betreff, text })
// und wirft bei Fehlern eine Ausnahme.
//
// Ohne Dienst: Gast-Anfragen bekommen eine Bestätigungsseite zum Ausdrucken, und /admin erzeugt
// Links zum Zurücksetzen des Passworts, die Bickers selbst verschickt.

const ANBIETER = {
  async resend(env, m) {
    await senden("https://api.resend.com/emails", { Authorization: `Bearer ${env.MAIL_API_KEY}` },
      { from: env.MAIL_ABSENDER, to: [m.an], subject: m.betreff, text: m.text });
  },
  async postmark(env, m) {
    await senden("https://api.postmarkapp.com/email", { "X-Postmark-Server-Token": env.MAIL_API_KEY },
      { From: env.MAIL_ABSENDER, To: m.an, Subject: m.betreff, TextBody: m.text, MessageStream: "outbound" });
  },
  async brevo(env, m) {
    await senden("https://api.brevo.com/v3/smtp/email", { "api-key": env.MAIL_API_KEY },
      { sender: { email: env.MAIL_ABSENDER, name: "Bickers Klebetechnik" }, to: [{ email: m.an }], subject: m.betreff, textContent: m.text });
  },
  async mailgun(env, m) {
    const basis = env.MAIL_REGION === "us" ? "https://api.mailgun.net" : "https://api.eu.mailgun.net";
    const form = new FormData();
    form.set("from", env.MAIL_ABSENDER); form.set("to", m.an); form.set("subject", m.betreff); form.set("text", m.text);
    const r = await fetch(`${basis}/v3/${encodeURIComponent(env.MAIL_DOMAIN || "")}/messages`, {
      method: "POST", headers: { Authorization: "Basic " + btoa("api:" + env.MAIL_API_KEY) }, body: form,
    });
    if (!r.ok) throw new Error(`Mailgun HTTP ${r.status}`);
  },
  // Nur für den lokalen Test: schreibt die E-Mail ins Protokoll
  async test(env, m) { console.log(`TESTMAIL (Kunde) an ${m.an}: ${m.betreff}\n${m.text}`); },
};

async function senden(url, kopf, daten) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...kopf }, body: JSON.stringify(daten) });
  if (!r.ok) throw new Error(`${new URL(url).host} HTTP ${r.status}`);
}

/** Ist ein E-Mail-Dienst für Kunden-E-Mails eingerichtet? */
export function kundenMailAktiv(env) {
  return !!(env.MAIL_API_KEY && env.MAIL_ABSENDER && ANBIETER[String(env.MAIL_ANBIETER || "").toLowerCase()]);
}

/** E-Mail an einen Kunden. Ergebnis: { gesendet: true } oder { gesendet: false, grund } – wirft nie. */
export async function mailAnKunde(env, { an, betreff, text }) {
  if (!kundenMailAktiv(env)) return { gesendet: false, grund: "kein-dienst" };
  if (!/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(String(an || ""))) return { gesendet: false, grund: "adresse" };
  try {
    await ANBIETER[String(env.MAIL_ANBIETER).toLowerCase()](env, { an, betreff: String(betreff).slice(0, 200), text });
    return { gesendet: true };
  } catch (e) {
    console.error("Kunden-E-Mail nicht versendet:", e && e.message ? e.message : e);
    return { gesendet: false, grund: "fehler" };
  }
}
