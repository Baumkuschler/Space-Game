/* Hilfsfunktionen, Referenzpreise, Verkaufspreis-Modell, Prüfungen, Tastatur */
"use strict";
/* ---- Hilfsfunktionen ---- */
const G = id => state.goods.find(g => g.id === id);
const S = id => state.stations.find(s => s.id === id);
const num = v => typeof v === "number" && isFinite(v);
function parseNum(t) {
  t = String(t).trim().replace(/\s/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = parseFloat(t);
  return isFinite(n) ? n : null;
}
/* ohne Eintrag: Verkauf = geschätzter Verkaufspreis (85 %), Kauf = Grundpreis × 115 % (im Spiel gemessen, Station Mistral) */
/* Aufschlag je Station laut Spieldaten (MARKUP in catalog.js), 1 = kein Aufschlag */
const mk = (g, s) => (typeof MARKUP !== 'undefined' && MARKUP[g] && MARKUP[g][s]) || 1;
const withMk = (v, g, s) => v == null ? null : Math.round(v * mk(g, s) * 100) / 100;
/* Händler verkauft die Ware hier nicht (nur Ankauf, Spieldaten NOBUY) */
const noBuy = (g, s) => typeof NOBUY !== 'undefined' && !!NOBUY[s] && NOBUY[s].has(g);
const price = (g, s, f) => { const p = state.prices[g + "|" + s]; return p && num(p[f]) && p[f] > 0 ? p[f] : f === "buy" && noBuy(g, s) ? null : withMk(f === "sell" ? sellEst(g) : buyEst(g), g, s); };
/* PvP-Gebiete meiden (Einstellung settings.noPvp): Stationen in PvP-Systemen fallen aus allen Vergleichen und Routen,
   Sprünge zählen nur über sichere Systeme */
const noPvp = () => !!(state.settings && state.settings.noPvp);
const isPvp = s => typeof SYSINFO !== 'undefined' && !!(SYSINFO[s] && SYSINFO[s].pvp);
const okSt = s => !noPvp() || !isPvp(s);
const useSt = () => state.stations.filter(x => okSt(x.id));
function best(g, st, f) {
  if (st !== "*") return price(g, st, f);
  const v = useSt().map(s => price(g, s.id, f)).filter(num);
  return v.length ? (f === "buy" ? Math.min(...v) : Math.max(...v)) : null;
}
function travel(a, b) { const t = state.settings.travel; const v = t[a + "|" + b] ?? t[b + "|" + a]; return num(v) && v > 0 ? v : null; }
const gain = (v, suf = "", unk = "unbekannt") => v == null ? `<span class="u">${unk}</span>` : `<span class="${v > 0 ? "g" : v < 0 ? "r" : ""}">${fmt(v)}${suf}</span>`;
function age(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? "gerade eben" : m < 60 ? `vor ${m} Min` : m < 1440 ? `vor ${Math.round(m / 60)} Std` : `vor ${Math.round(m / 1440)} Tg`;
}
const opts = (list, sel, lab = x => x.name, val = x => x.id) => list.map(x => `<option value="${esc(val(x))}"${val(x) === sel ? " selected" : ""}>${esc(lab(x))}</option>`).join("");
function toast(t) { const e = document.getElementById("toast"); e.textContent = t; e.style.display = "block"; clearTimeout(toast.h); toast.h = setTimeout(() => e.style.display = "none", 3500); }

/* ---- Sortierbare Tabelle ---- */
function tbl(cols, rows, key) {
  const s = ui.sort[key], c = cols.find(x => x.k === s.k) || cols[0];
  const rs = [...rows].sort((p, q) => {
    const a = c.v(p), b = c.v(q);
    if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1;
    return (a < b ? -1 : a > b ? 1 : 0) * s.d;
  });
  const lim = ui.more[key] ? Infinity : (ui.lim[key] || Infinity), shown = rs.slice(0, lim);
  return `<div class="tw"><table><thead><tr>${cols.map(x => `<th data-sort="${key}:${x.k}" title="Klicken zum Sortieren"${x.k === s.k ? ' class="sorted"' : ''}>${x.l}${x.k === s.k ? (s.d > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>${shown.map(r => `<tr>${cols.map(x => `<td>${x.f(r)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    + (rs.length > shown.length ? `<div class="more"><span class="rank">${fmt(shown.length)} von ${fmt(rs.length)} Zeilen</span><button data-act="more" data-key="${key}">Alle ${fmt(rs.length)} anzeigen</button></div>` : '');
}
const ownCount = () => Object.values(state.prices).filter(p => num(p.buy) || num(p.sell)).length;
const HINT = `<div class="hint">Trage zuerst Preise ein: Reiter „Markt &amp; Preise“, je Ware und Station Kauf- und Verkaufspreis (mindestens zwei Stationen für den Handel).</div>`;

/* ---- Referenzpreise (Wiki-Grundpreis, Markt tau Ceti), Schiffe, Prüfungen, Tastatur ---- */
const REF = Object.fromEntries(`Alien-Bauplan Deflektorverstärker II|50000;Alien-Bauplan Resistenzbeschichtung Ionen II|50000;Alien-Bauplan Deflektor-Modul II|50000;Bauplan Sprungantrieb|50000;Bauplan Langrohr-Ionenkanone|50000;Bauplan Kühlkörper II|50000;Bauplan Warp-Störer II|50000;Bauplan Deflektor-Nachlader|50000;Bauplan Märzbach|50000;Märzbach|7800000;Aluminium|240;Deuterium|2700;Eisen|185;Helium-3|2500;Kohlenstoff|220;Nickel|370;Sauerstoff|90;Schlacke|20;Schwefel|85;Silizium|200;Wasser|120;Eisen-Nickel-Erz|100;Große Schrottteile|400;Helium-3-Erz|150;Kohlenstoff-Erz|70;Kometeneis|50;Rohschrott|57;Silikatgestein|60;Metallsplitter|175;Alien-Kristall|1500;Düsen|960;Emitter|3450;Fokuslinse|580;Harte Fokuslinse|665;Läufe|1480;Leiterkabel|370;Photozellen|530;Präzisionslinse|865;Schaltkreise|795;Speicherzellen|870;Spulen|850;Strukturplatten|425;Träger|840;Antriebskern|3450;Energieblock|2200;Rumpfsegment|4750;Steuereinheit|1850;Frachtcontainer S|4500;Frachtcontainer M|15000;Frachtcontainer L|40000;Sicherheitscontainer S|7500;Sicherheitscontainer M|24000;Sicherheitscontainer L|64000;Falke|250;Geschosse (Eisenkern)|15;Naniten-Paste|980;Sprungtank|933;Sprungtank, gefüllt|16417;Strukturpaste|490;Treibstoff (CO/O₂)|100;Abbauverstärker|9300;AM-Raketenwerfer I|30500;AM-Raketenwerfer II|78500;Antrieb I|1750;Antrieb II|80000;Ausrichthilfe|11000;Batterie I|13500;Batterie II|80000;Bergbaulaser I|13500;Bergbaulaser II|80000;Deflektor-Härter|31000;Deflektor-Modul I|52000;Deflektor-Taktgeber|20500;Deflektorverstärker I|25500;Dynamo-Regler|9450;Energieverstärker|6550;Frachtraumerweiterung I|13500;Frachtraumerweiterung II|80000;Großer Sammler|10500;Ionenfokussierer|7800;Ionenkanone I|30000;Ionenkanone II|82000;Kabelbaum L I|36500;Kabelbaum L II|123000;Kabelbaum M I|19000;Kabelbaum M II|84000;Kabelbaum S I|1100;Kabelbaum S II|80000;Kühlkörper I|12500;Leichtbaustreben|15500;Nachbrenner|14000;Nachführrechner|11000;Nanitenreparatur|11500;Panzerplatte I|18000;Panzerplatte II|85500;Railgun I|30500;Railgun II|83000;Railgun-Stabilisator|13000;Raketenlenkung|10500;Reichweitenverstärker|8800;Resistenzbeschichtung Antimaterie I|12500;Resistenzbeschichtung Antimaterie II|73000;Resistenzbeschichtung Ballistik I|14000;Resistenzbeschichtung Ballistik II|77000;Resistenzbeschichtung Ionen I|34500;Schmelze an Bord I|13500;Schrottschneider|18000;Schubverstärker|14000;Solarzelle I|15500;Stasis-Netz|9850;Strukturverstärkung|14500;Waffenverstärker|8650;Warp-Stabilisator|13000;Warp-Störer I|11500;Zielmarkierer|7700;Zielrechner|11000;Abbau-Fahrzeug|27500;Forschungsstation|110000;Gangknoten|6870;Gangstück|687;Gewächshaus|165000;Insektenfarm|82500;Klonkammer|41200;Klonzentrum|165000;Luftkuppel|27500;Mischanlage|55000;Mühle|41200;Solarfeld|41200;Verwaltungszentrum|165000;Wasserpumpe|110000;Xeno-Resonator|3000;Biomasse-Startkultur|2200;Abwehr-Booster|5730;Angriffs-Booster|5730;Bergbau-Booster|5730;Flug-Booster|5730;Arbeitsklon|68;Protein|68;Dünger|26;Fruchtbare Erde|23;Hanf|189;Hanfsamen|568;Heilkraut|321;Heilkrautsamen|964;Pflanzenreste|33;Rohboden|5;Weizen|216;Weizensaat|648;Weizenschrot|261;Alien-Bruchstück|5900;Alien-Kristallsplitter|100;Beschädigte Ionenkanone I|6000;Wrackteile|2000;Saatgut-Tresor|2200;Erd-Whisky|3000;Medizinkiste|1800;Echter Kaffee|1500;Eingeschlossenes Gas|3000;Flugschreiber|6000;Kristallgeode|2500;Meteoriteneisen|3500;Papierbuch|2000;Schallplatte|2500;Sternenstaub-Phiole|2000;Stilles Auge|25000;Versiegelte Frachtkapsel|8000;Xeno-Datenkern|5000;Xeno-Glyphenplatte|4000;Xeno-Kondensator|2500;Deflektor-Modul II|221500;Deflektor-Nachlader|220500;Deflektorverstärker II|191000;Kühlkörper II|142500;Langrohr-Ionenkanone|159500;Resistenzbeschichtung Ionen II|228500;Sprungantrieb I|173913;Warp-Störer II|156500`.split(';').map(x => x.split('|')).map(([n, v]) => [n, +v]));
/* Grundpreise aus den Spieldaten (catalog.js) haben Vorrang; die Liste oben bleibt für Waren, die dort fehlen */
Object.assign(REF, CAT_REF);
const refTxt = g => REF[g] ? 'Ø ' + fmt(REF[g]) : '';
const BUY_DEF = 115;
const buyPct = () => { const v = state.settings && state.settings.buyPct; return num(v) && v > 0 ? v : BUY_DEF; };
const buyEst = g => REF[g] ? Math.round(REF[g] * buyPct()) / 100 : null;
/* Volumen ist der Platzhalter 1 m³ einer Wiki-Ware, deren echter Wert noch fehlt */
const volGuess = g => g.id === g.name && g.vol === 1 && !(g.id in VOL) && !(g.id in CAT_VOL);
/* ---- Verkaufspreis und Mengenabschlag ----
   Belegt (Fan-Wiki /de/prices/, Bordbuch, Changelog 0.6.1):
   - Grundpreis = Preis bei normalem Lagerbestand (Markt tau Ceti).
   - Min. = schlechtester Verkaufspreis bei vollem Lager (MINP, aus den Spieldaten: Grundpreis × 0,4 × 0,85).
   - Verkaufen füllt das Lager, der Preis fällt. Ist das Lager voll, kauft der Markt nicht mehr alles.
   Im Spiel abgelesen (Station Mistral, tau Ceti, Video 08.12.2026): bei normalem Lager ist Kaufen = Grundpreis × 1,15
   und Verkaufen = Grundpreis × 0,85 (alle 20 geprüften Waren auf ±1 Cr). Messwerte und Lagerformel: docs/marktmessung.md.
   Lagerformel, gemessen an 5 Waren (59 Einzelpreise und 15 Verkaufsvorschauen auf ±1 Cr bzw. ±0,3 %):
     Preis des k-ten verkauften Stücks (k ab 0) = Startpreis × √(a ÷ (a + k)), a = Normalbestand + A_OFF.
     Der Preis hängt nur vom Lagerbestand ab: Einzelverkäufe bringen genau so viel wie ein großer Verkauf.
     Der Markt nimmt nur, solange der Preis über Min. liegt (passt zu den Höchstmengen im Spiel, ±15 %).
   Annahmen (in „Markt & Preise“ einstellbar und kalibrierbar):
   - Ohne eingetragenen Verkaufspreis gilt ein fester Anteil vom Grundpreis (SELL_DEF %, im Spiel bestätigt), oder der
     Median deiner eingetragenen Verkaufspreise ÷ Grundpreis, sobald mindestens 3 Einträge da sind.
   - Normalbestand: eigener Eintrag, sonst Spieldaten (CAT_STOCK) × Markttiefe nach Pilotenzahl, sonst NSTOCK_DEF.
   Seit Spielversion 0.7 stehen Spread (30 %), Elastizität (0,5) und min_factor (0,4) auch in den Spieldaten (catalog.js MARKET).
   - Ein eingetragener Verkaufspreis gilt als Preis bei Normalbestand.
   - Das Lager erholt sich in Schritten (beobachtet etwa jede Minute, bei Läufen 20 Stück); nicht eingerechnet. */
const MINP = Object.fromEntries(`Alien-Bauplan Deflektorverstärker II|17000;Alien-Bauplan Resistenzbeschichtung Ionen II|17000;Alien-Bauplan Deflektor-Modul II|17000;Bauplan Sprungantrieb|17000;Bauplan Langrohr-Ionenkanone|17000;Bauplan Kühlkörper II|17000;Bauplan Warp-Störer II|17000;Bauplan Deflektor-Nachlader|17000;Bauplan Märzbach|17000;Märzbach|2652000;Antriebskern|1173;Energieblock|748;Rumpfsegment|1615;Steuereinheit|629;Düsen|329;Emitter|1173;Fokuslinse|199;Harte Fokuslinse|226;Läufe|507;Leiterkabel|126;Photozellen|180;Präzisionslinse|294;Schaltkreise|270;Speicherzellen|296;Spulen|289;Strukturplatten|144;Träger|286;Frachtcontainer L|18174;Frachtcontainer M|6315;Frachtcontainer S|1807;Sicherheitscontainer L|31408;Sicherheitscontainer M|10904;Sicherheitscontainer S|3157;Echter Kaffee|602;Eingeschlossenes Gas|1205;Erd-Whisky|1205;Flugschreiber|2410;Kristallgeode|1004;Medizinkiste|723;Meteoriteneisen|1406;Papierbuch|803;Saatgut-Tresor|884;Schallplatte|1004;Sternenstaub-Phiole|803;Stilles Auge|10854;Versiegelte Frachtkapsel|3213;Xeno-Datenkern|2008;Xeno-Glyphenplatte|1607;Xeno-Kondensator|1004;Xeno-Resonator|1205;Abbau-Fahrzeug|11577;Abwehr-Booster|2302;Angriffs-Booster|2302;Arbeitsklon|23;Bergbau-Booster|2302;Biomasse-Startkultur|748;Dünger|9;Flug-Booster|2302;Forschungsstation|46307;Fruchtbare Erde|8;Gangknoten|2892;Gangstück|264;Gewächshaus|69460;Hanf|64;Hanfsamen|193;Heilkraut|109;Heilkrautsamen|328;Insektenfarm|34730;Klonkammer|17344;Klonzentrum|69460;Luftkuppel|11577;Mischanlage|23153;Mühle|17344;Pflanzenreste|11;Protein|23;Rohboden|2;Solarfeld|17344;Verwaltungszentrum|69460;Wasserpumpe|46307;Weizen|73;Weizensaat|220;Weizenschrot|89;Alien-Bruchstück|2006;Alien-Kristall|533;Alien-Kristallsplitter|36;Beschädigte Ionenkanone I|2526;Metallsplitter|62;Wrackteile|711;Aluminium|82;Deuterium|918;Eisen|63;Helium-3|850;Kohlenstoff|75;Nickel|126;Sauerstoff|31;Schlacke|7;Schwefel|29;Silizium|68;Wasser|41;Abbauverstärker|3892;AM-Raketenwerfer I|13664;AM-Raketenwerfer II|35167;Antrieb I|732;Antrieb II|35839;Ausrichthilfe|4604;Batterie I|5650;Batterie II|35839;Bergbaulaser I|5650;Bergbaulaser II|35839;Deflektor-Härter|13888;Deflektor-Modul I|23295;Deflektor-Modul II|133131;Deflektor-Nachlader|132529;Deflektor-Taktgeber|9184;Deflektorverstärker I|11424;Deflektorverstärker II|114799;Dynamo-Regler|3955;Energieverstärker|2741;Frachtraumerweiterung I|5650;Frachtraumerweiterung II|35839;Großer Sammler|4394;Ionenfokussierer|3264;Ionenkanone I|13440;Ionenkanone II|36735;Kabelbaum L I|16352;Kabelbaum L II|73928;Kabelbaum M I|7952;Kabelbaum M II|37631;Kabelbaum S I|460;Kabelbaum S II|35839;Kühlkörper I|5231;Kühlkörper II|85648;Langrohr-Ionenkanone|95866;Leichtbaustreben|6487;Nachbrenner|5859;Nachführrechner|4604;Nanitenreparatur|4813;Panzerplatte I|7533;Panzerplatte II|38303;Railgun I|13664;Railgun II|37183;Railgun-Stabilisator|5441;Raketenlenkung|4394;Reichweitenverstärker|3683;Resistenzbeschichtung Antimaterie I|5231;Resistenzbeschichtung Antimaterie II|32703;Resistenzbeschichtung Ballistik I|5859;Resistenzbeschichtung Ballistik II|34495;Resistenzbeschichtung Ionen I|15456;Resistenzbeschichtung Ionen II|137338;Schmelze an Bord I|5650;Schrottschneider|7533;Schubverstärker|5859;Solarzelle I|6487;Sprungantrieb I|104529;Stasis-Netz|4122;Strukturverstärkung|6068;Waffenverstärker|3620;Warp-Stabilisator|5441;Warp-Störer I|4813;Warp-Störer II|94063;Zielmarkierer|3223;Zielrechner|4604;Eisen-Nickel-Erz|35;Große Schrottteile|136;Helium-3-Erz|52;Kohlenstoff-Erz|24;Kometeneis|17;Rohschrott|22;Silikatgestein|23;Falke|85;Geschosse (Eisenkern)|5;Naniten-Paste|333;Sprungtank|330;Strukturpaste|167;Treibstoff (CO/O₂)|34`.split(';').map(x => x.split('|')).map(([n, v]) => [n, +v]));
/* Mindestpreis aus den Spieldaten: Grundpreis × min_factor × (1 − spread/2), also der Verkaufspreis bei vollem Markt */
for (const [g, v] of Object.entries(CAT_REF)) if (!FIXED.has(g)) MINP[g] = Math.round(v * MARKET.minF * (1 - MARKET.spread / 2));
/* Baupläne und Märzbach (Spieldaten): Min. = Grundpreis × 0,85 × 0,4 (minFactor im Katalog), nicht in der Wiki */
const SELL_DEF = 85, NSTOCK_DEF = 40, A_OFF = 3;
/* Normalbestand je Ware, im Spiel gemessen. Die Messungen aus Staffel 1 (Mistral 08.12., Levante 09.12.) gelten seit dem
   Neustart 17.12.2026 nicht mehr: Erze und Kampfbeute haben jetzt die zwölffache Tiefe und alle Massenwaren wachsen mit den
   Piloten im System. Seitdem kommen die Bestände aus den Spieldaten (CAT_STOCK × Markttiefe). */
const NSTOCK = {};
/* Markttiefe nach Pilotenzahl (Spieldaten, gilt seit 10.12.2026): Ziel- und Höchstlager der Massenware (DEPTH_SCALE) ×
   clamp((Piloten der letzten 24 h, mindestens 5) ÷ 5)^0,9, 1 … 67,7). Die Pilotenzahl zeigt das Spiel nicht; einstellbar unter
   „Markt & Preise“ → Marktmodell, direkt als Faktor (aus einem abgelesenen Bestand) oder als Pilotenzahl. */
/* Im Spiel abgelesen (Alex, 18.12.2026, Markt tau Ceti, Preise ≈ Grundpreis, also Lager ≈ Normalbestand): Eisen 245.426 (Katalog 3.600 → ×68),
   Eisen-Nickel-Erz 809.562 (12.000 → ×67), Geschosse 69.177 (1.000 → ×69) → Höchstfaktor 67,7 der Spieldaten erreicht (viele Piloten).
   Ohne eigene Einstellung gilt dieser gemessene Faktor. */
const DEPTH_DEF = 67.7;
const pilotF = p => Math.min(MARKET.depthMax, Math.max(MARKET.depthMin, (Math.max(MARKET.depthRef, p) / MARKET.depthRef) ** MARKET.depthExp));
function depthF() {
  const st = state.settings || {};
  if (num(st.depthF) && st.depthF > 0) return Math.min(MARKET.depthMax, Math.max(MARKET.depthMin, st.depthF));
  return num(st.pilots) && st.pilots > 0 ? pilotF(st.pilots) : Math.min(MARKET.depthMax, DEPTH_DEF);
}
const scaleOf = g => DEPTH_SCALE.has(g) ? depthF() : 1;
let sellMemo = null;
function sellPct() {
  const st = state.settings || {}, n = Object.keys(state.prices).length;
  if (num(st.sellPct) && st.sellPct > 0) return {pct: st.sellPct, src: 'eigen', n: 0};
  if (sellMemo && sellMemo.state === state && sellMemo.prices === state.prices && sellMemo.n === n && sellMemo.v === save.v) return sellMemo.r;
  const rs = Object.entries(state.prices).map(([k, p]) => { const g = k.split('|')[0]; return p && p.sell > 0 && REF[g] ? p.sell / REF[g] : null; }).filter(x => x != null && x > 0.2 && x < 1.5).sort((a, b) => a - b);
  const m = rs.length >= 3 ? (rs.length % 2 ? rs[rs.length >> 1] : (rs[rs.length / 2 - 1] + rs[rs.length / 2]) / 2) : null;
  const r = m ? {pct: Math.round(m * 1000) / 10, src: 'gelernt', n: rs.length} : {pct: SELL_DEF, src: 'Annahme', n: rs.length};
  sellMemo = {state, prices: state.prices, n, v: save.v, r};
  return r;
}
/* geschätzter Verkaufspreis (1. Stück) ohne eigenen Eintrag */
const sellEst = g => REF[g] ? Math.round(REF[g] * sellPct().pct) / 100 : null;
const qtyOn = () => !(state.settings && state.settings.qtyOff);
/* Normalbestand einer Ware: eigener Eintrag, sonst gemessen, sonst laut Spieldaten (CAT_STOCK), sonst Standard */
/* s = Station: Waren mit eigenem Markt dort (MSTOCK, z. B. Eisen in epsilon Eridani) haben dort ihr eigenes Lager */
const mst = (g, s) => s && typeof MSTOCK !== 'undefined' && MSTOCK[g] && MSTOCK[g][s] || null;
/* Handelsmarkt: Verbrauch über dem Normalbestand in Stück je Tag (Spieldaten MCONS), sonst null. Diese Märkte erholen sich nicht mit
   der Halbwertszeit: ist das Lager voll, nimmt der Händler nur so viel an, wie er verbraucht (Helium-3 in tau Ceti: 216/Tag = 9/h). */
function consDay(g, s) {
  const c = s && typeof MCONS !== 'undefined' && MCONS[g] && MCONS[g][s]; if (!c) return null;
  const p = num(state.settings.pilots) && state.settings.pilots > 0 ? state.settings.pilots : 5;
  return c[1] > 0 ? c[0] * Math.max(5, p) / c[1] : c[0];
}
function nstock(g, s) {
  const m = mst(g, s); if (m) return m[0] * (m[3] ? depthF() : 1);
  const d = state.nstock && state.nstock[g];
  if (d > 0) return d;
  if (NSTOCK[g]) return NSTOCK[g];
  if (CAT_STOCK[g]) return CAT_STOCK[g][0] * scaleOf(g);
  return state.settings && state.settings.nstockDef > 0 ? state.settings.nstockDef : NSTOCK_DEF;
}
/* Σ √(a ÷ (a + k)) für k = 0 … s−1 (Mittelpunktsregel, genau auf < 0,1 % ab a ≥ 4) */
const sqSum = (a, s) => s > 0 ? 2 * Math.sqrt(a) * (Math.sqrt(a + s - 0.5) - Math.sqrt(a - 0.5)) : 0;
/* Markttiefe: so viele Stück nimmt der Markt ab Startpreis p0, bis der Preis auf Min. fällt */
/* Höchstbestand: so voll wird das Lager, dann kauft der Markt nichts mehr (im Spiel abgelesen).
   Genauer als die Grenze über den Wiki-Mindestpreis (Leiterkabel: Spiel 340 Stück, über Min. nur 328; Schaltkreise 260 statt 226).
   Staffel 1 gemessen: Läufe 200, Leiterkabel 400, Schaltkreise 300, Kabelbaum S I 30 – genau die Werte der Spieldaten. */
const HSTOCK = {};
/* Höchstbestand: gemessen, sonst laut Spieldaten (mit Markttiefe) – aber nur, wenn auch der Normalbestand aus den Spieldaten stammt */
const hstock = (g, s) => { const m = mst(g, s); return m ? m[1] * (m[3] ? depthF() : 1) : HSTOCK[g] || (CAT_STOCK[g] && nstock(g) === CAT_STOCK[g][0] * scaleOf(g) ? CAT_STOCK[g][1] * scaleOf(g) : null); };
/* s = Station: der Mindestpreis steigt mit dem Aufschlag der Station mit, die Markttiefe bleibt gleich */
function depth(g, p0 = sellEst(g), s) {
  if (FIXED.has(g)) return Infinity;
  const H = hstock(g, s);
  if (H) return Math.max(0, H - nstock(g, s));
  if (s) p0 = p0 / mk(g, s);
  if (!MINP[g] || !(p0 > 0)) return Infinity;
  if (p0 <= MINP[g]) return 0;
  const a = nstock(g, s) + A_OFF;
  return a * ((p0 / MINP[g]) ** 2 - 1);
}
/* Erlös beim Verkauf von q Stück mit Startpreis p0 (bei Normalbestand): {rev, sold, avg, last} */
function sellRev(g, p0, q, st) {
  if (p0 == null || !(q > 0)) return {rev: p0 == null ? null : 0, sold: 0, avg: p0, last: p0};
  const D = qtyOn() ? depth(g, p0, st) : Infinity;
  if (!isFinite(D)) return {rev: p0 * q, sold: q, avg: p0, last: p0};
  const a = nstock(g, st) + A_OFF, s = Math.min(q, D);
  if (!(s > 0)) return {rev: 0, sold: 0, avg: p0, last: p0};
  const rev = p0 * sqSum(a, s);
  return {rev, sold: s, avg: rev / s, last: p0 * Math.sqrt(a / (a + Math.max(0, s - 1)))};
}
/* Kaufen senkt den Lagerbestand um 1 je Stück, der Preis steigt mit derselben Formel (Kauf und Verkauf bewegen sich
   gemeinsam, docs/marktmessung.md): Preis des k-ten gekauften Stücks = Startpreis × √(a ÷ (a − k)), a = Normalbestand + 3.
   Mehr als der Bestand (Normalbestand) ist nicht zu haben. Annahme: die Station steht beim Kauf auf Normalbestand. */
const buyPrice = (g, b0, k, s) => qtyOn() && !FIXED.has(g) ? b0 * Math.sqrt((nstock(g, s) + A_OFF) / (nstock(g, s) + A_OFF - k)) : b0;
const buyMax = (g, s) => qtyOn() && !FIXED.has(g) ? Math.floor(nstock(g, s)) : Infinity;
/* Beste Menge für eine Handelsroute: kaufen zu b0 (steigt), verkaufen zu s0 (fällt), höchstens cap Stück.
   best = Menge mit dem höchsten Gewinn, max = größte Menge, bei der die Fahrt insgesamt noch Gewinn bringt. */
function tradeQty(g, b0, s0, cap, sb, sa) {
  const lim = Math.min(cap, buyMax(g, sa), qtyOn() ? Math.floor(depth(g, s0, sb)) : Infinity);
  const why = lim === cap ? 'Frachtraum' : lim === buyMax(g, sa) ? 'Lager der Kaufstation leer' : 'Verkaufsmarkt voll';
  const res = {best: 0, bestP: 0, max: 0, lim, why, maxWhy: why, cost: 0, rev: 0};
  if (!(b0 > 0) || !(s0 > 0) || !(lim > 0)) return res;
  if (!qtyOn()) { const m = s0 - b0; if (m > 0) Object.assign(res, {best: lim, bestP: m * lim, max: lim, cost: b0 * lim, rev: s0 * lim}); res.maxWhy = why; return res; }
  const a = nstock(g, sb) + A_OFF;
  let P = 0, cost = 0, rev = 0;
  for (let k = 0; k < lim; k++) {
    const b = buyPrice(g, b0, k, sa), s = MINP[g] ? s0 * Math.sqrt(a / (a + k)) : s0;
    P += s - b; cost += b; rev += s;
    if (P > res.bestP + 1e-9) Object.assign(res, {best: k + 1, bestP: P, cost, rev});
    if (P >= 0) res.max = k + 1; else if (s - b < 0) break;
  }
  res.maxWhy = res.max >= lim ? why : 'danach Verlust';
  if (res.best < lim && res.best > 0) res.why = 'mehr senkt den Gewinn';
  return res;
}
/* Verkauf ab einem anderen Lagerbestand S als dem Normalbestand (Markt noch nicht erholt oder andere haben verkauft).
   p0 = Preis bei Normalbestand. Preis des k-ten Stücks = p0 × √((N + 3) ÷ (S + 3 + k)). Ohne S = wie sellRev.
   Geprüft an Alex' Verkauf 09.12.2026: Läufe, Bestand 40 statt 30, 19 Stück = 19.113 Cr im Spiel, Formel 19.121 Cr. */
function sellFrom(g, p0, q, S) {
  const N = nstock(g);
  if (S == null || !(S >= 0) || S === N || !qtyOn() || FIXED.has(g)) return sellRev(g, p0, q);
  const a = S + A_OFF, p1 = p0 * Math.sqrt((N + A_OFF) / a);
  if (p0 == null || !(q > 0)) return {rev: p0 == null ? null : 0, sold: 0, avg: p1, last: p1};
  const H = hstock(g), D = H ? Math.max(0, H - S) : MINP[g] ? (p1 <= MINP[g] ? 0 : a * ((p1 / MINP[g]) ** 2 - 1)) : Infinity, s = Math.min(q, D);
  if (!(s > 0)) return {rev: 0, sold: 0, avg: p1, last: p1};
  const rev = p1 * sqSum(a, s);
  return {rev, sold: s, avg: rev / s, last: p1 * Math.sqrt(a / (a + Math.max(0, s - 1))), first: p1};
}
/* So viele Stück ab Bestand S, dass das letzte höchstens loss unter dem Normalpreis p0 liegt */
function nowCount(g, p0, S, loss) {
  if (loss >= 1 || !qtyOn()) return Infinity;
  const N = nstock(g), a = (S == null ? N : S) + A_OFF, p1 = p0 * Math.sqrt((N + A_OFF) / a), lim = (1 - loss) * p0;
  if (p1 < lim) return 0;
  return Math.floor(a * ((p1 / lim) ** 2 - 1) + 1e-9) + 1;
}
/* Portion je Verkauf: so viele Stück, dass das letzte höchstens loss (0..1) unter dem Startpreis liegt.
   loss ≥ 1 = alles, was der Markt nimmt. */
function sellBatch(g, p0, loss) {
  const D = qtyOn() ? depth(g, p0) : Infinity, a = nstock(g) + A_OFF;
  let n = loss >= 1 ? D : Math.floor(a * (1 / (1 - loss) ** 2 - 1) + 1e-9) + 1;
  n = Math.max(1, Math.min(n, D));
  return {n, ...sellRev(g, p0, n)};
}
/* Kalibrierung aus der Verkaufsvorschau im Spiel: Startpreis p0, Menge q, Ø-Preis avg → Normalbestand */
function calibStock(g, p0, q, avg) {
  if (!(p0 > 0 && q > 0 && avg > 0) || avg > p0) return null;
  const want = avg / p0, h = a => sqSum(a, q) / q;
  let lo = 0.6, hi = 1e7;
  if (want >= h(hi)) return Infinity;
  if (want <= h(lo)) return lo - A_OFF;
  for (let i = 0; i < 100; i++) { const m = Math.sqrt(lo * hi); if (h(m) < want) lo = m; else hi = m; }
  return Math.max(0, (lo + hi) / 2 - A_OFF);
}
/* Warnt bei Zahlendrehern: Preis weicht mehr als Faktor 4 vom Wiki-Grundpreis ab */
const refWarn = (g, v) => !!REF[g] && v != null && (v < REF[g] / 4 || v > REF[g] * 4);
const isOld = (g, s) => { const p = state.prices[g + '|' + s]; return !!p && Date.now() - p.ts > 864e5; };
/* Bereinigt Speicherstand/Import: fehlende Felder, ungültige Zahlen, kaputte Rezepte */
function sanitize(s) {
  s.goods = (s.goods || []).filter(g => g && g.id && g.name); s.goods.forEach(g => { if (!(g.vol > 0)) g.vol = 1; });
  s.stations = (s.stations || []).filter(x => x && x.id && x.name);
  s.recipes = (s.recipes || []).filter(r => r && r.id && Array.isArray(r.ing) && r.ing.every(i => i && i.good && i.qty > 0) && (r.outs ? r.outs.length && r.outs.every(o => o.good && o.qty >= 0) : r.out) && r.secs >= 0 && r.yield >= 0);
  s.prices = s.prices && typeof s.prices === 'object' ? s.prices : {};
  s.mode = s.mode && typeof s.mode === 'object' ? s.mode : {};
  s.inv = s.inv && typeof s.inv === 'object' ? s.inv : {};
  /* früher getrennte Inventare (Verkaufswert, Inventar-Planer): jetzt ein Bestand */
  if (s.val && typeof s.val === 'object' && !Object.keys(s.inv).length) s.inv = s.val;
  delete s.val;
  s.base = s.base && typeof s.base === 'object' ? s.base : {};
  s.colony = s.colony && typeof s.colony === 'object' && s.colony.have && typeof s.colony.have === 'object' ? s.colony : {have: {}};
  /* alte Markttiefe-Kalibrierung (geometrisches Modell) passt nicht zur gemessenen Lagerformel */
  delete s.depth; if (s.settings) delete s.settings.depthCr;
  s.nstock = s.nstock && typeof s.nstock === 'object' ? s.nstock : {};
  s.settings = Object.assign({cargo: 100, travel: {}}, s.settings || {});
  if (!(s.settings.cargo > 0)) s.settings.cargo = 100;
  if (!s.settings.travel || typeof s.settings.travel !== 'object') s.settings.travel = {};
  /* alter Schalter „Raffinerie-Rezepte laufen auf“ → neuer Ausbeute-Umschalter */
  if (!s.settings.yieldMode) s.settings.yieldMode = s.settings.refit === 'Schmelze an Bord' ? 'bord' : 'raff';
  if (!['raff', 'bord', 'voll'].includes(s.settings.yieldMode)) s.settings.yieldMode = 'raff';
  delete s.settings.refit;
  return s;
}
/* Auswahlen im UI zurücksetzen, wenn Station/Tab nicht mehr existiert */
function sanitizeUi() {
  const has = id => state.stations.some(s => s.id === id);
  /* alte Reiter: Cr/s und Empfehlung sind in Herstellen aufgegangen, Verkaufswert in Mein Inventar */
  if (ui.tab === 'crs' || ui.tab === 'rec') ui.tab = 'make';
  if (ui.tab === 'val') { ui.tab = 'inv'; ui.invView = 'sell'; }
  if (!TABS.some(t => t[0] === ui.tab)) ui.tab = 'ship';
  if (ui.hst !== '*' && !has(ui.hst)) ui.hst = '*';
  if (ui.f.st && !has(ui.f.st)) ui.f.st = '';
  if (ui.lastSt && !has(ui.lastSt)) ui.lastSt = '';
  if (ui.ocr && !has(ui.ocr.station)) ui.ocr.station = state.stations[0]?.id;
}
/* Suche im Preise-Tab ohne Neuaufbau (Fokus bleibt erhalten) */
document.addEventListener('input', e => {
  if (e.target.dataset.q === undefined) return;
  ui.q = e.target.value.toLowerCase();
  const pb = priceBody(), b = document.getElementById('pbody'), m = document.getElementById('pmore');
  if (b) b.innerHTML = pb.html; if (m) m.innerHTML = pb.more;
});
/* Live-Suche in Handel und Herstellen: kurz nach dem Tippen neu rechnen, Fokus und Cursor bleiben */
document.addEventListener('input', e => {
  const t = e.target, sel = t.dataset.f === 'q' ? '[data-f="q"]' : t.dataset.mk === 'q' ? '[data-mk="q"]' : null;
  if (!sel) return;
  clearTimeout(liveT); liveT = setTimeout(() => {
    if (t.dataset.f) ui.f.q = t.value; else ui.mk.q = t.value;
    const pos = t.selectionStart; render();
    const n = document.querySelector('.panel.on ' + sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} }
  }, 250);
});
let liveT = 0;
/* Enter springt zum nächsten Preisfeld, „/“ öffnet die Suche */
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === 'Enter' && t.dataset && t.dataset.price !== undefined) {
    const all = [...document.querySelectorAll('#p-prices [data-price]')].filter(x => !x.closest('tr').hidden), i = all.indexOf(t);
    if (all[i + 1]) { e.preventDefault(); all[i + 1].focus(); all[i + 1].select(); }
  } else if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) {
    e.preventDefault(); ui.tab = 'prices'; render();
    const q = document.getElementById('q'); if (q) q.focus();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault(); const g = document.getElementById('gq'); g.focus(); g.select();
  } else if (t.id === 'gq' && e.key === 'Enter') {
    const first = document.querySelector('#gqr [data-act="gsGo"]'); if (first) { e.preventDefault(); first.click(); }
  } else if (t.id === 'gq' && e.key === 'Escape') { t.value = ''; gsShow(''); }

});
