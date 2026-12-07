# Bickers – Odoo 18: Bestellung von bickers.de als unbestätigtes Angebot anlegen
#
# Einbau (Details in SHOP.md, Abschnitt „Regel: Bestellung von bickers.de empfangen“):
#   Einstellungen → Technisch → Automatisierungsregeln → Neu
#     Name:            Bestellung von bickers.de
#     Modell:          Unternehmen (res.company)
#     Auslöser:        Bei Webhook
#     Datensatz-Getter (record_getter):  model.env.company
#     Aktion:          Code ausführen → diesen Code einfügen
#   Die angezeigte Webhook-URL in Cloudflare als Secret ODOO_BESTELL_URL hinterlegen.
#   Systemparameter (Einstellungen → Technisch → Systemparameter):
#     bickers.bestell_secret        gleicher Wert wie das Cloudflare-Secret ODOO_BESTELL_SECRET (mind. 24 Zeichen)
#     bickers.bestell_vorlage       Name der E-Mail-Vorlage für die Eingangsbestätigung (Modell Verkaufsauftrag)
#     bickers.bestell_verantwortlich  Login des Benutzers, der die Aktivität bekommt, falls Auftrag/Team niemanden nennen
#
# Erwartetes JSON (von worker/shop.js gesendet):
#   { "geheimnis": "...", "bestell_id": "BK261207-AB2CD", "kundennummer": "10042",
#     "positionen": [{"produkt_id": 12, "menge": 3}], "lieferadresse": "...", "bemerkung": "...",
#     "kunden_bestellnummer": "...", "herkunft": "bickers.de" }
#
# Geprüft am Quelltext von Odoo 18.0 (addons/base_automation):
#   • In „Code ausführen“ stehen u. a. env, model, record, records, log, UserError, Command, json
#     (ir.actions.server._get_eval_context, base_automation/models/ir_actions_server.py)
#     und payload (JSON der Webhook-Anfrage) zur Verfügung.
#   • Die Regel läuft über /web/hook/<uuid> mit auth="public" und sudo: env.user ist der
#     öffentliche Benutzer, Schreibrechte bestehen über sudo. Deshalb wird die Aktivität einem
#     ausdrücklich bestimmten Benutzer zugewiesen.
#   • Antwort an die Website: HTTP 200 {"status": "ok"} bei Erfolg, HTTP 500 {"status": "error"}
#     bei jeder Ausnahme. Rückgabewerte des Codes werden NICHT an die Website gemeldet.
# UNSICHER (beim ersten Test prüfen, siehe SHOP.md „Testlauf“):
#   • safe_eval erlaubt in 18.0 Funktionen/lambda (MAKE_FUNCTION), aber keine Namen wie ValueError;
#     deshalb „except Exception“. Bei einer abweichenden Odoo.sh-Version beim Testlauf prüfen.
#   • Ob die gewählte E-Mail-Vorlage im sudo-Kontext des öffentlichen Benutzers ohne Rechtefehler
#     rendert. Falls nicht: Absender in der Vorlage fest eintragen (z. B. sales@bickers.de).
#   • Ob das Notizfeld (note, HTML) Zeilenumbrüche aus <br> so anzeigt wie gewünscht.

MAX_POSITIONEN = 60
MAX_MENGE = 9999

daten = payload if isinstance(payload, dict) else {}
param = env['ir.config_parameter'].sudo()

# 1. Geheimnis prüfen (Vergleich ohne frühen Abbruch)
soll = (param.get_param('bickers.bestell_secret') or '').strip()
ist = str(daten.get('geheimnis') or '')
if len(soll) < 24:
    raise UserError("bickers.de: Systemparameter bickers.bestell_secret fehlt oder ist zu kurz.")
unterschied = 0 if len(ist) == len(soll) else 1
for a, b in zip(ist.ljust(len(soll)), soll):
    unterschied |= ord(a) ^ ord(b)
if unterschied:
    raise UserError("bickers.de: Geheimnis ungültig.")

# 2. Bestell-ID prüfen (Doppel-Schutz)
bestell_id = str(daten.get('bestell_id') or '').strip()
if not (bestell_id.startswith('BK') and 10 <= len(bestell_id) <= 20 and all(c.isalnum() or c == '-' for c in bestell_id)):
    raise UserError("bickers.de: Bestell-ID fehlt oder ist ungültig.")
vorhanden = env['sale.order'].sudo().search([('client_order_ref', 'like', bestell_id)], limit=1)

if vorhanden:
    # Bereits angelegt (z. B. erneuter Versuch der Website): nichts doppelt anlegen, Erfolg melden
    log("bickers.de: Bestellung %s ist bereits als %s vorhanden, nichts angelegt." % (bestell_id, vorhanden.name), level='info')
else:
    # 3. Kunden nur SUCHEN, nie anlegen: Kundennummer (ref), aktiv, Schlagwort „Webshop“
    ref = str(daten.get('kundennummer') or '').strip()
    schlagwort = env['res.partner.category'].sudo().search([('name', '=ilike', 'Webshop')], limit=1)
    if not ref or not schlagwort:
        raise UserError("bickers.de: Kundennummer fehlt oder Schlagwort „Webshop“ existiert nicht.")
    kunde = env['res.partner'].sudo().search([('ref', '=', ref), ('active', '=', True), ('category_id', 'in', schlagwort.ids)], limit=2)
    if len(kunde) != 1:
        raise UserError("bickers.de: Kein eindeutiger Webshop-Kunde mit Kundennummer %s." % ref)

    # 4. Positionen: nur veröffentlichte, verkaufbare Artikel, Mengen begrenzen, keine Preise übernehmen
    positionen = daten.get('positionen') if isinstance(daten.get('positionen'), list) else []
    if not positionen or len(positionen) > MAX_POSITIONEN:
        raise UserError("bickers.de: Keine oder zu viele Positionen.")
    zeilen = []
    for pos in positionen:
        if not isinstance(pos, dict):
            raise UserError("bickers.de: Ungültige Position.")
        try:
            produkt_id = int(pos.get('produkt_id'))
            menge = int(pos.get('menge'))
        except Exception:  # TypeError/ValueError sind in safe_eval nicht als Namen verfügbar
            raise UserError("bickers.de: Ungültige Artikel-ID oder Menge.")
        if menge < 1 or menge > MAX_MENGE:
            raise UserError("bickers.de: Menge %s außerhalb 1 bis %s." % (menge, MAX_MENGE))
        vorlage = env['product.template'].sudo().browse(produkt_id).exists()
        if not vorlage or not vorlage.active or not vorlage.sale_ok or not vorlage.is_published:
            raise UserError("bickers.de: Artikel %s ist nicht veröffentlicht oder nicht verkaufbar." % produkt_id)
        varianten = vorlage.product_variant_ids
        if len(varianten) != 1:
            raise UserError("bickers.de: Artikel %s hat %s Varianten; der Webshop unterstützt nur Artikel ohne Varianten." % (produkt_id, len(varianten)))
        # Kein price_unit: Odoo rechnet über die Preisliste des Kunden
        zeilen.append(Command.create({'product_id': varianten.id, 'product_uom_qty': menge}))

    # 5. Notiz mit Lieferadresse und Bemerkung (keine Adress-Kontakte anlegen)
    text_html = lambda t: str(t or '').strip()[:2000].replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('\n', '<br>')
    lieferadresse = text_html(daten.get('lieferadresse'))
    bemerkung = text_html(daten.get('bemerkung'))
    notiz = "<p><b>Bestellung über bickers.de</b> (%s)</p>" % bestell_id
    notiz += "<p><b>Lieferadresse:</b><br>%s</p>" % (lieferadresse or "wie im Kundenstamm hinterlegt")
    if bemerkung:
        notiz += "<p><b>Bemerkung des Kunden:</b><br>%s</p>" % bemerkung
    notiz += "<p>Zahlungsart: Bestellung auf Rechnung.</p>"

    kunden_nr = str(daten.get('kunden_bestellnummer') or '').strip()[:60]
    werte = {
        'partner_id': kunde.id,
        'client_order_ref': bestell_id + ((" / " + kunden_nr) if kunden_nr else ""),
        'origin': 'bickers.de',
        'note': notiz,
        'order_line': zeilen,
    }
    if kunde.property_product_pricelist:
        werte['pricelist_id'] = kunde.property_product_pricelist.id
    # 6. Angebot anlegen, NICHT bestätigen (Status bleibt „Angebot“)
    auftrag = env['sale.order'].sudo().create(werte)

    # 7. Aktivität für das Verkaufsteam
    login = (param.get_param('bickers.bestell_verantwortlich') or '').strip()
    zustaendig = auftrag.user_id or auftrag.team_id.user_id
    if not zustaendig and login:
        zustaendig = env['res.users'].sudo().search([('login', '=', login)], limit=1)
    aktivitaet = {'summary': 'Webshop-Bestellung prüfen und bestätigen', 'note': 'Bestellung %s von bickers.de. Preise, Lieferadresse und Bemerkung prüfen, dann bestätigen.' % bestell_id}
    if zustaendig:
        aktivitaet['user_id'] = zustaendig.id
    auftrag.activity_schedule('mail.mail_activity_data_todo', **aktivitaet)

    # 8. Eingangsbestätigung an den Kunden über die E-Mail-Vorlage
    vorlage_name = (param.get_param('bickers.bestell_vorlage') or 'Webshop: Eingangsbestätigung').strip()
    mail_vorlage = env['mail.template'].sudo().search([('name', '=', vorlage_name), ('model', '=', 'sale.order')], limit=1)
    if mail_vorlage:
        auftrag.message_post_with_source(mail_vorlage, subtype_xmlid='mail.mt_comment')
    else:
        auftrag.message_post(body="Keine E-Mail-Vorlage „%s“ gefunden: Eingangsbestätigung nicht versendet." % vorlage_name)
    log("bickers.de: Bestellung %s als %s angelegt." % (bestell_id, auftrag.name), level='info')
