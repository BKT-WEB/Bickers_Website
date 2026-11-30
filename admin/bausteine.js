// Erzeugt aus dem Baukasten-Prototyp (Bibliothek „Abschnitt hinzufügen“). Texte deutsch; die Übersetzung macht die Website.
export const KATEGORIEN=[["Bickers-Bausteine",[["alle","Alle"],["einstieg","Einstieg"],["produkte","Produkte & Maschinen"],["uebersicht","Übersicht & Vorteile"],["kontakt","Kontakt & Service"],["news","Neuigkeiten & Inhalte"]]],["Klassische Bausteine",[["text","Text"],["medien","Bild & Medien"],["gestaltung","Gestaltung"]]]];
export const BAUSTEINE=[
 {
  "id": "hero",
  "kat": "einstieg",
  "name": "Einstieg mit Maschine",
  "info": "Großer Seitenanfang wie auf der Startseite: Überschrift, Text, zwei Schaltflächen, Maschinenbild, Kennzahlen.",
  "v": "<div class=\"c2\"><div class=\"r\"><i class=\"h\"></i><i></i><i style=\"width:70%\"></i><span style=\"display:flex;gap:4px\"><i class=\"o\"></i><i class=\"o\" style=\"background:none;border:1px solid #2B5D7D\"></i></span></div><div class=\"b\" style=\"height:70px\"></div></div>",
  "d": 0,
  "html": "<section class=\"bkb bk-hero\"><div class=\"bk-w bk-zw\"><div><div class=\"bk-eb\">Bickers Klebetechnik</div><h1>Prozesssicher kleben. Wirtschaftlich produzieren.</h1><p class=\"bk-lead\">XY-Klebeplotter GLUEJET® und TAPEJET®, Klebepistolen und Klebstoffe aus Essen.</p>\n    <div class=\"bk-acts\"><span class=\"bk-wbtn\">Musterverklebung anfragen</span><span class=\"bk-wbtn bk-l\">Klebeplotter entdecken</span></div>\n    <ul class=\"bk-fakten\"><li><small>Seit</small><b>1980</b></li><li><small>Installiert</small><b>500+ Maschinen</b></li></ul></div>\n    <div class=\"bk-bild bk-m\"><img src=\"img/plotter.webp\" alt=\"GLUEJET Klebeplotter\" loading=\"lazy\"></div></div></section>"
 },
 {
  "id": "seitenkopf",
  "kat": "einstieg",
  "name": "Seitenkopf mit Untermenü",
  "info": "Kopf einer Unterseite: Überzeile, Überschrift, Text und Knöpfe zu den Unterseiten.",
  "v": "<div class=\"r\"><i style=\"width:22%;background:#00A6EB\"></i><i class=\"h\"></i><i style=\"width:80%\"></i><span style=\"display:flex;gap:4px\"><i style=\"width:18%;height:8px;border-radius:5px;background:#EC6500\"></i><i style=\"width:18%;height:8px;border-radius:5px\"></i><i style=\"width:18%;height:8px;border-radius:5px\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb bk-tint\"><div class=\"bk-w\"><div class=\"bk-eb\">Pistolen und Klebstoffe</div><h2 class=\"bk-h2\">Mechanische Klebepistolen</h2><p class=\"bk-mut\">Bickers Exakt® Klebepistolen für 11,3- und 18,3-mm-Sticks.</p><div class=\"bk-acts\"><span class=\"bk-wbtn\" style=\"border-radius:999px;padding:7px 14px;font-size:13px\">Mechanische</span><span class=\"bk-wbtn bk-l\" style=\"border-radius:999px;padding:7px 14px;font-size:13px\">Pneumatische</span><span class=\"bk-wbtn bk-l\" style=\"border-radius:999px;padding:7px 14px;font-size:13px\">Tankschmelzgerät</span></div></div></section>"
 },
 {
  "id": "produktband",
  "kat": "produkte",
  "name": "Produktband dunkel",
  "info": "Dunkler Abschnitt mit GLUEJET® und TAPEJET®, Vorteilen und Bild.",
  "v": "<div class=\"c2\"><div class=\"r\"><i class=\"h w\" style=\"background:#fff\"></i><span class=\"kk\" style=\"background:#0d6c9a\"><i class=\"w\"></i></span><span class=\"kk\" style=\"background:#0d6c9a\"><i class=\"w\"></i></span></div><div class=\"b\" style=\"height:64px\"></div></div>",
  "d": 1,
  "html": "<section class=\"bkb bk-dark\"><div class=\"bk-w bk-zw\"><div><div class=\"bk-eb\" style=\"color:#E1F4FF\">Unsere Kernkompetenz</div><h2 class=\"bk-h2\">Klebeplotter GLUEJET / TAPEJET</h2><p class=\"bk-mut\" style=\"margin-top:10px\">Der führende Anbieter von XY-Klebeplottern. Bewährte Technik für anspruchsvolle Prozesse.</p>\n    <div class=\"bk-k\" style=\"margin-top:18px\"><div class=\"bk-prod\"><h3>GLUEJET®</h3><p class=\"bk-mut\" style=\"font-size:14px\">Heiß- und Kaltleim, bis 6,0 m/s Auftragsleistung</p><a>Mehr erfahren →</a></div><div class=\"bk-prod\"><h3>TAPEJET®</h3><p class=\"bk-mut\" style=\"font-size:14px\">Klebebänder 8–29 mm automatisch aufbringen</p><a>Mehr erfahren →</a></div></div></div>\n    <div class=\"bk-bild bk-m\"><img src=\"img/plotter-cut.webp\" alt=\"GLUEJET Klebeplotter\" loading=\"lazy\"></div></div></section>"
 },
 {
  "id": "produktkarten",
  "kat": "produkte",
  "name": "Produktkarten mit Bild",
  "info": "Drei bis vier Produkte nebeneinander, jede Karte verlinkt.",
  "v": "<div class=\"c3\"><span class=\"kk\"><span class=\"b\" style=\"height:34px\"></span><i class=\"h\" style=\"width:80%\"></i></span><span class=\"kk\"><span class=\"b\" style=\"height:34px\"></span><i class=\"h\" style=\"width:80%\"></i></span><span class=\"kk\"><span class=\"b\" style=\"height:34px\"></span><i class=\"h\" style=\"width:80%\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Unsere Klebepistolen</h2><div class=\"bk-k bk-k3\" style=\"margin-top:18px\"><div class=\"bk-karte\" style=\"padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0\"><img src=\"img/mech192.webp\" alt=\"\" loading=\"lazy\"></div><div style=\"padding:16px\"><h3>Exakt VE-192</h3><p>Mehr erfahren →</p></div></div><div class=\"bk-karte\" style=\"padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0\"><img src=\"img/mech212.webp\" alt=\"\" loading=\"lazy\"></div><div style=\"padding:16px\"><h3>Exakt VE-212</h3><p>Mehr erfahren →</p></div></div><div class=\"bk-karte\" style=\"padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0\"><img src=\"img/mech306.webp\" alt=\"\" loading=\"lazy\"></div><div style=\"padding:16px\"><h3>Super-306</h3><p>Mehr erfahren →</p></div></div></div></div></section>"
 },
 {
  "id": "produktzeilen",
  "kat": "produkte",
  "name": "Produktzeilen mit Infofenster",
  "info": "Produkte untereinander: Bild links, Text rechts, Klick öffnet Details.",
  "v": "<div class=\"r\"><span class=\"kk\" style=\"grid-template-columns:30% 1fr;display:grid;align-items:center\"><span class=\"b\" style=\"height:24px\"></span><span class=\"r\"><i class=\"h\"></i><i></i></span></span><span class=\"kk\" style=\"grid-template-columns:30% 1fr;display:grid;align-items:center\"><span class=\"b\" style=\"height:24px\"></span><span class=\"r\"><i class=\"h\"></i><i></i></span></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w bk-k\"><div class=\"bk-karte\" style=\"display:grid;grid-template-columns:220px 1fr auto;gap:20px;align-items:center;padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0;aspect-ratio:auto;height:130px\"><img src=\"img/mech192.webp\" alt=\"\" loading=\"lazy\"></div><div><h3>Bickers Exakt K1-LCD</h3><p>Druckluft-Dosiergerät für hoch- und niedrigviskose Schmelzklebstoffe.</p></div><span style=\"padding-right:20px;color:var(--w-blue-ink);font-weight:800\">→</span></div><div class=\"bk-karte\" style=\"display:grid;grid-template-columns:220px 1fr auto;gap:20px;align-items:center;padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0;aspect-ratio:auto;height:130px\"><img src=\"img/mech212.webp\" alt=\"\" loading=\"lazy\"></div><div><h3>Bickers Exakt HMS-LCD</h3><p>Druckluft-Dosiergerät für hoch- und niedrigviskose Schmelzklebstoffe.</p></div><span style=\"padding-right:20px;color:var(--w-blue-ink);font-weight:800\">→</span></div></div></section>"
 },
 {
  "id": "technik",
  "kat": "produkte",
  "name": "Technische Daten",
  "info": "Tabelle mit Kennwerten, z. B. Format, Geschwindigkeit, Präzision.",
  "v": "<div class=\"r\"><i class=\"h\" style=\"width:45%\"></i><span class=\"kk\"><span style=\"display:grid;grid-template-columns:1fr 1fr;gap:3px\"><i></i><i class=\"h\" style=\"width:60%;height:5px\"></i><i></i><i class=\"h\" style=\"width:60%;height:5px\"></i><i></i><i class=\"h\" style=\"width:60%;height:5px\"></i></span></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Technische Daten</h2><table class=\"bk-tab\" style=\"margin-top:16px\"><thead><tr><th>Merkmal</th><th>Wert</th></tr></thead><tbody><tr><td>Arbeitsformat</td><td>bis 2.000 × 3.000 mm</td></tr><tr><td>Verfahrgeschwindigkeit</td><td>bis 2,0 m/s</td></tr><tr><td>Auftragsart</td><td>Raupe, Punkt, Sprühauftrag</td></tr><tr><td>Arbeitsplätze</td><td>bis zu 4</td></tr></tbody></table></div></section>"
 },
 {
  "id": "vergleich",
  "kat": "produkte",
  "name": "Vergleichstabelle",
  "info": "Zwei oder drei Spalten gegenüberstellen, z. B. „Manuell“ und „Mit GLUEJET®“.",
  "v": "<span class=\"kk\"><span style=\"display:grid;grid-template-columns:1fr 1fr 1fr;gap:3px\"><i class=\"h\" style=\"height:5px\"></i><i class=\"h\" style=\"height:5px\"></i><i class=\"h\" style=\"height:5px;background:#EC6500\"></i><i></i><i></i><i></i><i></i><i></i><i></i></span></span>",
  "d": 0,
  "html": "<section class=\"bkb bk-tint\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Manueller und automatisierter Klebstoffauftrag</h2><table class=\"bk-tab\" style=\"margin-top:16px\"><thead><tr><th>Vergleich</th><th>Manuell mit Klebepistole</th><th>Automatisiert mit GLUEJET®</th></tr></thead><tbody><tr><td>Genauigkeit</td><td>abhängig von Person und Tagesform</td><td>programmgesteuert und reproduzierbar</td></tr><tr><td>Klebstoffverbrauch</td><td>schwankend, häufig überdosiert</td><td>definierte Raupen, Punkte und Flächen</td></tr></tbody></table></div></section>"
 },
 {
  "id": "downloads",
  "kat": "produkte",
  "name": "Prospekte & Downloads",
  "info": "PDF-Prospekte mit Titelbild zum Herunterladen.",
  "v": "<div class=\"c3\"><span class=\"kk\" style=\"grid-template-columns:20px 1fr;display:grid;align-items:center\"><span style=\"height:24px;border:1px solid #C9D4DC;background:#fff\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\" style=\"grid-template-columns:20px 1fr;display:grid;align-items:center\"><span style=\"height:24px;border:1px solid #C9D4DC;background:#fff\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\" style=\"grid-template-columns:20px 1fr;display:grid;align-items:center\"><span style=\"height:24px;border:1px solid #C9D4DC;background:#fff\"></span><i class=\"h\" style=\"height:5px\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Prospekte zum Herunterladen</h2><div class=\"bk-k bk-k3\" style=\"margin-top:16px\"><div class=\"bk-dl\"><span class=\"bk-pdf\">PDF</span><span><b>GLUEJET PAi</b><span class=\"bk-mut\" style=\"font-size:13px\">Prospekt herunterladen</span></span></div><div class=\"bk-dl\"><span class=\"bk-pdf\">PDF</span><span><b>GLUEJET PI</b><span class=\"bk-mut\" style=\"font-size:13px\">Prospekt herunterladen</span></span></div><div class=\"bk-dl\"><span class=\"bk-pdf\">PDF</span><span><b>TRIPLE-Smart-Head</b><span class=\"bk-mut\" style=\"font-size:13px\">Prospekt herunterladen</span></span></div></div></div></section>"
 },
 {
  "id": "kategorien",
  "kat": "uebersicht",
  "name": "Kategorien-Raster",
  "info": "Bereiche mit Symbol, Titel und Kurztext, z. B. Klebepistolen, Klebstoffe, Zubehör.",
  "v": "<div class=\"c3\"><span class=\"kk\" style=\"grid-template-columns:12px 1fr;display:grid;align-items:center\"><span style=\"height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\" style=\"grid-template-columns:12px 1fr;display:grid;align-items:center\"><span style=\"height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\" style=\"grid-template-columns:12px 1fr;display:grid;align-items:center\"><span style=\"height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\" style=\"grid-template-columns:12px 1fr;display:grid;align-items:center\"><span style=\"height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\" style=\"grid-template-columns:12px 1fr;display:grid;align-items:center\"><span style=\"height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\" style=\"grid-template-columns:12px 1fr;display:grid;align-items:center\"><span style=\"height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Klebepistolen &amp; Klebstoffe</h2><div class=\"bk-k bk-k3\" style=\"margin-top:18px\"><div class=\"bk-kat\"><span class=\"bk-ic\">M</span><span><b>Mechanische Klebepistolen</b><span>Für Sticks mit 11,3 und 18,3 mm</span></span></div><div class=\"bk-kat\"><span class=\"bk-ic\">P</span><span><b>Pneumatische Klebepistolen</b><span>Präzise dosieren mit Druckluft</span></span></div><div class=\"bk-kat\"><span class=\"bk-ic\">T</span><span><b>Tankschmelzgerät</b><span>Für große Mengen Klebstoff</span></span></div><div class=\"bk-kat\"><span class=\"bk-ic\">S</span><span><b>Schmelzklebstoffe</b><span>Sticks, Granulate, Spezialkleber</span></span></div><div class=\"bk-kat\"><span class=\"bk-ic\">K</span><span><b>Kaltklebstoffe</b><span>1- und 2-Komponenten-Systeme</span></span></div><div class=\"bk-kat\"><span class=\"bk-ic\">E</span><span><b>Entferner &amp; Reiniger</b><span>Für Hände, Flächen und Anlagen</span></span></div></div></div></section>"
 },
 {
  "id": "anwendungen",
  "kat": "uebersicht",
  "name": "Anwendungen mit Bild",
  "info": "Kacheln für Branchen oder Anwendungen, z. B. Verpackung, Wellpappe, Displays.",
  "v": "<div class=\"c4\"><span class=\"kk\"><span class=\"b\" style=\"height:28px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\"><span class=\"b\" style=\"height:28px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\"><span class=\"b\" style=\"height:28px\"></span><i class=\"h\" style=\"height:5px\"></i></span><span class=\"kk\"><span class=\"b\" style=\"height:28px\"></span><i class=\"h\" style=\"height:5px\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Klebeplotter nach Anwendung</h2><div class=\"bk-k bk-k4\" style=\"margin-top:18px\"><div class=\"bk-karte\" style=\"padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0;aspect-ratio:16/10\"><img src=\"img/card-mech.webp\" alt=\"\" loading=\"lazy\"></div><div style=\"padding:14px\"><h3 style=\"font-size:16px\">Verpackungen</h3></div></div><div class=\"bk-karte\" style=\"padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0;aspect-ratio:16/10\"><img src=\"img/card-schmelz.webp\" alt=\"\" loading=\"lazy\"></div><div style=\"padding:14px\"><h3 style=\"font-size:16px\">Wellpappe</h3></div></div><div class=\"bk-karte\" style=\"padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0;aspect-ratio:16/10\"><img src=\"img/card-pneu.webp\" alt=\"\" loading=\"lazy\"></div><div style=\"padding:14px\"><h3 style=\"font-size:16px\">POS-Displays</h3></div></div><div class=\"bk-karte\" style=\"padding:0;overflow:hidden\"><div class=\"bk-bild\" style=\"border-radius:0;aspect-ratio:16/10\"><img src=\"img/card-kalt.webp\" alt=\"\" loading=\"lazy\"></div><div style=\"padding:14px\"><h3 style=\"font-size:16px\">Weitere Anwendungen</h3></div></div></div></div></section>"
 },
 {
  "id": "materialien",
  "kat": "uebersicht",
  "name": "Materialien",
  "info": "Dunkler Abschnitt mit Symbolen für Papier, Holz, Kunststoffe und weitere Materialien.",
  "v": "<div class=\"r\"><i class=\"h w\" style=\"background:#fff;width:40%\"></i><div class=\"c4\"><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span><span style=\"height:24px;border-radius:3px;background:#0d6c9a\"></span></div></div>",
  "d": 1,
  "html": "<section class=\"bkb bk-dark\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Für viele Materialien</h2><div class=\"bk-k bk-k4\" style=\"margin-top:18px\"><div class=\"bk-mat\"><span class=\"bk-ic\">W</span>Wellpappe</div><div class=\"bk-mat\"><span class=\"bk-ic\">P</span>Papier</div><div class=\"bk-mat\"><span class=\"bk-ic\">H</span>Holz</div><div class=\"bk-mat\"><span class=\"bk-ic\">S</span>Schaumstoffe</div><div class=\"bk-mat\"><span class=\"bk-ic\">K</span>Kunststoffe</div><div class=\"bk-mat\"><span class=\"bk-ic\">S</span>Styropor</div><div class=\"bk-mat\"><span class=\"bk-ic\">D</span>Displays</div><div class=\"bk-mat\"><span class=\"bk-ic\">A</span>Andere</div></div></div></section>"
 },
 {
  "id": "hinweis",
  "kat": "uebersicht",
  "name": "Hinweis-Kasten",
  "info": "Kasten mit orangem Rand und Schaltfläche, z. B. „Unsicher, welcher Klebstoff passt?“",
  "v": "<span class=\"kk\" style=\"border-left:3px solid #EC6500;display:grid;grid-template-columns:1fr auto;align-items:center;gap:6px\"><span class=\"r\"><i class=\"h\" style=\"height:5px\"></i><i></i></span><i class=\"o\" style=\"width:30px\"></i></span>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><div class=\"bk-hinw\"><div><b>Sie sind sich nicht sicher, welcher Klebstoff der richtige ist?</b><p class=\"bk-mut\">Nennen Sie uns die Materialien. Sie erhalten eine persönliche Produktempfehlung.</p></div><span class=\"bk-wbtn\">Produktempfehlung anfragen</span></div></div></section>"
 },
 {
  "id": "vorteile",
  "kat": "uebersicht",
  "name": "Vorteile („Warum Bickers“)",
  "info": "Sechs Vorteile mit Symbol und Kurztext.",
  "v": "<div class=\"c3\"><span class=\"r\"><span style=\"width:12px;height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i><i></i></span><span class=\"r\"><span style=\"width:12px;height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i><i></i></span><span class=\"r\"><span style=\"width:12px;height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i><i></i></span><span class=\"r\"><span style=\"width:12px;height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i><i></i></span><span class=\"r\"><span style=\"width:12px;height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i><i></i></span><span class=\"r\"><span style=\"width:12px;height:12px;background:#E1F1FA;border-radius:2px\"></span><i class=\"h\" style=\"height:5px\"></i><i></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb bk-tint\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Warum Bickers</h2><div class=\"bk-k bk-k3\" style=\"margin-top:18px\"><div class=\"bk-vort\"><span class=\"bk-ic\">✓</span><span><b>500+ Anlagen</b><span>GLUEJET® weltweit installiert</span></span></div><div class=\"bk-vort\"><span class=\"bk-ic\">✓</span><span><b>Gebaut für Jahrzehnte</b><span>Robuste Mechanik für den Dauerbetrieb</span></span></div><div class=\"bk-vort\"><span class=\"bk-ic\">✓</span><span><b>Geringer Ersatzteilbedarf</b><span>Wartungsarm und mit Fernwartung</span></span></div><div class=\"bk-vort\"><span class=\"bk-ic\">✓</span><span><b>Klebstoff und Anlage aus einer Hand</b><span>Abgestimmt auf Ihr Material</span></span></div><div class=\"bk-vort\"><span class=\"bk-ic\">✓</span><span><b>Leim und Klebeband</b><span>GLUEJET® und TAPEJET®</span></span></div><div class=\"bk-vort\"><span class=\"bk-ic\">✓</span><span><b>Weltweit betreut</b><span>Vertreter in 68 Ländern</span></span></div></div></div></section>"
 },
 {
  "id": "ablauf",
  "kat": "uebersicht",
  "name": "Ablauf in Schritten",
  "info": "Nummerierte Schritte, z. B. Anfrage → Vorbereitung → Verklebung → Auswertung.",
  "v": "<div class=\"c4\"><span class=\"kk\" style=\"border-top:2px solid #EC6500\"><span style=\"width:10px;height:10px;border-radius:50%;background:#2B5D7D\"></span><i></i></span><span class=\"kk\" style=\"border-top:2px solid #EC6500\"><span style=\"width:10px;height:10px;border-radius:50%;background:#2B5D7D\"></span><i></i></span><span class=\"kk\" style=\"border-top:2px solid #EC6500\"><span style=\"width:10px;height:10px;border-radius:50%;background:#2B5D7D\"></span><i></i></span><span class=\"kk\" style=\"border-top:2px solid #EC6500\"><span style=\"width:10px;height:10px;border-radius:50%;background:#2B5D7D\"></span><i></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Von der Anfrage zum Ergebnis</h2><div class=\"bk-k bk-k4 bk-schritte\" style=\"margin-top:18px\"><div class=\"bk-schritt\"><b>Anfrage</b><span class=\"bk-mut\" style=\"font-size:14px\">Anwendung, Material und Stückzahl beschreiben.</span></div><div class=\"bk-schritt\"><b>Vorbereitung</b><span class=\"bk-mut\" style=\"font-size:14px\">Klebstoff wählen, Klebebild anlegen.</span></div><div class=\"bk-schritt\"><b>Verklebung</b><span class=\"bk-mut\" style=\"font-size:14px\">Ihre Teile auf dem GLUEJET® verkleben.</span></div><div class=\"bk-schritt\"><b>Auswertung</b><span class=\"bk-mut\" style=\"font-size:14px\">Ergebnis, Taktzeit, Angebot.</span></div></div></div></section>"
 },
 {
  "id": "zahlen",
  "kat": "uebersicht",
  "name": "Kennzahlen",
  "info": "Große Zahlen mit Beschriftung, z. B. Jahre, Länder, Maschinen.",
  "v": "<div class=\"c3\"><span class=\"r\" style=\"justify-items:center\"><i class=\"h\" style=\"width:60%;height:12px\"></i><i style=\"width:70%\"></i></span><span class=\"r\" style=\"justify-items:center\"><i class=\"h\" style=\"width:60%;height:12px\"></i><i style=\"width:70%\"></i></span><span class=\"r\" style=\"justify-items:center\"><i class=\"h\" style=\"width:60%;height:12px\"></i><i style=\"width:70%\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w bk-k bk-k3\" style=\"text-align:center\"><div class=\"bk-zahl\"><b>45+</b><small>Jahre Erfahrung</small></div><div class=\"bk-zahl\"><b>68</b><small>Länder mit Vertretung</small></div><div class=\"bk-zahl\"><b>500+</b><small>installierte Maschinen</small></div></div></section>"
 },
 {
  "id": "kontaktband",
  "kat": "kontakt",
  "name": "Kontakt-Band",
  "info": "Dunkles Band mit Telefon, E-Mail und Schaltfläche.",
  "v": "<div class=\"c2\"><span class=\"r\"><i class=\"h w\" style=\"background:#fff\"></i><i class=\"w\"></i></span><i class=\"o\" style=\"justify-self:end;width:50%\"></i></div>",
  "d": 1,
  "html": "<section class=\"bkb bk-dark bk-band\"><div class=\"bk-w\"><div><h2 class=\"bk-h2\">Ihre passende Verbindung beginnt hier.</h2><p class=\"bk-mut\" style=\"margin-top:6px\">Telefon +49 201 27 25 53 · sales@bickers.de</p></div><span class=\"bk-wbtn\">Kontakt aufnehmen</span></div></section>"
 },
 {
  "id": "muster",
  "kat": "kontakt",
  "name": "Musterverklebung-Aufruf",
  "info": "Aufforderung zum Test mit eigenem Material, mit Showroom- und Online-Option.",
  "v": "<span class=\"kk\" style=\"display:grid;grid-template-columns:1fr auto;gap:6px;align-items:center\"><span class=\"r\"><i class=\"h\"></i><i></i></span><span class=\"r\"><i class=\"o\" style=\"width:40px\"></i><i style=\"width:40px\"></i></span></span>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><div class=\"bk-karte\" style=\"display:flex;justify-content:space-between;gap:20px;align-items:center;flex-wrap:wrap;padding:26px\"><div><h3>Testen Sie den GLUEJET® mit Ihrem Material</h3><p>Per Einsendung, live im Showroom oder als Online-Vorführung.</p></div><div class=\"bk-acts\" style=\"margin:0\"><span class=\"bk-wbtn\">Musterverklebung anfragen</span><span class=\"bk-wbtn bk-l\">Showroom-Termin</span></div></div></div></section>"
 },
 {
  "id": "vertreter",
  "kat": "kontakt",
  "name": "Vertreter-Weltkarte",
  "info": "Weltkarte mit Regionen und Ländersuche.",
  "v": "<div class=\"b\" style=\"height:70px;background:linear-gradient(160deg,#0B4E77,#063A59)\"></div>",
  "d": 1,
  "html": "<section class=\"bkb bk-dark\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Weltweit für Sie vor Ort</h2><div class=\"bk-welt\" style=\"margin-top:18px\"></div></div></section>"
 },
 {
  "id": "formular",
  "kat": "kontakt",
  "name": "Kontaktformular",
  "info": "Formular mit Anliegen, Name, E-Mail, Nachricht und Dateianhang.",
  "v": "<div class=\"r\"><i class=\"h\" style=\"width:40%\"></i><span style=\"height:10px;border:1px solid #C9D4DC;background:#fff;border-radius:2px\"></span><span style=\"height:10px;border:1px solid #C9D4DC;background:#fff;border-radius:2px\"></span><span style=\"height:20px;border:1px solid #C9D4DC;background:#fff;border-radius:2px\"></span><i class=\"o\"></i></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Nachricht senden</h2><div class=\"bk-formular\" style=\"margin-top:16px\"><span></span><span></span><span class=\"bk-gross\"></span><span class=\"bk-wbtn\" style=\"justify-self:start;height:auto;border:0\">Nachricht senden</span></div></div></section>"
 },
 {
  "id": "faq",
  "kat": "kontakt",
  "name": "Fragen & Antworten",
  "info": "Aufklappbare Fragen, z. B. für Service oder Produkte.",
  "v": "<div class=\"r\"><span class=\"kk\" style=\"display:grid;grid-template-columns:1fr 8px;align-items:center\"><i class=\"h\" style=\"height:5px\"></i><i style=\"height:5px\"></i></span><span class=\"kk\" style=\"display:grid;grid-template-columns:1fr 8px;align-items:center\"><i class=\"h\" style=\"height:5px\"></i><i style=\"height:5px\"></i></span><span class=\"kk\" style=\"display:grid;grid-template-columns:1fr 8px;align-items:center\"><i class=\"h\" style=\"height:5px\"></i><i style=\"height:5px\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w bk-faq\"><h2 class=\"bk-h2\">Häufige Fragen</h2><details open><summary>Kann ich den GLUEJET® mit meinem eigenen Material testen?</summary><p class=\"bk-mut\" style=\"margin-top:8px\">Ja. Schicken Sie uns Musterteile oder bringen Sie sie zum Showroom-Termin mit.</p></details><details><summary>Wie erhalte ich Service und Ersatzteile?</summary></details><details><summary>Liefert Bickers auch international?</summary></details></div></section>"
 },
 {
  "id": "karte",
  "kat": "kontakt",
  "name": "Anfahrt mit Karte",
  "info": "Kartenausschnitt mit Adresse und Routenplaner.",
  "v": "<div class=\"c2\"><span class=\"r\"><i class=\"h\"></i><i></i><i></i></span><span style=\"height:60px;border-radius:4px;background:repeating-linear-gradient(0deg,#E7EEF2 0 8px,#DCE6EC 8px 9px)\"></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w bk-zw\"><div><h2 class=\"bk-h2\">So finden Sie uns</h2><p class=\"bk-mut\" style=\"margin-top:8px\" translate=\"no\">Bickers Klebetechnik GmbH<br>Leopoldstraße 15, 45139 Essen</p><span class=\"bk-wbtn bk-l\" style=\"margin-top:14px\">Route in Google Maps</span></div><div class=\"bk-karte-ort\"></div></div></section>"
 },
 {
  "id": "messen",
  "kat": "news",
  "name": "Messetermine",
  "info": "Liste kommender Messen mit Datum, Ort und Stand. Abgelaufene Termine wandern automatisch in den Rückblick.",
  "v": "<div class=\"r\"><span class=\"kk\" style=\"border-left:3px solid #EC6500;display:grid;grid-template-columns:30% 1fr 20%;gap:4px;align-items:center\"><i class=\"h\" style=\"height:5px\"></i><i></i><i style=\"background:#E1F1FA;height:8px;border-radius:4px\"></i></span><span class=\"kk\" style=\"border-left:3px solid #EC6500;display:grid;grid-template-columns:30% 1fr 20%;gap:4px;align-items:center\"><i class=\"h\" style=\"height:5px\"></i><i></i><i style=\"background:#E1F1FA;height:8px;border-radius:4px\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Kommende Messen</h2><div class=\"bk-k\" style=\"margin-top:16px\"><div class=\"bk-messe\"><b>07.–13. Mai 2026</b><span><b>Interpack 2026</b><br><span class=\"bk-mut\" style=\"font-size:14px\">Düsseldorf</span></span><span class=\"bk-stand\">Halle 11 / A56</span></div><div class=\"bk-messe\"><b>19.–22. Mai 2026</b><span><b>FESPA Global Print Expo</b><br><span class=\"bk-mut\" style=\"font-size:14px\">Barcelona</span></span><span class=\"bk-stand\">Stand 3-A137</span></div></div></div></section>"
 },
 {
  "id": "ratgeber",
  "kat": "news",
  "name": "Ratgeber-Artikel",
  "info": "Vorschau auf Fachartikel mit Titel, Kurztext und „Artikel lesen“.",
  "v": "<div class=\"c3\"><span class=\"kk\"><i class=\"h\" style=\"height:5px\"></i><i></i><i style=\"width:50%;background:#00A6EB\"></i></span><span class=\"kk\"><i class=\"h\" style=\"height:5px\"></i><i></i><i style=\"width:50%;background:#00A6EB\"></i></span><span class=\"kk\"><i class=\"h\" style=\"height:5px\"></i><i></i><i style=\"width:50%;background:#00A6EB\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb bk-tint\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Ratgeber Klebetechnik</h2><div class=\"bk-k bk-k3\" style=\"margin-top:16px\"><div class=\"bk-karte\"><h3 style=\"font-size:17px\">Ab wann lohnt sich ein Klebeplotter?</h3><p>Stückzahl, Handaufwand und Personalkosten …</p><p style=\"color:var(--w-blue);font-weight:700;margin-top:8px\">Artikel lesen →</p></div><div class=\"bk-karte\"><h3 style=\"font-size:17px\">Heißleim oder Kaltleim?</h3><p>Stückzahl, Handaufwand und Personalkosten …</p><p style=\"color:var(--w-blue);font-weight:700;margin-top:8px\">Artikel lesen →</p></div><div class=\"bk-karte\"><h3 style=\"font-size:17px\">Klebeband oder Leim?</h3><p>Stückzahl, Handaufwand und Personalkosten …</p><p style=\"color:var(--w-blue);font-weight:700;margin-top:8px\">Artikel lesen →</p></div></div></div></section>"
 },
 {
  "id": "referenzen",
  "kat": "news",
  "name": "Referenzen",
  "info": "Kundenanwendungen mit Kennzahlen wie Zeitersparnis oder Amortisation.",
  "v": "<div class=\"c3\"><span class=\"kk\"><i class=\"h\" style=\"height:5px\"></i><i></i><span style=\"display:grid;grid-template-columns:1fr 1fr;gap:2px\"><i></i><i class=\"h\" style=\"height:4px\"></i></span></span><span class=\"kk\"><i class=\"h\" style=\"height:5px\"></i><i></i><span style=\"display:grid;grid-template-columns:1fr 1fr;gap:2px\"><i></i><i class=\"h\" style=\"height:4px\"></i></span></span><span class=\"kk\"><i class=\"h\" style=\"height:5px\"></i><i></i><span style=\"display:grid;grid-template-columns:1fr 1fr;gap:2px\"><i></i><i class=\"h\" style=\"height:4px\"></i></span></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Referenzen und Kundenanwendungen</h2><div class=\"bk-k bk-k3\" style=\"margin-top:16px\"><div class=\"bk-karte\"><h3 style=\"font-size:17px\">GLUEJET® seit über zehn Jahren im Dauerbetrieb</h3><p>Kunde, Anwendung und messbares Ergebnis.</p></div><div class=\"bk-karte\"><h3 style=\"font-size:17px\">Mehr Produktivität in der Verpackung</h3><p>Kunde, Anwendung und messbares Ergebnis.</p></div><div class=\"bk-karte\"><h3 style=\"font-size:17px\">Displayhersteller mit mehreren GLUEJET®</h3><p>Kunde, Anwendung und messbares Ergebnis.</p></div></div></div></section>"
 },
 {
  "id": "partner",
  "kat": "news",
  "name": "Partner-Logos",
  "info": "Logos von Partnern, laufen langsam durch.",
  "v": "<div class=\"c4\"><span class=\"kk\"><i class=\"h\" style=\"height:6px;width:70%;justify-self:center\"></i></span><span class=\"kk\"><i class=\"h\" style=\"height:6px;width:70%;justify-self:center\"></i></span><span class=\"kk\"><i class=\"h\" style=\"height:6px;width:70%;justify-self:center\"></i></span><span class=\"kk\"><i class=\"h\" style=\"height:6px;width:70%;justify-self:center\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Unsere geschätzten Partner</h2><div class=\"bk-logos\" style=\"margin-top:18px\"><span>JMP</span><span>LAMINA</span><span>NORDSON</span><span>MELER</span></div></div></section>"
 },
 {
  "id": "rechner",
  "kat": "news",
  "name": "Wirtschaftlichkeitsrechner",
  "info": "Rechner mit Schiebereglern und Ergebnis (Einsparung, Amortisation).",
  "v": "<div class=\"c2\"><span class=\"r\"><i style=\"background:linear-gradient(90deg,#00A6EB 55%,#C9D4DC 55%)\"></i><i style=\"background:linear-gradient(90deg,#00A6EB 55%,#C9D4DC 55%)\"></i><i style=\"background:linear-gradient(90deg,#00A6EB 55%,#C9D4DC 55%)\"></i><i style=\"background:linear-gradient(90deg,#00A6EB 55%,#C9D4DC 55%)\"></i></span><span style=\"height:60px;border-radius:4px;background:#005A88\"></span></div>",
  "d": 0,
  "html": "<section class=\"bkb bk-tint\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Was bringt die Automatisierung Ihres Klebeprozesses?</h2><div class=\"bk-rechner\" style=\"margin-top:18px\"><div class=\"bk-k\"><div class=\"bk-regler\"><span style=\"display:flex;justify-content:space-between\"><span>Verpackungszuschnitte pro Tag</span><b>400 Stück</b></span><i style=\"--p:55%\"></i></div><div class=\"bk-regler\"><span style=\"display:flex;justify-content:space-between\"><span>Manueller Aufwand je Stück</span><b>45 Sekunden</b></span><i style=\"--p:40%\"></i></div><div class=\"bk-regler\"><span style=\"display:flex;justify-content:space-between\"><span>Aufwand mit GLUEJET®</span><b>15 Sekunden</b></span><i style=\"--p:20%\"></i></div><div class=\"bk-regler\"><span style=\"display:flex;justify-content:space-between\"><span>Personalkosten pro Stunde</span><b>35 €</b></span><i style=\"--p:35%\"></i></div></div><div class=\"bk-ergebnis\"><span>Einsparpotenzial pro Jahr</span><b>23.333 €</b><span>Rechnerische Amortisation: 41 Monate</span></div></div></div></section>"
 },
 {
  "id": "text",
  "kat": "text",
  "name": "Überschrift & Text",
  "info": "Einfacher Abschnitt mit Überschrift und Absatz.",
  "v": "<div class=\"r\"><i class=\"h\"></i><i></i><i></i><i style=\"width:60%\"></i></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\" style=\"max-width:820px\"><h2 class=\"bk-h2\">Neue Überschrift</h2><p class=\"bk-mut\">Hier steht Ihr Text. Doppelklicken, um ihn zu bearbeiten.</p></div></section>"
 },
 {
  "id": "zweispaltig",
  "kat": "text",
  "name": "Text in zwei Spalten",
  "info": "Zwei Textspalten nebeneinander.",
  "v": "<div class=\"c2\"><span class=\"r\"><i class=\"h\"></i><i></i><i></i></span><span class=\"r\"><i class=\"h\"></i><i></i><i></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w bk-zw\" style=\"align-items:start\"><div><h3 class=\"bk-h2\">Zwischenüberschrift</h3><p class=\"bk-mut\">Text der Spalte. Doppelklicken zum Bearbeiten.</p></div><div><h3 class=\"bk-h2\">Zwischenüberschrift</h3><p class=\"bk-mut\">Text der Spalte. Doppelklicken zum Bearbeiten.</p></div></div></section>"
 },
 {
  "id": "liste",
  "kat": "text",
  "name": "Aufzählung mit Häkchen",
  "info": "Liste mit Häkchen, z. B. Vorteile oder Leistungen.",
  "v": "<div class=\"r\"><i class=\"h\" style=\"width:45%\"></i><span style=\"display:grid;grid-template-columns:8px 1fr;gap:4px;align-items:center\"><span style=\"height:8px;background:#EC6500;border-radius:50%\"></span><i></i></span><span style=\"display:grid;grid-template-columns:8px 1fr;gap:4px;align-items:center\"><span style=\"height:8px;background:#EC6500;border-radius:50%\"></span><i></i></span><span style=\"display:grid;grid-template-columns:8px 1fr;gap:4px;align-items:center\"><span style=\"height:8px;background:#EC6500;border-radius:50%\"></span><i></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Was wir für Sie übernehmen</h2><ul class=\"bk-check\" style=\"color:var(--w-ink)\"><li>Musterverklebung und Vorführung</li><li>Installation und Einweisung</li><li>Integrierte Fernwartung</li><li>Wartung und Reparatur</li></ul></div></section>"
 },
 {
  "id": "zitat",
  "kat": "text",
  "name": "Hervorhebung / Zitat",
  "info": "Ein großer Satz in der Mitte, z. B. ein Leitsatz oder Kundenzitat.",
  "v": "<div class=\"r\" style=\"justify-items:center\"><i class=\"h\" style=\"width:80%\"></i><i class=\"h\" style=\"width:60%\"></i><i style=\"width:30%\"></i></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><p class=\"bk-zitat\">„Entwickelt für Jahrzehnte. Gebaut für die Praxis.“</p></div></section>"
 },
 {
  "id": "tabelle",
  "kat": "text",
  "name": "Tabelle",
  "info": "Freie Tabelle mit Kopfzeile.",
  "v": "<span class=\"kk\"><span style=\"display:grid;grid-template-columns:1fr 1fr 1fr;gap:3px\"><i class=\"h\" style=\"height:5px\"></i><i class=\"h\" style=\"height:5px\"></i><i class=\"h\" style=\"height:5px\"></i><i></i><i></i><i></i><i></i><i></i><i></i></span></span>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><table class=\"bk-tab\"><thead><tr><th>Spalte 1</th><th>Spalte 2</th><th>Spalte 3</th></tr></thead><tbody><tr><td>Inhalt</td><td>Inhalt</td><td>Inhalt</td></tr><tr><td>Inhalt</td><td>Inhalt</td><td>Inhalt</td></tr></tbody></table></div></section>"
 },
 {
  "id": "bildtext",
  "kat": "medien",
  "name": "Bild & Text",
  "info": "Bild auf einer Seite, Text mit Schaltfläche auf der anderen.",
  "v": "<div class=\"c2\"><span class=\"b\" style=\"height:64px\"></span><span class=\"r\"><i class=\"h\"></i><i></i><i></i><i class=\"o\"></i></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w bk-zw\"><div class=\"bk-bild\"><img src=\"img/gluejet-halle.jpg\" alt=\"\" loading=\"lazy\"></div><div><h2 class=\"bk-h2\">Musterverklebung mit Ihrem Material</h2><p class=\"bk-mut\">Wir verkleben Ihre Musterteile mit passendem Klebstoff, per Einsendung oder live im Showroom.</p><span class=\"bk-wbtn\" style=\"margin-top:16px\">Mehr erfahren</span></div></div></section>"
 },
 {
  "id": "bild",
  "kat": "medien",
  "name": "Großes Bild",
  "info": "Ein Bild über die volle Breite, optional mit Bildunterschrift.",
  "v": "<span class=\"b\" style=\"height:70px\"></span>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><div class=\"bk-bild\" style=\"aspect-ratio:21/8\"><img src=\"img/tapejet-halle.jpg\" alt=\"\" loading=\"lazy\"></div></div></section>"
 },
 {
  "id": "galerie",
  "kat": "medien",
  "name": "Bildergalerie",
  "info": "Bilderleiste mit Großansicht beim Anklicken.",
  "v": "<div class=\"c4\"><span class=\"b\" style=\"height:44px\"></span><span class=\"b\" style=\"height:44px\"></span><span class=\"b\" style=\"height:44px\"></span><span class=\"b\" style=\"height:44px\"></span></div>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\"><h2 class=\"bk-h2\">Der GLUEJET® in Aktion</h2><div class=\"bk-gal\" style=\"margin-top:16px\"><div class=\"bk-bild\"><img src=\"img/plotter.webp\" alt=\"\" loading=\"lazy\"></div><div class=\"bk-bild\"><img src=\"img/gluejet-halle.jpg\" alt=\"\" loading=\"lazy\"></div><div class=\"bk-bild\"><img src=\"img/tapejet.webp\" alt=\"\" loading=\"lazy\"></div><div class=\"bk-bild\"><img src=\"img/guns-hd.webp\" alt=\"\" loading=\"lazy\"></div><div class=\"bk-bild\"><img src=\"img/duesen.webp\" alt=\"\" loading=\"lazy\"></div></div></div></section>"
 },
 {
  "id": "video",
  "kat": "medien",
  "name": "Video",
  "info": "YouTube-Video mit Vorschaubild.",
  "v": "<span class=\"b\" style=\"height:70px;background:linear-gradient(140deg,#1C3B52,#0B1C28);display:grid;place-items:center;color:#fff\">▶</span>",
  "d": 0,
  "html": "<section class=\"bkb\"><div class=\"bk-w\" style=\"max-width:860px\"><div class=\"bk-vid\">▶</div></div></section>"
 },
 {
  "id": "button",
  "kat": "gestaltung",
  "name": "Schaltfläche",
  "info": "Einzelne Schaltfläche, z. B. „Angebot anfragen“.",
  "v": "<div style=\"display:grid;place-items:center\"><i class=\"o\" style=\"width:40%;height:14px\"></i></div>",
  "d": 0,
  "html": "<section class=\"bkb\" style=\"padding:24px 0\"><div class=\"bk-w\" style=\"text-align:center\"><span class=\"bk-wbtn\"></span></div></section>"
 },
 {
  "id": "trenner",
  "kat": "gestaltung",
  "name": "Trennlinie",
  "info": "Dünne Linie zwischen zwei Abschnitten.",
  "v": "<i style=\"height:1px;background:#C9D4DC\"></i>",
  "d": 0,
  "html": "<section class=\"bkb\" style=\"padding:16px 0\"><div class=\"bk-trenner\"></div></section>"
 },
 {
  "id": "abstand",
  "kat": "gestaltung",
  "name": "Abstand",
  "info": "Leerer Raum, Höhe einstellbar.",
  "v": "<i style=\"height:0;border-top:1px dashed #C9D4DC;background:none\"></i>",
  "d": 0,
  "html": "<section class=\"bkb\" style=\"padding:28px 0\"></section>"
 }
];
