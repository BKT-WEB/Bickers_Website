#!/usr/bin/env python3
"""Odoo-Mock für den lokalen Shop-Test (beide Webhook-Richtungen).

  python3 test/odoo-mock.py --port 8070 --website http://127.0.0.1:8787 --token <ODOO_EINGANG_TOKEN>

Website → Odoo:  POST /web/hook/bestellung  führt den ECHTEN Code aus odoo/bestellung-empfangen.py aus,
                 mit einem kleinen nachgebauten ORM (env, Command, UserError, log, payload).
                 Antwort wie Odoo 18: 200 {"status":"ok"} oder 500 {"status":"error"}.
Odoo → Website:  POST /mock/senden {"modell": "...", "ids": [...], "aktion": "loeschen"|"entfernt"|null, "token": "..."}
                 schickt je Datensatz einen Webhook im Odoo-Format ({_model, _id, _action, …Felder},
                 Many2one als ID, Many2many als ID-Liste), wie ir.actions.server._run_action_webhook.
Steuerung:       GET /mock/auftraege, POST /mock/status {"id": 1, "state": "sale"}, POST /mock/schreiben {...}
Bilder:          GET /web/image/product.template/<id>/image_512 → kleines PNG
"""
import argparse, builtins, json, os, sys, zlib, struct, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HIER = os.path.dirname(os.path.abspath(__file__))
CODE = open(os.path.join(HIER, "..", "odoo", "bestellung-empfangen.py"), encoding="utf-8").read()
GEHEIMNIS = "test-bestell-geheimnis-0123456789abcdef"


class UserError(Exception):
    pass


# ---------------------------------------------------------------------------
# Minimales ORM
# ---------------------------------------------------------------------------
class Daten:
    def __init__(self):
        self.t = {
            "res.partner.category": {1: {"id": 1, "name": "Webshop"}},
            "product.public.category": {1: {"id": 1, "name": "Klebepistolen", "sequence": 1}, 2: {"id": 2, "name": "Schmelzklebstoffe", "sequence": 2}},
            "product.category": {1: {"id": 1, "name": "Alle", "parent_id": False}, 2: {"id": 2, "name": "Klebstoffe", "parent_id": 1}},
            "product.template": {
                11: {"id": 11, "name": "Klebepistole Exakt VE-192", "default_code": "VE-192", "description_sale": "Handliche Heißklebepistole für Klebesticks Ø 11,3 mm.", "list_price": 39.9, "is_published": True, "sale_ok": True, "active": True, "public_categ_ids": [1], "website_sequence": 10, "write_date": "2026-12-01 08:00:00", "categ_id": 1, "variant_ids": [111]},
                12: {"id": 12, "name": "Klebesticks transparent 11,3 × 200 mm, 1 kg", "default_code": "1001200", "description_sale": "Universal-Klebesticks für Papier, Pappe und Holz.", "list_price": 14.5, "is_published": True, "sale_ok": True, "active": True, "public_categ_ids": [2], "website_sequence": 20, "write_date": "2026-12-01 08:00:00", "categ_id": 2, "variant_ids": [112]},
                13: {"id": 13, "name": "Klebegranulat braun 5 kg", "default_code": "GR-5", "description_sale": "Granulat für Tankschmelzgeräte.", "list_price": 52.0, "is_published": True, "sale_ok": True, "active": True, "public_categ_ids": [2], "website_sequence": 30, "write_date": "2026-12-01 08:00:00", "categ_id": 2, "variant_ids": [113]},
                14: {"id": 14, "name": "Interner Artikel", "default_code": "INT", "description_sale": "", "list_price": 1.0, "is_published": False, "sale_ok": True, "active": True, "public_categ_ids": [], "website_sequence": 99, "write_date": "2026-12-01 08:00:00", "categ_id": 1, "variant_ids": [114]},
            },
            "product.pricelist": {1: {"id": 1, "name": "Händler 10 %", "active": True, "currency_id": [1, "EUR"]}, 2: {"id": 2, "name": "Sonderformel", "active": True, "currency_id": [1, "EUR"]}},
            "product.pricelist.item": {
                1: {"id": 1, "pricelist_id": 1, "applied_on": "3_global", "categ_id": False, "product_tmpl_id": False, "product_id": False, "min_quantity": 0, "date_start": False, "date_end": False, "compute_price": "percentage", "fixed_price": 0, "percent_price": 10, "base": "list_price", "base_pricelist_id": False, "active": True},
                2: {"id": 2, "pricelist_id": 1, "applied_on": "1_product", "categ_id": False, "product_tmpl_id": 12, "product_id": False, "min_quantity": 10, "date_start": False, "date_end": False, "compute_price": "fixed", "fixed_price": 11.0, "percent_price": 0, "base": "list_price", "base_pricelist_id": False, "active": True},
                3: {"id": 3, "pricelist_id": 2, "applied_on": "3_global", "categ_id": False, "product_tmpl_id": False, "product_id": False, "min_quantity": 0, "date_start": False, "date_end": False, "compute_price": "formula", "fixed_price": 0, "percent_price": 0, "base": "pricelist", "base_pricelist_id": 1, "active": True},
            },
            "res.partner": {
                101: {"id": 101, "name": "Muster Verpackung GmbH", "ref": "10042", "active": True, "category_id": [1], "property_product_pricelist": False, "email": "einkauf@muster.example"},
                102: {"id": 102, "name": "Händler AG", "ref": "20077", "active": True, "category_id": [1], "property_product_pricelist": 1, "email": "x@haendler.example"},
                103: {"id": 103, "name": "Formel KG", "ref": "30011", "active": True, "category_id": [1], "property_product_pricelist": 2, "email": "y@formel.example"},
                104: {"id": 104, "name": "Ohne Schlagwort GmbH", "ref": "40001", "active": True, "category_id": [], "property_product_pricelist": False, "email": "z@ohne.example"},
            },
            "product.product": {111: {"id": 111, "tmpl": 11}, 112: {"id": 112, "tmpl": 12}, 113: {"id": 113, "tmpl": 13}, 114: {"id": 114, "tmpl": 14}},
            "sale.order": {}, "mail.template": {1: {"id": 1, "name": "Webshop: Eingangsbestätigung", "model": "sale.order"}},
            "res.users": {2: {"id": 2, "login": "verkauf@bickers.de", "name": "Verkauf"}},
            "ir.config_parameter": {},
        }
        self.params = {"bickers.bestell_secret": GEHEIMNIS, "bickers.bestell_verantwortlich": "verkauf@bickers.de"}
        self.mails, self.aktivitaeten, self.logs = [], [], []


D = Daten()


class Command:
    @staticmethod
    def create(v):
        return (0, 0, v)


def passt(r, dom):
    for f, op, wert in dom:
        v = r.get(f)
        if op == "=" and not (v == wert):
            return False
        if op == "=ilike" and str(v or "").lower() != str(wert).lower():
            return False
        if op == "like" and str(wert) not in str(v or ""):
            return False
        if op == "in":
            vs = v if isinstance(v, list) else [v]
            if not set(vs) & set(wert):
                return False
    return True


class Satz:
    """Recordset mit 0..n Datensätzen eines Modells."""

    def __init__(self, modell, ids):
        self._m, self.ids = modell, list(ids)

    def __len__(self):
        return len(self.ids)

    def __bool__(self):
        return bool(self.ids)

    def __iter__(self):
        return iter(Satz(self._m, [i]) for i in self.ids)

    def _r(self):
        return D.t[self._m][self.ids[0]] if self.ids else {}

    @property
    def id(self):
        return self.ids[0] if self.ids else False

    def sudo(self):
        return self

    def exists(self):
        return Satz(self._m, [i for i in self.ids if i in D.t[self._m]])

    def browse(self, i):
        return Satz(self._m, [i] if isinstance(i, int) else list(i))

    def search(self, dom, limit=None):
        ids = [i for i, r in D.t[self._m].items() if passt(r, dom)]
        return Satz(self._m, ids[:limit] if limit else ids)

    def create(self, v):
        neu = max(D.t[self._m] or [0]) + 1
        r = {"id": neu, **v}
        if self._m == "sale.order":
            r.update(name="S%05d" % neu, state="draft")
            p = D.t["res.partner"][v["partner_id"]]
            r["pricelist_id"] = v.get("pricelist_id") or p.get("property_product_pricelist") or False
            r["order_line"] = [{"product_id": c[2]["product_id"], "product_uom_qty": c[2]["product_uom_qty"], "price_unit": preis(c[2]["product_id"], c[2]["product_uom_qty"], r["pricelist_id"])} for c in v["order_line"]]
            r["user_id"] = False
            r["activities"], r["chatter"] = [], []
        D.t[self._m][neu] = r
        return Satz(self._m, [neu])

    def get_param(self, k):
        return D.params.get(k)

    def __getattr__(self, f):
        r = self._r()
        if self._m == "sale.order" and f == "team_id":
            return Satz("res.users", [])
        if f == "user_id" and self._m in ("sale.order", "res.users"):
            return Satz("res.users", [r["user_id"]] if r.get("user_id") else [])
        if self._m == "product.template" and f == "product_variant_ids":
            return Satz("product.product", r["variant_ids"])
        if self._m == "res.partner" and f == "property_product_pricelist":
            return Satz("product.pricelist", [r[f]] if r.get(f) else [])
        if self._m == "res.partner.category" and f == "ids":
            return self.ids
        if f in r:
            return r[f]
        raise AttributeError(f)

    def activity_schedule(self, typ, **kw):
        D.aktivitaeten.append({"auftrag": self.id, "typ": typ, **kw})
        D.t["sale.order"][self.id]["activities"].append(kw)

    def message_post_with_source(self, vorlage, subtype_xmlid=None):
        a = D.t["sale.order"][self.id]
        D.mails.append({"an": D.t["res.partner"][a["partner_id"]]["email"], "vorlage": vorlage.name, "auftrag": a["name"]})

    def message_post(self, body=None):
        D.t["sale.order"][self.id]["chatter"].append(body)


def preis(variante, menge, liste):
    """Sehr vereinfachte Preisrechnung des Mocks (nur für die Anzeige im Test)."""
    t = D.t["product.template"][D.t["product.product"][variante]["tmpl"]]
    p = t["list_price"]
    if not liste:
        return p
    regeln = sorted([r for r in D.t["product.pricelist.item"].values() if r["pricelist_id"] == liste and (r["min_quantity"] or 0) <= menge
                     and (r["applied_on"] == "3_global" or (r["applied_on"] == "1_product" and r["product_tmpl_id"] == t["id"]))],
                    key=lambda r: (r["applied_on"], -(r["min_quantity"] or 0), -r["id"]))
    if not regeln:
        return p
    r = regeln[0]
    if r["compute_price"] == "fixed":
        return r["fixed_price"]
    if r["compute_price"] == "percentage":
        return round(p * (1 - r["percent_price"] / 100), 2)
    return p


class Env(dict):
    def __getitem__(self, m):
        return Satz(m, [])


def bestellung_ausfuehren(payload):
    D.logs.append(("payload", payload))
    # Wie Odoo 18 safe_eval: eingeschränkte Builtins (odoo/tools/safe_eval.py, _BUILTINS), ein gemeinsames globals-Dict
    erlaubt = {n: getattr(builtins, n) for n in ("True", "False", "None", "bytes", "str", "bool", "int", "float", "enumerate", "dict",
               "list", "tuple", "map", "abs", "min", "max", "sum", "filter", "sorted", "round", "len", "repr", "set", "all",
               "any", "ord", "chr", "divmod", "isinstance", "range", "zip", "Exception")}
    umgebung = {"__builtins__": erlaubt, "payload": payload, "env": Env(), "UserError": UserError, "Command": Command, "json": json,
                "log": lambda m, level="info": D.logs.append((level, m))}
    exec(compile(CODE, "bestellung-empfangen.py", "exec"), umgebung)


# ---------------------------------------------------------------------------
# Odoo → Website: Webhook im Odoo-Format
# ---------------------------------------------------------------------------
FELDER = {
    "product.template": ["name", "default_code", "description_sale", "list_price", "is_published", "sale_ok", "active", "public_categ_ids", "website_sequence", "write_date", "categ_id"],
    "product.public.category": ["name", "sequence"],
    "product.category": ["name", "parent_id"],
    "product.pricelist": ["name", "active", "currency_id"],
    "product.pricelist.item": ["pricelist_id", "applied_on", "categ_id", "product_tmpl_id", "product_id", "min_quantity", "date_start", "date_end", "compute_price", "fixed_price", "percent_price", "base", "base_pricelist_id", "active"],
    "res.partner": ["ref", "name", "property_product_pricelist", "active"],
    "sale.order": ["name", "state", "client_order_ref"],
}


def webhook_senden(website, token, modell, ids, aktion=None):
    ergebnisse = []
    for i in ids:
        r = D.t[modell][i]
        vals = {"_model": modell, "_id": i, "_action": ("Website: %s %s(#9)" % (modell, "löschen" if aktion == "loeschen" else "senden"))}
        for f in ["id"] + FELDER[modell]:
            v = r.get(f, False)
            if modell == "product.pricelist" and f == "currency_id":
                v = v[0] if v else False  # read(load=None): Many2one als ID
            vals[f] = v
        url = "%s/api/odoo/eingang/%s" % (website, token) + ("?loeschen=1" if aktion == "loeschen" else "?entfernt=1" if aktion == "entfernt" else "")
        req = urllib.request.Request(url, data=json.dumps(vals, sort_keys=True, default=str).encode(), headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=5) as a:
                ergebnisse.append({"id": i, "status": a.status, "antwort": json.loads(a.read() or b"{}")})
        except urllib.error.HTTPError as e:
            ergebnisse.append({"id": i, "status": e.code})
    return ergebnisse


def png(farbe):
    roh = b"".join(b"\x00" + bytes(farbe) * 64 for _ in range(64))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 64, 64, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(roh)) + chunk(b"IEND", b"")


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def antwort(self, status, obj, typ="application/json"):
        body = obj if isinstance(obj, bytes) else json.dumps(obj, default=str).encode()
        self.send_response(status); self.send_header("Content-Type", typ); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)

    def lesen(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    def do_GET(self):
        if self.path.startswith("/web/image/product.template/"):
            i = int(self.path.split("/")[4])
            return self.antwort(200, png([(i * 53) % 255, 140, 200]), "image/png")
        if self.path == "/mock/auftraege":
            return self.antwort(200, {"auftraege": list(D.t["sale.order"].values()), "mails": D.mails, "aktivitaeten": D.aktivitaeten, "logs": [l for l in D.logs if l[0] != "payload"][-30:]})
        self.antwort(404, {"status": "error"})

    def do_POST(self):
        d = self.lesen()
        if self.path == "/web/hook/bestellung":
            try:
                bestellung_ausfuehren(d)
            except Exception as e:  # wie Odoo: jede Ausnahme → 500
                D.logs.append(("error", repr(e)))
                return self.antwort(500, {"status": "error"})
            return self.antwort(200, {"status": "ok"})
        if self.path == "/mock/senden":
            m = d["modell"]
            ids = d.get("ids") or list(D.t[m].keys())
            if m == "res.partner" and not d.get("ids") and not d.get("aktion"):  # Regel-Filter: nur Schlagwort „Webshop“
                ids = [i for i in ids if 1 in D.t[m][i]["category_id"]]
            return self.antwort(200, webhook_senden(ARGS.website, d.get("token", ARGS.token), m, ids, d.get("aktion")))
        if self.path == "/mock/status":
            a = D.t["sale.order"][d["id"]]; a["state"] = d["state"]
            return self.antwort(200, webhook_senden(ARGS.website, ARGS.token, "sale.order", [d["id"]]))
        if self.path == "/mock/schreiben":
            D.t[d["modell"]][d["id"]].update(d["werte"])
            return self.antwort(200, {"ok": True})
        self.antwort(404, {"status": "error"})


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8070)
    ap.add_argument("--website", default="http://127.0.0.1:8787")
    ap.add_argument("--token", default="")
    ARGS = ap.parse_args()
    print("Odoo-Mock auf Port", ARGS.port, file=sys.stderr)
    ThreadingHTTPServer(("127.0.0.1", ARGS.port), H).serve_forever()
