/* Grunddaten: Stationen, Rezepte (DATA/DATA2), Volumen, Standardzustand */
"use strict";
const KEY = "sg_state_v2";
/* Handel steht ganz hinten (Alex, 12/2026: wird noch nicht genutzt) */
const TABS = [["ship","🛠️ Schiffe & Fitting"],["inv","📦 Mein Inventar"],["make","🏭 Herstellen"],["colony","🌱 Kolonie"],["prices","🏷️ Markt & Preise"],["trade","💱 Handel"],["data","💾 Daten"]];
const CATS = ["Erz","Zwischenprodukt","Endprodukt","Treibstoff"];
const nf = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 2});
const fmt = n => nf.format(n), money = n => fmt(Math.abs(n) >= 10 ? Math.round(n) : n) + " Cr";  /* Beträge ab 10 Cr auf ganze Credits */
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const uid = p => p + Math.random().toString(36).slice(2, 8);

/* Sternsysteme seit Staffel 2 (Spielversion 0.7, 17.12.2026): ein Stationsmarkt je System, Reihenfolge grob nach Entfernung
   von tau Ceti. Die Hauptstationen heißen Mistral, Passat, Levante, Zonda, Sky City, Harmattan, Pampero, Scirocco, Tramontana;
   im Rechner heißt jede Station wie ihr System. */
const STATIONS = [
  {id:"tau", name:"tau Ceti", system:"tau Ceti"},
  {id:"alp", name:"Alpha Centauri", system:"Alpha Centauri"},
  {id:"eri40", name:"40 Eridani B", system:"40 Eridani B"},
  {id:"sir", name:"Sirius", system:"Sirius"},
  {id:"pro", name:"Procyon", system:"Procyon"},
  {id:"aus", name:"Austrini", system:"Austrini"},
  {id:"wolf", name:"Wolf 359", system:"Wolf 359"},
  {id:"epseri", name:"epsilon Eridani", system:"epsilon Eridani"},
  {id:"luy", name:"Luytens Stern", system:"Luytens Stern"}
];
const OLD_STATIONS = 'lev|Levante|System 1;sky|Sky City|System 2;sci|Scirocco|System 3';
function defaults() {
  const t = Date.now(), {goods, recipes} = parseData();
  return {
    dataVer: DATA_VER,
    goods,
    stations: STATIONS.map(s => ({...s})),
    prices: {},
    recipes,
    settings: {cargo: 100, travel: {}},
    mode: {}
  };
}
const WH = {F:'Fabrik', R:'Raffinerie', RB:'Raffinerie/Bordschmelze', L:'Labor', E:'Raffinerie', B:'Schmelze an Bord', W:'Werft'};
/* Rezepte nach dem inoffiziellen Fan-Wiki (Auswahl, Mengen bei voller Ausbeute).
   Format: Ergebnis[#Variante]|Ort|Sekunden|Ausbeute|Gebühr in Cr je Durchgang|Zutat:Menge,…
   Die letzten neun Zeilen (Baupläne, Sprungantrieb I, Märzbach in der Werft) stammen aus den Spieldaten (catalog.js).
   Abgeglichen mit den Spieldaten 0.7.2 (18.12.2026): alle Rezepte gleich bis auf Sprungantrieb I (Gebühr 14.900 statt 38.500),
   Märzbach (mehr Zutaten) und neu Frachtkiste, Tarnfeld, Täuschkörper, Warp-Reparaturmodul; Bausätze und Deuterium auch in Sirius. */
const DATA = `Treibstoff (CO/O₂)#Bio|E|6|7|70|Weizenschrot:1,Wasser:1
Treibstoff (CO/O₂)#Kohlenstoff|E|15|18|180|Kohlenstoff:4,Sauerstoff:6
Deuterium|E|180|5|1350|Wasser:120|40 Eridani B, Sirius
Fokuslinse|E|60|5|290|Silizium:12
Sprungtank, gefüllt|E|60|1|1642|Deuterium:4,Helium-3:2,Sprungtank:1
Photozellen|F|30|2|0|Silizium:3,Aluminium:1
Schaltkreise|F|30|2|0|Silizium:3,Nickel:1
Speicherzellen|F|30|2|0|Nickel:2,Kohlenstoff:2
Spulen|F|30|2|0|Leiterkabel:3,Nickel:1
Leiterkabel#Eisen|F|30|4|0|Eisen:3,Nickel:1
Leiterkabel#Aluminium|F|30|4|0|Aluminium:3,Eisen:1
Düsen|F|30|2|0|Nickel:2,Kohlenstoff:1,Aluminium:1
Läufe|F|45|2|0|Eisen:6,Nickel:2
Träger|F|30|2|0|Eisen:4,Kohlenstoff:1,Sauerstoff:1
Strukturplatten#Pressen|F|30|2|0|Schlacke:8,Eisen:2
Strukturplatten#Hanf|F|15|1|0|Hanf:1,Schlacke:2
Steuereinheit|F|90|1|0|Schaltkreise:2,Leiterkabel:1,Silizium:2
Energieblock|F|90|1|0|Speicherzellen:2,Photozellen:1,Nickel:1
Antriebskern|F|90|1|0|Eisen:8,Nickel:4,Leiterkabel:2
Rumpfsegment|F|90|1|0|Strukturplatten:6,Träger:3,Leiterkabel:2
Harte Fokuslinse|F|60|2|0|Silizium:4,Kohlenstoff:2
Präzisionslinse|F|60|2|0|Silizium:6,Aluminium:2
Sprungtank|F|120|6|0|Aluminium:20,Eisen:5
Strukturpaste|F|60|4|0|Eisen:3,Kohlenstoff:2,Schwefel:1,Schlacke:2
Geschosse (Eisenkern)|F|30|50|0|Eisen:2,Nickel:1
Naniten-Paste|L|60|4|0|Strukturpaste:2,Schaltkreise:1,Silizium:2,Wasser:2
Solarzelle I|F|120|1|0|Photozellen:18,Silizium:30,Eisen:12
Antrieb I|F|60|1|0|Eisen:8,Leiterkabel:1
Antrieb II|F|180|1|29900|Antriebskern:3,Steuereinheit:6,Eisen:36,Nickel:12
Batterie I|F|60|1|5900|Nickel:6,Speicherzellen:3
Bergbaulaser I|F|60|1|4700|Silizium:12,Eisen:12,Schaltkreise:3
Bergbaulaser II|F|180|1|28900|Steuereinheit:6,Silizium:24,Nickel:18,Wasser:60
Ionenkanone I|F|120|1|14800|Eisen:18,Leiterkabel:6,Speicherzellen:3
Railgun I|F|120|1|12600|Eisen:30,Nickel:12,Leiterkabel:3
Railgun II|F|180|1|37000|Läufe:4,Spulen:4,Träger:2,Steuereinheit:1,Wasser:75
Panzerplatte I|F|60|1|2400|Strukturplatten:10,Eisen:50,Nickel:8
Panzerplatte II|F|180|1|24000|Rumpfsegment:2,Eisen:100,Nickel:30,Kohlenstoff:10,Wasser:50
Frachtraumerweiterung I|F|60|1|2400|Eisen:40,Aluminium:12
Frachtraumerweiterung II|F|180|1|31800|Steuereinheit:3,Eisen:90,Aluminium:36
Frachtcontainer S|F|60|1|0|Aluminium:8,Eisen:3
Frachtcontainer M|F|120|1|0|Aluminium:28,Eisen:9
Frachtcontainer L|F|240|1|0|Aluminium:70,Eisen:20,Steuereinheit:1
Sicherheitscontainer S|F|90|1|0|Frachtcontainer S:1,Schaltkreise:2,Strukturplatten:4
Sicherheitscontainer M|F|180|1|0|Frachtcontainer M:1,Schaltkreise:4,Strukturplatten:12
Sicherheitscontainer L|F|300|1|0|Frachtcontainer L:1,Schaltkreise:8,Strukturplatten:30
Frachtkiste|F|120|1|9500|Sicherheitscontainer S:1,Strukturplatten:8,Schaltkreise:2
Tarnfeld|F|60|1|2400|Spulen:2,Schaltkreise:2,Aluminium:10
Täuschkörper|F|60|1|2400|Schaltkreise:2,Aluminium:10,Schwefel:10
Warp-Reparaturmodul|F|120|1|200|Antriebskern:1,Steuereinheit:2,Energieblock:2,Deuterium:1,Spulen:2,Schaltkreise:2
Kabelbaum S I|F|60|1|0|Eisen:4,Leiterkabel:1
Kabelbaum M I|F|90|1|8000|Eisen:20,Leiterkabel:12
Kabelbaum L I|F|90|1|15000|Eisen:40,Leiterkabel:24
Kühlkörper I|F|60|1|2400|Aluminium:30,Leiterkabel:8
Nachbrenner|F|60|1|2400|Eisen:30,Nickel:10,Leiterkabel:8
Schubverstärker|F|60|1|2400|Eisen:30,Nickel:10,Leiterkabel:6
Zielrechner|F|90|1|2400|Schaltkreise:4,Silizium:20,Aluminium:6
Nachführrechner|F|90|1|2400|Schaltkreise:4,Silizium:20,Aluminium:6
Strukturverstärkung|F|60|1|2400|Eisen:50,Aluminium:10
Schmelze an Bord I|F|60|1|3600|Eisen:30,Kohlenstoff:12
Waffenverstärker|F|90|1|2400|Schaltkreise:3,Leiterkabel:6,Eisen:10
Warp-Stabilisator|F|60|1|2400|Eisen:30,Nickel:10,Schaltkreise:1
Railgun-Stabilisator|F|60|1|2400|Eisen:30,Nickel:10,Schaltkreise:1
Raketenlenkung|F|60|1|2400|Schaltkreise:3,Silizium:15,Aluminium:10
Abbauverstärker|F|90|1|2400|Schaltkreise:3,Fokuslinse:2,Silizium:15
Nanitenreparatur|F|90|1|2400|Schaltkreise:3,Silizium:15,Eisen:20
Warp-Störer I|F|90|1|2400|Leiterkabel:12,Schaltkreise:3,Eisen:20
Ionenfokussierer|F|60|1|2400|Fokuslinse:2,Schaltkreise:2,Silizium:10
Resistenzbeschichtung Ballistik I|F|60|1|2400|Eisen:40,Nickel:10
Resistenzbeschichtung Antimaterie I|F|60|1|2400|Eisen:40,Kohlenstoff:10
Leichtbaustreben|F|60|1|2400|Kohlenstoff:40,Aluminium:15
AM-Raketenwerfer I|F|180|1|10700|Eisen:24,Schaltkreise:6,Steuereinheit:3
AM-Raketenwerfer II|F|180|1|40000|Läufe:3,Düsen:4,Steuereinheit:3,Eisen:20
Falke|F|60|5|0|Eisen:1,Speicherzellen:1,Treibstoff (CO/O₂):2,Schwefel:2
Ausrichthilfe|F|60|1|2400|Schaltkreise:2,Aluminium:20,Eisen:10
Batterie II|F|120|1|27000|Energieblock:9,Eisen:12,Nickel:9,Schwefel:12,Wasser:55
Dynamo-Regler|F|60|1|2400|Leiterkabel:12,Schaltkreise:2,Eisen:10
Energieverstärker|F|60|1|2400|Spulen:2,Leiterkabel:4,Schaltkreise:1
Großer Sammler|F|90|1|2400|Rumpfsegment:1,Düsen:2,Spulen:2
Ionenkanone II|F|180|1|33600|Emitter:2,Spulen:3,Energieblock:1,Eisen:20,Wasser:70
Emitter|F|45|1|0|Alien-Kristall:1,Aluminium:2,Fokuslinse:1
Kabelbaum L II|F|180|1|60000|Eisen:80,Leiterkabel:48,Steuereinheit:1
Kabelbaum M II|F|180|1|43200|Eisen:40,Leiterkabel:24,Steuereinheit:1
Kabelbaum S II|F|120|1|43200|Eisen:30,Leiterkabel:24
Reichweitenverstärker|F|60|1|2400|Fokuslinse:2,Schaltkreise:1,Aluminium:15
Resistenzbeschichtung Antimaterie II|F|180|1|30000|Eisen:100,Kohlenstoff:30,Steuereinheit:1
Resistenzbeschichtung Ballistik II|F|180|1|30000|Eisen:100,Nickel:30,Steuereinheit:1
Resistenzbeschichtung Ionen I|F|60|1|2400|Eisen:40,Alien-Kristall:10
Schrottschneider|F|60|1|7300|Düsen:2,Spulen:2,Schaltkreise:2,Eisen:12
Stasis-Netz|F|60|1|2400|Leiterkabel:10,Schaltkreise:2,Eisen:15
Zielmarkierer|F|60|1|2400|Fokuslinse:1,Schaltkreise:2,Aluminium:10
Deflektor-Härter|F|90|1|2400|Alien-Kristall:10,Schaltkreise:2,Eisen:10
Deflektor-Taktgeber|F|90|1|2400|Alien-Kristall:6,Schaltkreise:2,Leiterkabel:4
Deflektorverstärker I|F|90|1|2400|Alien-Kristall:8,Schaltkreise:1,Eisen:10
Deflektor-Modul I|F|180|1|0|Alien-Kristall:20,Schaltkreise:2,Energieblock:1
Geschosse (Eisenkern)#Metallsplitter|F|30|50|0|Metallsplitter:3
Abbau-Fahrzeug|F|120|1|11700|Spulen:3,Speicherzellen:3,Träger:3|40 Eridani B, Sirius
Forschungsstation|F|480|1|46200|Schaltkreise:20,Spulen:10,Träger:10|40 Eridani B, Sirius
Gangknoten|F|30|1|2640|Strukturplatten:2,Träger:2|40 Eridani B, Sirius
Gangstück|F|10|1|40|Strukturplatten:1,Silizium:1|40 Eridani B, Sirius
Gewächshaus|F|720|1|68500|Strukturplatten:27,Träger:27,Silizium:54|40 Eridani B, Sirius
Insektenfarm|F|360|1|34400|Strukturplatten:39,Leiterkabel:20|40 Eridani B, Sirius
Klonkammer|F|180|1|17200|Speicherzellen:9,Strukturplatten:9|40 Eridani B, Sirius
Klonzentrum|F|720|1|63800|Schaltkreise:40,Speicherzellen:20,Xeno-Resonator:1,Biomasse-Startkultur:1|40 Eridani B, Sirius
Luftkuppel|F|120|1|11500|Strukturplatten:8,Silizium:16|40 Eridani B, Sirius
Mischanlage|F|240|1|23000|Spulen:9,Strukturplatten:19|40 Eridani B, Sirius
Mühle|F|180|1|17400|Spulen:7,Träger:7|40 Eridani B, Sirius
Solarfeld|F|180|1|17100|Photozellen:16,Leiterkabel:5|40 Eridani B, Sirius
Verwaltungszentrum|F|720|1|68700|Strukturplatten:40,Träger:20,Schaltkreise:20|40 Eridani B, Sirius
Wasserpumpe|F|480|1|45500|Düsen:15,Spulen:15,Strukturplatten:15|40 Eridani B, Sirius
Fokuslinse#Bord|B|180|4|0|Silizium:12
Treibstoff (CO/O₂)#Bord|B|45|14|0|Kohlenstoff:4,Sauerstoff:6
Ionenkanone I#Reparatur|F|120|1|9000|Beschädigte Ionenkanone I:1,Emitter:1,Spulen:2
Abwehr-Booster|L|60|1|0|Heilkraut:7,Wasser:7
Angriffs-Booster|L|60|1|0|Heilkraut:7,Wasser:7
Bergbau-Booster|L|60|1|0|Heilkraut:7,Wasser:7
Flug-Booster|L|60|1|0|Heilkraut:7,Wasser:7
Medizinkiste|L|60|3|0|Heilkraut:7,Wasser:7
Erd-Whisky|L|60|1|0|Weizenschrot:3,Wasser:7
Biomasse-Startkultur|L|60|1|0|Protein:16,Arbeitsklon:16,Heilkraut:3
Sprungantrieb I|F|600|1|14900|Bauplan Sprungantrieb:1,Antriebskern:3,Steuereinheit:3,Energieblock:1,Metallsplitter:4,Deuterium:6,Helium-3:3
Deflektorverstärker II|F|180|1|30000|Alien-Bauplan Deflektorverstärker II:1,Alien-Bruchstück:1,Alien-Kristall:20,Schaltkreise:3,Steuereinheit:2
Resistenzbeschichtung Ionen II|F|180|1|30000|Alien-Bauplan Resistenzbeschichtung Ionen II:1,Alien-Bruchstück:1,Eisen:100,Alien-Kristall:30,Steuereinheit:1
Deflektor-Modul II|F|240|1|30000|Alien-Bauplan Deflektor-Modul II:1,Alien-Bruchstück:1,Alien-Kristall:30,Emitter:2,Energieblock:2
Langrohr-Ionenkanone|F|240|1|40000|Bauplan Langrohr-Ionenkanone:1,Metallsplitter:10,Emitter:2,Läufe:3,Energieblock:1
Kühlkörper II|F|180|1|24000|Bauplan Kühlkörper II:1,Metallsplitter:10,Aluminium:40,Spulen:4,Wasser:50
Warp-Störer II|F|240|1|35000|Bauplan Warp-Störer II:1,Metallsplitter:15,Spulen:4,Steuereinheit:2,Schaltkreise:3,Xeno-Datenkern:1
Deflektor-Nachlader|F|240|1|40000|Bauplan Deflektor-Nachlader:1,Metallsplitter:15,Alien-Kristall:25,Energieblock:2,Emitter:2
Märzbach|W|3600|1|0|Bauplan Märzbach:1,Rumpfsegment:143,Energieblock:308,Antriebskern:196,Steuereinheit:366,Deuterium:974,Helium-3:1052,Alien-Bruchstück:19|Procyon`;
/* Raffinerie-Schmelzrezepte mit mehreren Outputs (exakte Spielwerte, keine Ausbeute-Abzüge mehr).
   Format: Name|Sekunden|Gebühr Cr|Zutat:Menge|Ergebnis:Menge,Ergebnis:Menge,… */
const DATA2 = `Silikatgestein schmelzen|60|649|Silikatgestein:60|Silizium:16,Sauerstoff:21,Aluminium:5,Schlacke:10
Rohschrott schmelzen|120|1164|Rohschrott:120|Eisen:37,Aluminium:10,Nickel:5,Schlacke:27
Große Schrottteile zerlegen und schmelzen|60|1463|Große Schrottteile:20|Eisen:32,Nickel:10,Aluminium:7,Leiterkabel:9
Eisen-Nickel-Erz schmelzen|40|722|Eisen-Nickel-Erz:40|Eisen:25,Nickel:7
Kohlenstoff gewinnen|40|505|Kohlenstoff-Erz:40|Kohlenstoff:21,Schwefel:5
Kometeneis schmelzen|15|168|Kometeneis:20|Wasser:14
Helium-3 herauslösen|90|1634|Helium-3-Erz:60|Helium-3:5,Wasser:32
Metallsplitter einschmelzen|30|518|Metallsplitter:30|Eisen:18,Nickel:5
Große Schrottteile (Bord)|180|0|Große Schrottteile:20|Eisen:25,Nickel:8,Aluminium:5,Leiterkabel:7|B
Kohlenstoff gewinnen (Bord)|120|0|Kohlenstoff-Erz:40|Kohlenstoff:16,Schwefel:4|B
Kometeneis schmelzen (Bord)|45|0|Kometeneis:20|Wasser:11|B
Rohschrott schmelzen (Bord)|360|0|Rohschrott:120|Eisen:29,Aluminium:8,Nickel:4,Schlacke:21|B
Silikatgestein schmelzen (Bord)|180|0|Silikatgestein:60|Silizium:12,Sauerstoff:16,Aluminium:4,Schlacke:8|B
Alien-Kristallsplitter sortieren|60|0|Alien-Kristallsplitter:20|Metallsplitter:3,Alien-Kristall:1|F
Beschädigte Ionenkanone I zerlegen|60|0|Beschädigte Ionenkanone I:1|Emitter:1,Spulen:2,Eisen:10|F
Wrackteile zerlegen|60|0|Wrackteile:1|Strukturplatten:4,Träger:2,Leiterkabel:3|F
Saatgut-Tresor öffnen|10|0|Saatgut-Tresor:1|Hanfsamen:1,Weizensaat:1,Heilkrautsamen:1|F`;
/* Datenstand: bei älterem Speicherstand bleiben Preise, Stationen, Einstellungen und eigene Rezepte erhalten;
   Standard-Rezepte werden erneuert und neue Waren ergänzt. */
const DATA_VER = 9;
/* Volumen in m³ je Einheit laut Fan-Wiki (Item-Seiten, abgerufen 12/2026), für alle Wiki-Waren.
   Fehlt eine Ware hier (z. B. neu im Spiel), gilt der Platzhalter 1 m³ und „Preise“ markiert sie mit „(geschätzt)“. */
const VOL = {'Alien-Bauplan Deflektorverstärker II': 0.1, 'Alien-Bauplan Resistenzbeschichtung Ionen II': 0.1, 'Alien-Bauplan Deflektor-Modul II': 0.1, 'Bauplan Sprungantrieb': 0.1, 'Bauplan Langrohr-Ionenkanone': 0.1, 'Bauplan Kühlkörper II': 0.1, 'Bauplan Warp-Störer II': 0.1, 'Bauplan Deflektor-Nachlader': 0.1, 'Bauplan Märzbach': 0.1, 'Märzbach': 1500, 'Abbau-Fahrzeug': 15.1, 'Abbauverstärker': 4, 'Abwehr-Booster': 0.01, 'Alien-Bruchstück': 0.06, 'Alien-Kristall': 0.04, 'Alien-Kristallsplitter': 0.05, 'Aluminium': 0.2, 'AM-Raketenwerfer I': 10, 'AM-Raketenwerfer II': 11, 'Angriffs-Booster': 0.01, 'Antrieb I': 4, 'Antrieb II': 4, 'Antriebskern': 1, 'Arbeitsklon': 2, 'Ausrichthilfe': 4, 'Batterie I': 2, 'Batterie II': 2, 'Bergbau-Booster': 0.01, 'Bergbaulaser I': 5, 'Bergbaulaser II': 5, 'Beschädigte Ionenkanone I': 6, 'Biomasse-Startkultur': 0.2, 'Deflektor-Härter': 5, 'Deflektor-Modul I': 5, 'Deflektor-Taktgeber': 4, 'Deflektorverstärker I': 5, 'Deuterium': 0.2, 'Dynamo-Regler': 4, 'Dünger': 0.5, 'Düsen': 0.3, 'Echter Kaffee': 0.5, 'Eingeschlossenes Gas': 0.5, 'Eisen': 0.15, 'Eisen-Nickel-Erz': 1, 'Emitter': 0.2, 'Energieblock': 0.8, 'Energieverstärker': 3, 'Erd-Whisky': 1, 'Falke': 0.5, 'Flug-Booster': 0.01, 'Flugschreiber': 2, 'Fokuslinse': 0.05, 'Forschungsstation': 60.5, 'Frachtcontainer L': 150, 'Frachtcontainer M': 60, 'Frachtcontainer S': 20, 'Frachtraumerweiterung I': 5, 'Frachtraumerweiterung II': 8, 'Fruchtbare Erde': 1, 'Gangknoten': 3.8, 'Gangstück': 0.4, 'Geschosse (Eisenkern)': 0.01, 'Gewächshaus': 90.8, 'Große Schrottteile': 2, 'Großer Sammler': 8, 'Hanf': 1, 'Hanfsamen': 0.02, 'Harte Fokuslinse': 0.05, 'Heilkraut': 0.5, 'Heilkrautsamen': 0.02, 'Helium-3': 0.2, 'Helium-3-Erz': 1, 'Insektenfarm': 45.4, 'Ionenfokussierer': 4, 'Ionenkanone I': 6, 'Ionenkanone II': 7, 'Kabelbaum L I': 3, 'Kabelbaum L II': 3, 'Kabelbaum M I': 2, 'Kabelbaum M II': 2, 'Kabelbaum S I': 1, 'Kabelbaum S II': 1, 'Klonkammer': 22.7, 'Klonzentrum': 90.8, 'Kohlenstoff': 0.45, 'Kohlenstoff-Erz': 1, 'Kometeneis': 1, 'Kristallgeode': 1, 'Kühlkörper I': 5, 'Leichtbaustreben': 4, 'Leiterkabel': 0.2, 'Luftkuppel': 15.1, 'Läufe': 0.4, 'Medizinkiste': 0.5, 'Metallsplitter': 0.05, 'Meteoriteneisen': 1, 'Mischanlage': 30.3, 'Mühle': 22.7, 'Nachbrenner': 5, 'Nachführrechner': 3, 'Naniten-Paste': 0.5, 'Nanitenreparatur': 6, 'Nickel': 0.15, 'Panzerplatte I': 10, 'Panzerplatte II': 14, 'Papierbuch': 0.3, 'Pflanzenreste': 1, 'Photozellen': 0.2, 'Protein': 0.2, 'Präzisionslinse': 0.05, 'Railgun I': 8, 'Railgun II': 9, 'Railgun-Stabilisator': 4, 'Raketenlenkung': 4, 'Reichweitenverstärker': 4, 'Resistenzbeschichtung Antimaterie I': 5, 'Resistenzbeschichtung Antimaterie II': 5, 'Resistenzbeschichtung Ballistik I': 5, 'Resistenzbeschichtung Ballistik II': 5, 'Resistenzbeschichtung Ionen I': 5, 'Rohboden': 1, 'Rohschrott': 1, 'Rumpfsegment': 4, 'Saatgut-Tresor': 0.5, 'Sauerstoff': 0.5, 'Schallplatte': 0.3, 'Schaltkreise': 0.1, 'Schlacke': 0.3, 'Schmelze an Bord I': 6, 'Schrottschneider': 5, 'Schubverstärker': 5, 'Schwefel': 0.3, 'Sicherheitscontainer L': 170, 'Sicherheitscontainer M': 70, 'Sicherheitscontainer S': 25, 'Silikatgestein': 1, 'Silizium': 0.4, 'Solarfeld': 22.7, 'Solarzelle I': 3, 'Speicherzellen': 0.2, 'Sprungtank': 3.3, 'Sprungtank, gefüllt': 3.3, 'Spulen': 0.2, 'Stasis-Netz': 5, 'Sternenstaub-Phiole': 0.2, 'Steuereinheit': 0.5, 'Stilles Auge': 0.3, 'Strukturpaste': 2, 'Strukturplatten': 0.5, 'Strukturverstärkung': 8, 'Treibstoff (CO/O₂)': 0.1, 'Träger': 0.6, 'Versiegelte Frachtkapsel': 1, 'Verwaltungszentrum': 90.8, 'Waffenverstärker': 4, 'Warp-Stabilisator': 4, 'Warp-Störer I': 6, 'Wasser': 1, 'Wasserpumpe': 60.5, 'Weizen': 0.5, 'Weizensaat': 0.02, 'Weizenschrot': 0.5, 'Wrackteile': 2, 'Xeno-Datenkern': 0.3, 'Xeno-Glyphenplatte': 1, 'Xeno-Kondensator': 0.5, 'Xeno-Resonator': 0.5, 'Zielmarkierer': 4, 'Zielrechner': 3};
/* Handelswaren, Loot und Kolonie-Waren aus dem Wiki (ohne eigenes Rezept), damit sie im Inventar erkannt werden */
const EXTRA = ['Echter Kaffee', 'Eingeschlossenes Gas', 'Flugschreiber', 'Kristallgeode', 'Meteoriteneisen', 'Papierbuch', 'Schallplatte', 'Sternenstaub-Phiole', 'Stilles Auge', 'Versiegelte Frachtkapsel', 'Xeno-Glyphenplatte', 'Xeno-Kondensator', 'Xeno-Datenkern', 'Alien-Bruchstück', 'Dünger', 'Fruchtbare Erde', 'Pflanzenreste', 'Rohboden', 'Weizen',
  /* neu in Staffel 2 (Spieldaten 0.7) */ 'Funkelstern', 'Weihnachtspäckchen', 'Frachtdaten'];
function migrate(s) {
  const d = defaults(), have = new Set((s.goods || []).map(g => g.id));
  return {...d, ...s, dataVer: DATA_VER,
    goods: [...(s.goods || []).map(g => { const v = CAT_VOL[g.id] ?? VOL[g.id]; return v && (g.vol === 1 || g.id === g.name) ? {...g, vol: v} : g; }), ...d.goods.filter(g => !have.has(g.id))],
    /* neue Systeme (Staffel 2) ergänzen, eigene Stationen bleiben */
    stations: [...STATIONS.map(x => ({...x})), ...(s.stations || []).filter(x => !STATIONS.some(y => y.id === x.id))],
    recipes: [...d.recipes, ...(s.recipes || []).filter(r => !/^(r|d|dm)\d{1,3}$/.test(r.id))]};
}
function parseData() {
  const recipes = [], used = new Set(), made = new Set(), ores = new Set();
  DATA.trim().split('\n').forEach((ln, i) => {
    const [o, w, s, y, fee, ing, sys] = ln.split('|'), out = o.split('#')[0];
    const ings = ing.split(',').map(x => { const [g, q] = x.split(':'); return {good:g, qty:+q}; });
    ings.forEach(x => used.add(x.good)); made.add(out);
    recipes.push({id:'d' + i, out, label:o.replace('#', ' – '), yield:+y, where:WH[w], exact:w === 'E' || w === 'B', sys:sys || '', secs:+s, fee:+fee, ing:ings});
  });
  const parseL = t => t.split(',').map(x => { const [g, q] = x.split(':'); return {good:g, qty:+q}; });
  DATA2.trim().split('\n').forEach((ln, i) => {
    const [name, s, fee, ing, outs, w] = ln.split('|'), os = parseL(outs), ings = parseL(ing);
    ings.forEach(x => ores.add(x.good)); os.forEach(x => made.add(x.good));
    recipes.push({id:'dm' + i, out:os[0].good, outs:os, label:name, yield:os[0].qty, where:w === 'B' ? 'Schmelze an Bord' : w === 'F' ? 'Fabrik' : 'Raffinerie', exact:true, secs:+s, fee:+fee, ing:ings});
  });
  const fuel = n => n.startsWith('Treibstoff') || n === 'Sprungtank, gefüllt';
  const goods = [...new Set([...used, ...made, ...ores, ...EXTRA])].sort((a, b) => a.localeCompare(b, 'de')).map(n => ({id:n, name:n, vol:CAT_VOL[n] ?? VOL[n] ?? 1, cat: fuel(n) ? 'Treibstoff' : ores.has(n) && !made.has(n) ? 'Erz' : made.has(n) && !used.has(n) ? 'Endprodukt' : 'Zwischenprodukt'}));
  return {goods, recipes};
}
