/* Schiffe & Module (Daten), Fitting-Bilanz und Optimierer */
"use strict";
/* ---- Schiffe & Fitting ---- */
/* Schiffe laut Spieldaten 0.7.2-alpha (Staffel 2, eingebettet im Spiel-Client; vorher Fan-Wiki 0.6.1).
   hull = Struktur (Rumpf), armor = Ablator (Panzerung), spd = Rumpf-Geschwindigkeit (zum Antriebstempo addiert),
   base = Grundlast in kW (dauernd), harness = Kabelbaum-Größe, tank = Treibstofftank (E), net = Netz samt 10 für den Sprung-Slot.
   dyn = Dynamo-Faktor des Rumpfs (Weasel 1,4, Armadillo 1, GX3 1 im Spiel bestätigt = dynOk), jump = hat einen Sprung-Slot (Sprungantrieb).
   yieldPct = Abbau-Bonus des Rumpfs (addiert sich mit Abbauverstärkern), shPct = Deflektor-Bonus des Rumpfs (Tyr +25 %),
   wfPct/wsPct = Warp-Treibstoff/-Verschleiß des Rumpfs in % (Matsushima +206 % Treibstoff, Argonaut −50 % beides),
   pod = Frachtkiste (m³, Argonaut, hält 48 h), fixed = fest eingebaute Fähigkeit (belegt keinen Slot). */
const HULLS = [
  {id:'Matsushima', role:'Starter', price:43400, cargo:121, hi:2, mid:2, lo:2, cpu:38, net:78, hull:1300, armor:1300, spd:0, turn:14, tank:100, base:8, harness:'S', dyn:1, wfPct:206.12, from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum S I', hi:['Bergbaulaser I'], mid:['Schmelze an Bord I'], lo:['Batterie I']}},
  {id:'Tyr', role:'Kampf (klein)', price:65000, cargo:80, hi:1, mid:2, lo:3, cpu:98, net:135, hull:2500, armor:2500, spd:10, turn:25, tank:130, base:8, harness:'S', dyn:1.2, shPct:25, fixed:'Täuschkörper', from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum S I', hi:[], mid:['Deflektor-Modul I'], lo:['Batterie I']}},
  {id:'Maulwurf', role:'Bergbau (klein)', price:73800, cargo:200, hi:2, mid:3, lo:2, cpu:80, net:120, hull:3000, armor:1000, spd:-5, turn:15, tank:150, base:10, harness:'M', dyn:0.8, yieldPct:15, fixed:'Tarnfeld', from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum M I', hi:['Bergbaulaser I'], mid:[], lo:['Batterie I']}},
  {id:'Argonaut', role:'Transport (klein)', price:100000, cargo:10, pod:2000, hi:0, mid:2, lo:5, cpu:75, net:100, hull:3200, armor:800, spd:-25, turn:8, tank:300, base:15, harness:'S', dyn:0.8, wfPct:-50, wsPct:-50, from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum S I', hi:[], mid:[], lo:['Batterie I']}},
  {id:'Weasel', role:'Allrounder', price:500000, cargo:250, hi:3, mid:3, lo:3, cpu:114, net:185, hull:2000, armor:2000, spd:15, turn:12, tank:150, base:12, harness:'M', dyn:1.4, dynOk:true, jump:true, from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum M I', hi:['Bergbaulaser I'], mid:[], lo:['Batterie I']}},
  {id:'Moskva', role:'Kampf', price:1475300, cargo:80, hi:4, mid:3, lo:3, cpu:141, net:238, hull:3000, armor:3000, spd:20, turn:18, tank:200, base:14, harness:'L', dyn:1.8, jump:true, from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum L I', hi:[], mid:[], lo:['Batterie I']}},
  {id:'GX3', role:'Transport', price:1475300, cargo:3000, hi:0, mid:3, lo:4, cpu:95, net:160, hull:2000, armor:1600, spd:-50, turn:6, tank:400, base:18, harness:'S', dyn:1, dynOk:true, jump:true, from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum S I', hi:[], mid:[], lo:['Batterie I']}},
  {id:'Armadillo', role:'Bergbau', price:1475300, cargo:800, hi:3, mid:3, lo:2, cpu:102, net:172, hull:1500, armor:1500, spd:-30, turn:10, tank:180, base:12, harness:'L', dyn:1, dynOk:true, yieldPct:25, jump:true, from:'tau Ceti', std:{drive:'Antrieb I', harness:'Kabelbaum L I', hi:['Bergbaulaser I'], mid:['Schmelze an Bord I'], lo:['Batterie I']}},
  {id:'Märzbach', role:'Luxus', price:9300000, cargo:60, hi:2, mid:3, lo:3, cpu:104, net:166, hull:1600, armor:1600, spd:60, turn:22, tank:120, base:12, harness:'M', dyn:1, jump:true, from:'tau Ceti / Werft', std:{drive:'Antrieb II', harness:'Kabelbaum M I', hi:[], mid:[], lo:['Batterie I']}}
];
/* Frachtraum der Schiffe (m³) für den Handel-Tab */
const SHIPS = HULLS.map(h => [h.id, h.cargo + (h.pod || 0)]);
/* Module laut Fan-Wiki (Modulvergleich und „Energie an Bord“, 12/2026), mit den Spieldaten 0.7.2 abgeglichen. Alle Module Größe S, Kabelbäume S/M/L.
   Format: Name|Slot|CPU|Netz|kW|Betrieb|Wirkung
   Slot: hi, mid, lo, drive (Antrieb), jump (Sprung-Slot), har (Kabelbaum). Betrieb: D = dauernd, A = aktiv (schaltbar), F = beim Feuern,
   M = beim Abbauen/Schneiden, S = beim Schmelzen, - = kein Stromverbrauch.
   Wirkung (key=Wert): dps/dt (Schaden je s, Art I=Ionen B=Ballistik A=Antimaterie), rng (m), mine (m³ je Zyklus), cyc (s), lst (Laserstufe),
   shield (Schild), shPct/arPct/huPct (Schild/Panzerung/Rumpf %), resI/resB/resA (Resistenz % Schild+Panzerung), shRes (Schildresistenz % aktiv),
   cargoPct, spdPct, accPct, ab (Nachbrenner-Tempo % aktiv), bat (kWh), dynPct, harPct (Kabelbaum-Durchsatz %), solar (kW bei 1 AU),
   smelt, dmgPct (alle Waffen), xI/xB/xA (Schaden % der Art, Takt dabei 8 % langsamer), minePct,
   tempo (m/s), acc (m/s²), warp (AU/s), dyn (kW Dynamo bei Vollschub, linear mit dem Schub – im Spiel bestätigt: 50 % Schub = 90 von 180 kW),
   fuel (E/s Treibstoff bei Vollschub), wf0 + wfA (Treibstoff je Warp: Grundwert + je AU), ws0 + wsA (Warp-Socket-Verschleiß % je Warp: Grundwert + je AU);
   fuel/wf/ws laut Spieldaten 0.7.2 (Warp braucht seitdem nur noch ein Drittel Treibstoff); Sprungantrieb I sitzt seit 0.7 im eigenen Sprung-Slot,
   jw = Verschleiß des Sprung-Sockets je Sprung (%), size/cap/loss (Kabelbaum). Module ohne eingerechnete Wirkung haben fx=0. */
const MODS_TXT = `AM-Raketenwerfer I|hi|18|20|0|-|dps=95;dt=A;rng=10000
Ionenkanone I|hi|15|35|60|F|dps=95;dt=I;rng=5000
Langrohr-Ionenkanone|hi|18|45|110|F|dps=95;dt=I;rng=9000
Railgun I|hi|12|25|0|-|dps=95;dt=B;rng=3000
AM-Raketenwerfer II|hi|18|20|0|-|dps=142.5;dt=A;rng=10000
Ionenkanone II|hi|15|35|75|F|dps=142.3;dt=I;rng=5000
Railgun II|hi|12|25|0|-|dps=142.5;dt=B;rng=3000
Bergbaulaser I|hi|10|20|90|M|mine=15;cyc=30;lst=1;rng=10000
Bergbaulaser II|hi|14|28|140|M|mine=25;cyc=30;lst=2;rng=12000
Schrottschneider|hi|12|24|100|M|scrap=1;rng=2000
Ausrichthilfe|mid|8|4|5|D|fx=0
Deflektor-Härter|mid|14|3|60|A|shRes=30
Deflektor-Modul I|mid|15|30|0|-|shield=6000
Deflektor-Nachlader|mid|18|20|250|A|fx=0
Deflektorverstärker I|mid|10|6|6|D|shPct=37
Großer Sammler|mid|6|8|4|D|fx=0
Nachbrenner|mid|8|10|80|A|ab=50
Nachführrechner|mid|12|3|0|-|fx=0
Nanitenreparatur|mid|12|15|150|A|fx=0
Schmelze an Bord I|mid|8|12|60|S|smelt=1
Solarzelle I|mid|5|2|0|-|solar=120
Stasis-Netz|mid|12|6|50|A|fx=0
Warp-Störer I|mid|15|10|60|A|fx=0
Zielmarkierer|mid|10|4|30|A|fx=0
Zielrechner|mid|12|3|0|-|fx=0
Deflektor-Modul II|mid|15|30|0|-|shield=9000
Deflektorverstärker II|mid|14|9|9|D|shPct=55
Warp-Störer II|mid|18|14|140|A|fx=0
Abbauverstärker|lo|10|4|0|-|minePct=10
Batterie I|lo|3|4|0|-|bat=3
Deflektor-Taktgeber|lo|6|4|0|-|shPct=-10
Dynamo-Regler|lo|5|2|0|-|dynPct=15
Energieverstärker|lo|8|3|0|-|harPct=25
Frachtraumerweiterung I|lo|4|2|0|-|cargoPct=33;spdPct=-5
Ionenfokussierer|lo|6|2|0|-|xI=10
Kühlkörper I|lo|4|3|0|-|fx=0
Leichtbaustreben|lo|3|2|0|-|accPct=15;arPct=-10
Panzerplatte I|lo|2|6|0|-|arPct=37;accPct=-5
Railgun-Stabilisator|lo|6|2|0|-|xB=10
Raketenlenkung|lo|6|2|0|-|xA=10
Reichweitenverstärker|lo|8|2|0|-|fx=0
Resistenzbeschichtung Antimaterie I|lo|2|3|0|-|resA=15
Resistenzbeschichtung Ballistik I|lo|2|3|0|-|resB=15
Resistenzbeschichtung Ionen I|lo|2|3|0|-|resI=15
Schubverstärker|lo|4|5|0|-|spdPct=10;cargoPct=-10
Strukturverstärkung|lo|3|5|0|-|huPct=20;spdPct=-5
Waffenverstärker|lo|12|4|8|D|dmgPct=10
Warp-Stabilisator|lo|10|2|0|-|fx=0
Batterie II|lo|5|6|0|-|bat=8
Frachtraumerweiterung II|lo|6|3|0|-|cargoPct=50;spdPct=-10
Kühlkörper II|lo|5|4|0|-|fx=0
Panzerplatte II|lo|3|9|0|-|arPct=55;accPct=-7.5
Resistenzbeschichtung Antimaterie II|lo|3|5|0|-|resA=25
Resistenzbeschichtung Ballistik II|lo|3|5|0|-|resB=25
Resistenzbeschichtung Ionen II|lo|3|5|0|-|resI=25
Kabelbaum S I|har|2|2|0|-|size=S;cap=175;loss=8
Kabelbaum S II|har|3|3|0|-|size=S;cap=220;loss=5
Kabelbaum M I|har|4|5|0|-|size=M;cap=260;loss=8
Kabelbaum M II|har|6|7|0|-|size=M;cap=325;loss=5
Kabelbaum L I|har|6|8|0|-|size=L;cap=375;loss=8
Kabelbaum L II|har|9|11|0|-|size=L;cap=470;loss=5
Antrieb I|drive|5|10|0|-|tempo=110;acc=10;warp=2;dyn=120;fuel=0.02;wf0=0.49;wfA=0.98;ws0=0.5;wsA=0.375
Antrieb II|drive|8|18|0|-|tempo=150;acc=14;warp=3;dyn=180;fuel=0.022;wf0=0.49;wfA=0.82;ws0=0.375;wsA=0.25
Sprungantrieb I|jump|5|10|0|-|jw=10
Warp-Reparaturmodul|hi|40|60|200|A|fx=0`;
/* Teure Sondermodule, die „Nur kaufbare Stufe-I-Module“ ebenfalls ausschließt (Grundpreis > 150.000 Cr) */
const PRICEY = new Set(['Langrohr-Ionenkanone', 'Deflektor-Nachlader', 'Sprungantrieb I']);
const MODS = MODS_TXT.trim().split('\n').map(l => {
  const [n, slot, cpu, net, kw, use, fx] = l.split('|'), m = {n, slot, cpu:+cpu, net:+net, kw:+kw, use, tier: / II$/.test(n) ? 2 : 1};
  fx.split(';').forEach(p => { const [k, v] = p.split('='); m[k] = isNaN(+v) ? v : +v; });
  m.pricey = PRICEY.has(n) || m.tier === 2;
  return m;
});
const MOD = Object.fromEntries(MODS.map(m => [m.n, m]));
/* je Modul die aufsummierbaren Zahlenwerte (für eine schnelle Bilanz im Optimierer) */
MODS.forEach(m => { m.ent = Object.entries(m).filter(([k, v]) => typeof v === 'number' && v && !['kw', 'tier', 'dps', 'mine', 'cyc', 'lst', 'rng', 'tempo', 'acc', 'warp', 'dyn', 'cap', 'loss', 'fuel', 'wf0', 'wfA', 'ws0', 'wsA', 'jw'].includes(k)); });
const SLOTS = [['hi', 'High'], ['mid', 'Mid'], ['lo', 'Low']];
const DT = {I:'Ionen', B:'Ballistik', A:'Antimaterie'};
const USE = {D:'dauernd', A:'aktiv', F:'beim Feuern', M:'beim Abbauen', S:'beim Schmelzen'};
const hullOf = id => HULLS.find(h => h.id === id) || HULLS[0];
/* Gestufte Upgrades an der Werft (Spieldaten 0.7.3, content/upgrades/ship_upgrades.yaml): 4 Linien × 4 Stufen, jede Stufe setzt die vorige
   voraus, Preis 1 Mio Cr × 5^(Stufe−1) = 1 / 5 / 25 / 125 Mio Cr. Wirkung je Stufe: CPU +5 fest, Netz/Fracht/Struktur+Ablator +5 % vom
   Rumpfwert; die Stufen zählen zusammen, Prozente mit gleichnamigen Modulboni addiert (gleiche Attribute wie die Module).
   Sie hängen am Schiff: Einpacken oder Zerstörung = weg. */
const UPG = {first:1e6, factor:5, max:4, lines:[
  {id:'cpu', n:'CPU', txt:'+5 CPU'}, {id:'net', n:'Netz', txt:'+5 % Netz'},
  {id:'cargo', n:'Frachtraum', txt:'+5 % Frachtraum'}, {id:'hull', n:'Struktur · Ablator', txt:'+5 % Struktur, +5 % Ablator'}]};
const upgPrice = lv => UPG.first * UPG.factor ** (lv - 1);            /* Preis der Stufe lv (1..4) */
const upgSpent = lv => { let c = 0; for (let i = 1; i <= lv; i++) c += upgPrice(i); return c; };
function upgOf(u) { const o = {}; for (const l of UPG.lines) { const v = Math.floor(+(u || {})[l.id] || 0); o[l.id] = Math.min(UPG.max, Math.max(0, v)); } return o; }
/* Rumpf mit eingebauten Upgrades: CPU und Netz direkt, Fracht/Struktur/Ablator als Prozent-Zuschlag für fitStats */
function upHull(h, u) {
  u = upgOf(u); if (!UPG.lines.some(l => u[l.id])) return h;
  return {...h, base0: h, upg: u, cpu: h.cpu + 5 * u.cpu, net: h.net * (1 + 0.05 * u.net), upCargo: 5 * u.cargo, upHu: 5 * u.hull, upAr: 5 * u.hull};
}
/* Fokuslinsen = Munition des Bergbaulasers (Spieldaten 0.7.3, content/items: lens_cycles = Zyklen je Linse, lens_yield = Ertragsfaktor).
   Die Linse im Laser bestimmt den Ertrag je Zyklus (m³ × Faktor) und wie viele Zyklen sie hält. */
const LENS = {'Fokuslinse': {cyc:10, y:1}, 'Harte Fokuslinse': {cyc:30, y:1}, 'Präzisionslinse': {cyc:8, y:1.35}};
const lensOf = n => LENS[n] ? n : 'Fokuslinse';
const harOf = (h, t = 1) => `Kabelbaum ${h.harness} ${'I'.repeat(t)}`;
function emptyFit(h) { return {drive:'Antrieb I', jump:null, harness:harOf(h), hi:Array(h.hi).fill(null), mid:Array(h.mid).fill(null), lo:Array(h.lo).fill(null), off:{}}; }
function stdFit(h) {
  const f = emptyFit(h); f.drive = h.std.drive; f.harness = h.std.harness; f.jump = h.std.jump || null;
  for (const [k] of SLOTS) (h.std[k] || []).forEach((n, i) => { f[k][i] = n; });
  return f;
}
/* Fitting bereinigen: Slotanzahl, unbekannte Module, falscher Slot oder falsche Kabelbaum-Größe */
function cleanFit(h, f) {
  const o = emptyFit(h); if (!f || typeof f !== 'object') return stdFit(h);
  o.drive = MOD[f.drive]?.slot === 'drive' ? f.drive : f.drive === null ? null : 'Antrieb I';
  /* bis 0.6.x war der Sprungantrieb ein Antrieb – alte Fittings: Sprungantrieb in den Sprung-Slot, Antrieb I als Antrieb */
  const jmp = f.jump ?? (f.drive === 'Sprungantrieb I' ? f.drive : null);
  o.jump = h.jump && MOD[jmp]?.slot === 'jump' ? jmp : null;
  o.harness = MOD[f.harness]?.slot === 'har' && MOD[f.harness].size === h.harness ? f.harness : harOf(h);
  for (const [k] of SLOTS) o[k] = o[k].map((_, i) => { const n = (f[k] || [])[i]; return MOD[n]?.slot === k ? n : null; });
  o.off = f.off && typeof f.off === 'object' ? {...f.off} : {};
  return o;
}
const slotList = f => [...SLOTS.flatMap(([k]) => f[k].map((n, i) => ({k: k + i, m: MOD[n]}))), {k:'drive', m:MOD[f.drive]}, {k:'jump', m:MOD[f.jump]}, {k:'har', m:MOD[f.harness]}].filter(x => x.m);
/* Verbraucher läuft? D immer, sonst Schalter „Modul läuft“ (Standard: an) */
const isOn = (f, x) => x.m.use === 'D' || !(f.off || {})[x.k];
/* Umgebung für die Strombilanz: Sonnenabstand (AU), Schub (0..1) und optional der im Spiel abgelesene Solarwert je Zelle (kW) */
const envOf = a => a && typeof a === 'object' ? a : {au: a ?? 1};
/* Solarleistung je Solarzelle I: im Spiel abgelesen, sonst 120 kW × (1 AU ÷ Abstand)^0,45 (Spieldaten solarFalloff = 0,45;
   passt zu Alex' Messung 104 kW im Silikatgürtel von tau Ceti, 1,3–1,55 AU → 1,37 AU) */
const solarAt = au => 120 / Math.max(0.05, au || 1) ** SOLAR_EXP;
const solarPer = env => env.solarKw > 0 ? env.solarKw : solarAt(env.au);
function fitStats(h, f, au = 1, full = true) {
  const env = envOf(au), thr = Math.min(1, Math.max(0, env.thr ?? 1));
  const sl = slotList(f).filter(x => x.k !== 'jump' || h.jump), S = {};
  for (const x of sl) for (const [k, v] of x.m.ent) S[k] = (S[k] || 0) + v;
  const sum = k => S[k] || 0, has = k => !!S[k];
  const drive = MOD[f.drive], har = MOD[f.harness], jmp = h.jump ? MOD[f.jump] : null;
  const wfF = 1 + (h.wfPct || 0) / 100, wsF = 1 + (h.wsPct || 0) / 100;
  const cpu = sum('cpu'), net = sum('net');
  const solar = sum('solar') / 120 * solarPer(env);
  /* Dynamo: Angabe gilt bei Vollschub, mit weniger Schub kommt weniger (Wiki); hier linear zum Schub (Annahme) */
  const dynMax = drive ? drive.dyn * h.dyn * (1 + sum('dynPct') / 100) : 0, dynamo = dynMax * thr;
  const harCap = har ? har.cap * (1 + sum('harPct') / 100) : 0, loss = har ? har.loss / 100 : 0;
  const cons = sl.filter(x => x.m.kw > 0 && isOn(f, x));
  const kwT = cons.reduce((s, x) => s + x.m.kw, 0), kwS = cons.filter(x => !x.m.ab).reduce((s, x) => s + x.m.kw, 0);
  const loadT = h.base + kwT, loadS = h.base + kwS;
  const harLoad = Math.max(loadT, loadS) * (1 + loss);
  /* Dauerbetrieb: alle Verbraucher an (Nachbrenner nur unter Schub). Stabil = Bilanz im Stand und unter Schub ≥ 0 und Kabelbaum reicht */
  const allKw = sl.filter(x => x.m.kw > 0), kwAllS = allKw.filter(x => !x.m.ab).reduce((s, x) => s + x.m.kw, 0), kwAllT = allKw.reduce((s, x) => s + x.m.kw, 0);
  /* Bilanz wie im Spiel: Erzeugung minus Verbrauch × (1 + Kabelbaum-Verlust) – geprüft an zwei Spiel-Screenshots (+7 kW und +1 kW) */
  const netAllS = solar - (h.base + kwAllS) * (1 + loss), netAllT = dynamo + solar - (h.base + kwAllT) * (1 + loss), harAll = (h.base + kwAllT) * (1 + loss);
  const stable = netAllS >= -1e-9 && netAllT >= -1e-9 && (!har || harAll <= harCap + 1e-9);
  const needSolar = netAllS < 0 ? Math.ceil(-netAllS / solarPer(env) - 1e-9) : 0;
  const useT = loadT * (1 + loss), useS = loadS * (1 + loss);
  const bat = sum('bat'), netT = dynamo + solar - useT, netS = solar - useS;
  /* Treibstoff und Warp (Spielwerte je Antrieb) */
  /* Rumpf-Boni (Matsushima +206 % Treibstoff, Argonaut −50 %) wirken auf Grundwert und Wert je AU */
  const fuelNow = drive?.fuel != null ? drive.fuel * thr : null, wfA = drive?.wfA != null ? drive.wfA * wfF : null, wf0 = drive?.wf0 != null ? drive.wf0 * wfF : null;
  const warpRange = wfA ? Math.max(0, (h.tank - wf0) / wfA) : null;
  const runOf = n => n >= -1e-9 ? Infinity : bat * 3600 / -n;
  const cargo = Math.max(0, h.cargo * (1 + (sum('cargoPct') + (h.upCargo || 0)) / 100)), pod = h.pod || 0;
  const speed = Math.max(0, ((drive?.tempo || 0) + h.spd) * (1 + sum('spdPct') / 100));
  const abOn = sl.some(x => x.m.ab && isOn(f, x)), speedAB = speed * (1 + (has('ab') ? 0.5 : 0));
  const acc = (drive?.acc || 0) * (1 + sum('accPct') / 100), warp = drive?.warp || 0;
  const shield = sum('shield') * Math.max(0, 1 + (sum('shPct') + (h.shPct || 0)) / 100), armor = h.armor * Math.max(0, 1 + (sum('arPct') + (h.upAr || 0)) / 100), hull = h.hull * (1 + (sum('huPct') + (h.upHu || 0)) / 100);
  const harden = sl.filter(x => x.m.shRes && isOn(f, x)).reduce((s, x) => s + x.m.shRes, 0);
  /* Aushalten (EHP): Schild, Panzerung und Rumpf, je mit Resistenz hochgerechnet (max. 75 %, Annahme).
     Gesamtwert für gemischten Schaden (je ein Drittel Ionen/Ballistik/Antimaterie): HP ÷ durchschnittlich durchgelassener Anteil */
  const res = {}, ehpT = {}; let ps = 0, pa = 0;
  for (const t of Object.keys(DT)) {
    const r = Math.min(0.75, sum('res' + t) / 100), rs = Math.min(0.75, r + harden / 100);
    res[t] = {shield: rs, armor: r}; ps += (1 - rs) / 3; pa += (1 - r) / 3;
    ehpT[t] = shield / (1 - rs) + armor / (1 - r) + hull;
  }
  const ehp = shield / ps + armor / pa + hull;
  const dps = sl.filter(x => x.m.dps).reduce((s, x) => s + x.m.dps * (1 + (sum('dmgPct') + sum('x' + x.m.dt)) / 100) / (1 + 0.8 * sum('x' + x.m.dt) / 100), 0);
  const lasers = sl.filter(x => x.m.mine);
  const lens = lensOf(env.lens), LZ = LENS[lens];
  const cycMin = lasers.reduce((s, x) => s + 60 / x.m.cyc, 0);                     /* Laserzyklen je Minute, alle Laser zusammen */
  const mine = lasers.reduce((s, x) => s + x.m.mine * 60 / x.m.cyc, 0) * LZ.y * (1 + (sum('minePct') + (h.yieldPct || 0)) / 100);
  const lensH = cycMin * 60 / LZ.cyc;                                                 /* verbrauchte Linsen je Stunde Abbau */
  /* Dauerabbau im Stand (Entladen am Gürtel, kein Laden an der Station): Strom für die Laser = Solar − (Grundlast + Dauerverbraucher)
     × (1 + Verlust). Reicht er nicht, laufen die Laser im Schnitt nur den Anteil duty der Zeit (Batterie leer → abschalten, laden,
     wieder an). Im Spiel geprüft 21.12.: Armadillo 3× Laser II, 3 Solar bei ~2,2 AU → 255 kW Solar, −199 kW, Batterie in 2 Min leer. */
  const laserKw = lasers.reduce((s, x) => s + x.m.kw, 0) * (1 + loss);
  const dauerKw = sl.filter(x => x.m.kw > 0 && x.m.use === 'D').reduce((s, x) => s + x.m.kw, 0);
  const avail = solar - (h.base + dauerKw) * (1 + loss);
  const duty = laserKw > 0 ? Math.min(1, Math.max(0, avail / laserKw)) : 1, mineAvg = mine * duty;
  const mineDef = Math.max(0, laserKw - avail), mineRunMin = mineDef > 0 ? bat * 60 / mineDef : Infinity;   /* volle Batterie reicht so lange */
  const Q = cargo + (h.pod || 0);
  const fillMin = !(mine > 0) ? Infinity : mine * mineRunMin >= Q ? Q / mine : mineAvg > 0 ? mineRunMin + (Q - mine * mineRunMin) / mineAvg : Infinity;
  const fillCont = mineAvg > 0 ? Q / mineAvg : Infinity;
  const lst = Math.max(0, ...lasers.map(x => x.m.lst));
  const solarN = sl.filter(x => x.m.solar).length;
  const errs = !drive || !har || !bat || cpu > h.cpu || net > h.net || harLoad > harCap + 1e-9 || (netS < 0 && !bat), issues = [];
  if (full) {
  if (!drive) issues.push(['err', 'Kein Antrieb eingebaut.']);
  if (!har) issues.push(['err', 'Kein Kabelbaum eingebaut.']);
  /* Spiel 0.7.2: „Ablegen geht nicht: keine Batterie eingebaut.“ Ohne Batterie kein Start */
  if (!bat) issues.push(['err', 'Keine Batterie eingebaut: Ablegen geht im Spiel nicht. Mindestens eine Batterie (Low-Slot) einbauen.']);
  if (cpu > h.cpu) issues.push(['err', `CPU überlastet: ${fmt(cpu)} von ${fmt(h.cpu)}.`]);
  if (net > h.net) issues.push(['err', `Netz überlastet: ${fmt(net)} von ${fmt(h.net)}.`]);
  if (har && harLoad > harCap + 1e-9) issues.push(['err', `Kabelbaum überlastet: ${fmt(harLoad)} kW von ${fmt(harCap)} kW Durchsatz.`]);
  if (netS < 0 && bat) issues.push(['warn', `Im Stand fehlen ${fmt(-netS)} kW: Batterie leer nach ${fmtT(runOf(netS))}, dann BLACKOUT.`]);
  if (netT < 0) issues.push(['warn', `Auch unter Schub fehlen ${fmt(-netT)} kW: Batterie leer nach ${fmtT(runOf(netT))}.`]);
  if (lasers.length && duty < 1 - 1e-9) issues.push(['warn', `Dauerabbau im Stand: Der Strom reicht nur für ${fmt(Math.round(duty * 100))} % Laserzeit (Laser brauchen ${fmt(Math.round(laserKw))} kW, frei sind ${fmt(Math.max(0, Math.round(avail)))} kW). Im Schnitt ${fmt(Math.round(mineAvg * 10) / 10)} statt ${fmt(Math.round(mine * 10) / 10)} m³/Min, die volle Batterie reicht ${fmtT(mineRunMin * 60)}. Mehr Laser bringen hier kein Erz mehr, nur öfter Ab- und Einschalten.`]);
  if (lasers.length && !has('solar')) issues.push(['info', 'Bergbau ohne Solarzelle: Im Stand läuft alles über die Batterie.']);
  }
  return {cpu, net, solar, dynamo, harCap, loss, harLoad, loadT, loadS, bat, netT, netS, runT: runOf(netT), runS: runOf(netS),
    cargo, pod, speed, speedAB, abOn, acc, warp, shield, armor, hull, res, ehpT, ehp, dps, mine, mineAvg, duty, laserKw, mineAvail: avail, mineRunMin, fillCont, lst, lens, lensH, smelt: has('smelt'), solarN, freeMid: f.mid.filter(n => !n).length, thr, dynMax, netAllS, netAllT, harAll, stable, needSolar, solarPer: solarPer(env), useT, useS,
    fuelFull: drive?.fuel ?? null, fuelNow, wf0, wfA, ws0: drive?.ws0 != null ? drive.ws0 * wsF : null, wsA: drive?.wsA != null ? drive.wsA * wsF : null, jw: jmp?.jw ?? null, jumpOk: !!h.jump, warpRange,
    fillMin, issues, ok: !errs};
}

/* ---- Fitting-Optimierer: lokale Suche (Einzel- und Paartausch) über alle Slots, mehrere Startpunkte ---- */
const ROLES = [['fracht', '📦 Transporter / Frachter', 'maximaler Laderaum'], ['bergbau', '⛏️ Bergbau / Miner', 'maximale Abbaurate ohne Blackout im Stand'], ['kampf', '⚔️ Kampf / Gefecht', 'Schaden × Aushalten'], ['allround', '🛡️ Allrounder / Sicher', 'autark mit Solarzelle, ausgewogen']];
const PREFS = [['fast', '🚀 Schneller fliegen / warpen'], ['autark', '☀️ Autark ohne Blackout'], ['stable', '⚖️ Komplett stabil (alles an)'], ['smelt', '🔥 Mit Bordschmelze'], ['t1', '🛒 Nur kaufbare Stufe-I-Module']];
/* Betriebszustände für die Rolle: was läuft beim typischen Einsatz */
function roleOff(h, f, role, P) {
  f.off = {};
  if (P.stable) return f;   /* komplett stabil: alle Verbraucher laufen */
  for (const x of slotList(f)) {
    if (x.m.use === 'D' || x.m.use === '-') continue;
    const on = x.m.use === 'F' ? role === 'kampf'
      : x.m.use === 'M' ? (role === 'bergbau' || role === 'allround') && !!x.m.mine
      : x.m.use === 'S' ? role === 'bergbau' || !!P.smelt
      : x.m.ab ? !!P.fast : x.m.shRes ? role === 'kampf' : false;
    if (!on) f.off[x.k] = true;
  }
  return f;
}
const modCost = n => best(n, '*', 'buy') ?? REF[n] ?? 0;
function fitScore(h, f, role, P, au, costs, lam) {
  const s = fitStats(h, f, au, false); let v = 0;
  v += Math.max(0, s.cpu - h.cpu) / h.cpu + Math.max(0, s.net - h.net) / h.net + (s.harCap ? Math.max(0, s.harLoad - s.harCap) / s.harCap : 1);
  if (!f.drive) v += 1;
  if (!s.bat) v += 1;   /* Pflicht: ohne Batterie kann man im Spiel nicht ablegen */
  if (P.autark || role === 'allround') { if (!s.solarN) v += 1; if (s.netS < 0) v += -s.netS / 100; }
  if (P.smelt && !s.smelt) v += 1;
  if (P.stable) v += Math.max(0, -s.netAllS) / 100 + Math.max(0, -s.netAllT) / 100 + (s.harCap ? Math.max(0, s.harAll - s.harCap) / s.harCap : 0);
  if (role === 'bergbau' && !s.mine) v += 1;
  if (role === 'kampf') { if (!s.dps) v += 1; if (s.runT < 120) v += (120 - s.runT) / 120; }
  let sc = role === 'fracht' ? s.cargo * (1 + s.ehp * 1e-7)
    : role === 'bergbau' ? s.mineAvg * (s.duty < 1 - 1e-9 ? 0.9 : 1) * (1 + s.cargo * 1e-6)   /* Dauerabbau zählt; Ein-/Ausschalten muss mehr als 10 % bringen */
    : role === 'kampf' ? s.dps * s.ehp / 1e4
    : (s.cargo / h.cargo) ** 0.25 * (s.ehp / (h.armor + h.hull)) ** 0.35 * (1 + s.mineAvg / 30) ** 0.2 * (1 + s.dps / 95) ** 0.2;
  sc *= P.fast ? (s.speedAB / 110) * (s.warp / 2) * Math.sqrt(Math.max(0.1, s.acc) / 10) : 1 + s.speed * 1e-6;
  const cost = slotList(f).reduce((a, x) => a + (costs ? costs[x.m.n] : modCost(x.m.n)), 0);
  sc *= 1 - cost * 1e-10;
  /* weich (lam): Verstöße kosten Punkte, damit die Suche kurz durch ungültige Fittings gehen kann; hart: ungültig = verworfen */
  if (lam) return {ok: v <= 1e-9, score: (sc + 1e-3) * Math.exp(-lam * v), s};
  return v > 1e-9 ? {ok:false, score:-1e6 - v * 1e3, s} : {ok:true, score:sc, s};
}
/* Welche Module für die Rolle überhaupt etwas bringen (verkleinert den Suchraum, Strom/Kabelbaum-Helfer immer dabei) */
const RK = {
  fracht: ['cargoPct', 'shield', 'shPct', 'arPct', 'huPct'],
  bergbau: ['mine', 'minePct', 'cargoPct'],
  kampf: ['dps', 'dmgPct', 'xI', 'xB', 'xA', 'shield', 'shPct', 'shRes', 'arPct', 'huPct', 'resI', 'resB', 'resA'],
  allround: null};
function relevant(m, role, P) {
  if (m.solar || m.bat || m.harPct || m.dynPct || (P.smelt && m.smelt)) return true;
  if (P.fast && (m.ab || m.spdPct > 0 || m.accPct > 0)) return true;
  const ks = RK[role];
  return !ks || ks.some(k => m[k] > 0);
}
function optimize(h, role, P = {}, au = 1, maxExact = 60000) {
  const allow = m => !P.t1 || !m.pricey;
  /* Sprung-Slot wird nicht optimiert: P.jump (das bisher eingebaute Sprungmodul) bleibt drin und zählt bei CPU/Netz mit */
  const J = h.jump && MOD[P.jump]?.slot === 'jump' ? P.jump : null;
  const C = {drive: MODS.filter(m => m.slot === 'drive' && allow(m)).map(m => m.n), har: MODS.filter(m => m.slot === 'har' && m.size === h.harness && allow(m)).map(m => m.n)};
  for (const [k] of SLOTS) C[k] = [null, ...MODS.filter(m => m.slot === k && m.fx !== 0 && allow(m) && relevant(m, role, P)).map(m => m.n)];
  const pos = [...SLOTS.flatMap(([k]) => Array.from({length: h[k]}, (_, i) => [k, i])), ['drive'], ['har']];
  const get = (f, p) => p[0] === 'drive' ? f.drive : p[0] === 'har' ? f.harness : f[p[0]][p[1]];
  const set = (f, p, n) => { if (p[0] === 'drive') f.drive = n; else if (p[0] === 'har') f.harness = n; else f[p[0]][p[1]] = n; };
  const cand = p => C[p[0]];
  const costs = Object.fromEntries(MODS.map(m => [m.n, modCost(m.n)]));
  let lam = 0;
  const ev = f => fitScore(h, roleOff(h, f, role, P), role, P, au, costs, lam);
  const singles = f => {
    let cur = ev(f).score;
    for (let pass = 0, imp = true; imp && pass < 40; pass++) {
      imp = false;
      for (const p of pos) {
        const old = get(f, p); let bn = old, bs = cur;
        for (const n of cand(p)) { if (n === old) continue; set(f, p, n); const s = ev(f).score; evals++; if (s > bs + 1e-9) { bs = s; bn = n; } }
        set(f, p, bn); if (bn !== old) { cur = bs; imp = true; }
      }
      canon(f);
    }
  };
  const copy = f => ({...f, hi:[...f.hi], mid:[...f.mid], lo:[...f.lo], off:{}});
  const canon = f => { for (const [k] of SLOTS) f[k].sort((a, b) => (a === null) - (b === null) || String(a).localeCompare(String(b))); return f; };
  const fix = f => { f.jump = J; if (!C.drive.includes(f.drive)) f.drive = C.drive[0]; if (!C.har.includes(f.harness)) f.harness = C.har[0]; for (const [k] of SLOTS) f[k] = f[k].map(n => C[k].includes(n) ? n : null); return f; };
  let evals = 0;
  /* Kleiner Suchraum: alle Kombinationen vollständig prüfen (exakt), mit CPU/Netz-Abbruch */
  const multi = (c, n, from = 0) => n === 0 ? [[]] : c.slice(from).flatMap((x, i) => multi(c, n - 1, from + i).map(r => [x, ...r]));
  const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
  const size = SLOTS.reduce((a, [k]) => a * binom(C[k].length + h[k] - 1, h[k]), C.drive.length * C.har.length);
  if (size <= maxExact) {
    const cu = l => l.reduce((a, n) => a + (n ? MOD[n].cpu : 0), 0), ne = l => l.reduce((a, n) => a + (n ? MOD[n].net : 0), 0);
    const G = Object.fromEntries(SLOTS.map(([k]) => [k, multi(C[k], h[k]).map(l => ({l, c: cu(l), n: ne(l)}))]));
    let bestF = null, bestS = -Infinity;
    for (const d of C.drive) for (const hr of C.har) {
      const c0 = MOD[d].cpu + MOD[hr].cpu + (J ? MOD[J].cpu : 0), n0 = MOD[d].net + MOD[hr].net + (J ? MOD[J].net : 0);
      for (const a of G.hi) { if (c0 + a.c > h.cpu || n0 + a.n > h.net) continue;
        for (const b of G.mid) { if (c0 + a.c + b.c > h.cpu || n0 + a.n + b.n > h.net) continue;
          for (const c of G.lo) { if (c0 + a.c + b.c + c.c > h.cpu || n0 + a.n + b.n + c.n > h.net) continue;
            const f = {drive:d, jump:J, harness:hr, hi:a.l, mid:b.l, lo:c.l, off:{}}, sc = ev(f).score; evals++;
            if (sc > bestS) { bestS = sc; bestF = copy(f); } } } }
    }
    if (bestF) { canon(bestF); const r = fitScore(h, roleOff(h, bestF, role, P), role, P, au); return {fit: bestF, ok: r.ok, score: r.score, stats: r.s, evals, exact: true}; }
  }
  /* Startpunkte: leer mit jeder Kern-Kombination (Antrieb × Kabelbaum), Werft-Standard und einige zufällige (fester Seed, reproduzierbar) */
  let seed = 12345; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  const starts = [stdFit(h)];
  for (const d of C.drive) for (const hr of C.har) starts.push({...emptyFit(h), drive:d, harness:hr});
  for (let i = 0; i < 3; i++) { const f = emptyFit(h); for (const p of pos) { const c = cand(p); set(f, p, c[rnd(c.length)]); } starts.push(f); }
  /* Phase 1: je Start Einzeltausch mit wachsender Strafe für Verstöße (weich), dann streng */
  const res = starts.map(st => { const f = canon(fix(copy(st))); for (lam of [0.3, 1, 3, 10, 0]) singles(f); return {f, s: ev(f).score}; });
  res.sort((x, y) => y.s - x.s);
  const seen = new Set(), top = res.filter(x => { const k = JSON.stringify([x.f.drive, x.f.harness, x.f.hi, x.f.mid, x.f.lo]); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
  /* Phase 2: die besten Kandidaten streng mit Einzel- und Paartausch verfeinern */
  let bestF = null, bestS = -Infinity;
  for (const {f} of top) {
    let cur = ev(f).score;
    for (let pass = 0; pass < 40; pass++) {
      const before = cur; singles(f); cur = ev(f).score;
      if (cur > before + 1e-9) continue;
      /* Paartausch: zwei Slots gleichzeitig ändern (z. B. Laser + Batterie), um lokale Optima zu verlassen */
      let bp = null;
      pairs: for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++) {
        const pa = pos[a], pb = pos[b], oa = get(f, pa), ob = get(f, pb);
        for (const na of cand(pa)) for (const nb of cand(pb)) {
          if (na === oa && nb === ob) continue;
          set(f, pa, na); set(f, pb, nb); const s = ev(f).score; evals++;
          set(f, pa, oa); set(f, pb, ob);
          if (s > cur + 1e-9) { bp = {pa, pb, na, nb, s}; break pairs; }
        }
      }
      if (!bp) break;
      set(f, bp.pa, bp.na); set(f, bp.pb, bp.nb); cur = bp.s; canon(f);
    }
    if (cur > bestS) { bestS = cur; bestF = copy(f); }
  }
  /* Phase 3: Störung und Neuaufbau (iterierte lokale Suche): 2-3 Slots zufällig ändern, weich/streng verbessern, Besseres behalten */
  for (let it = 0; it < 30; it++) {
    const f = copy(bestF), k = 2 + rnd(2);
    for (let j = 0; j < k; j++) { const p = pos[rnd(pos.length)], c = cand(p); set(f, p, c[rnd(c.length)]); }
    canon(f); for (lam of [0.3, 1, 3, 10, 0]) singles(f);
    const sc = ev(f).score; if (sc > bestS + 1e-9) { bestS = sc; bestF = copy(f); }
  }
  const r = fitScore(h, roleOff(h, bestF, role, P), role, P, au);
  return {fit: bestF, ok: r.ok, score: r.score, stats: r.s, evals};
}
