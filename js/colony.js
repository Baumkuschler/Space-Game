/* Kolonie: Ausbau in drei Stufen bis 35 Gebäude, abhakbar, dazu Ketten, Veredelung und Bausatz-Gewinne.
   Werte aus dem Spielkatalog 0.6.1 (colonyBuildings) und Alex' Marktbildern vom 11.12.2026 (tau Ceti / 40 Eridani B). */
"use strict";
/* key: [Name, Strom kW (+ erzeugt, − verbraucht), Arbeitsplätze, Klone/h erzeugt, Leistung pro Stunde] */
const COL_B = {
  admin:  ['Verwaltungszentrum', -8, 0, 0, 'Pflicht, Herz der Kolonie'],
  dome:   ['Luftkuppel', -2, 0, 0, 'Luftversorgung, Pflicht'],
  cc:     ['Klonzentrum', -10, 0, 0, 'Pflicht für Klone, lagert 30'],
  pod:    ['Klonkammer', -6, 0, 3.9, '3,9 Klone (je 1 Protein)'],
  solar:  ['Solarfeld', 135, 0, 0, '+135 kW Strom'],
  ghW:    ['Gewächshaus (Weizen)', -25, 12, 0, '12 Weizen'],
  ghH:    ['Gewächshaus (Heilkraut)', -25, 12, 0, '7,2 Heilkraut'],
  mill:   ['Mühle', -10, 3, 0, '12 Weizen → 12 Weizenschrot'],
  pump:   ['Wasserpumpe', -15, 8, 0, '12,1 Wasser'],
  insect: ['Insektenfarm', -12, 6, 0, '33,6 Pflanzenreste → 26 Protein + 16,8 Dünger'],
  mixer:  ['Mischanlage', -18, 4, 0, '67,2 Rohboden + 16,8 Dünger → 67,2 Fruchtbare Erde'],
  excav:  ['Abbau-Fahrzeug', -20, 2, 0, '67,2 Rohboden'],
};
/* Stufen: was jeweils neu dazukommt (Reihenfolge = Aufstellreihenfolge) */
const COL_STAGES = [
  {n: 1, t: 'Start', ph: '~4.000', add: [['admin', 1], ['dome', 1], ['solar', 1], ['cc', 1], ['pod', 2], ['pump', 1], ['ghW', 1], ['mill', 1]],
    txt: 'Liefert 12 Weizenschrot pro Stunde. Mit dem übrigen Wasser etwa 1 Whisky/h, den Rest Schrot verkaufen. Fruchtbare Erde und Protein in tau Ceti zukaufen (unter 1.000 Cr/h).'},
  {n: 2, t: 'Selbstversorgung', ph: '~13.000', add: [['solar', 1], ['pod', 4], ['insect', 1], ['mixer', 1], ['excav', 1], ['pump', 1], ['ghH', 2]],
    txt: 'Erde und Protein macht die Kolonie jetzt selbst. Dazu 14,4 Heilkraut/h (2 Booster) und 12 Schrot/h.'},
  {n: 3, t: 'Endausbau bis 35', ph: '~32.000', add: [['solar', 1], ['pod', 2], ['pump', 1], ['ghH', 1], ['pod', 2], ['pump', 1], ['ghH', 1], ['solar', 1], ['pod', 2], ['pump', 1], ['ghH', 1], ['pump', 1]],
    txt: 'Dreimal derselbe Block: 2 Klonkammern + 1 Wasserpumpe + 1 Gewächshaus Heilkraut, dazu 2 Solarfelder und am Ende eine letzte Pumpe. Ergebnis pro Stunde etwa 5 Booster, 3 Whisky und etwas Schrot.'},
];
/* Abhak-Liste: jede Instanz einzeln, Schlüssel "pod#3" = die 3. Klonkammer insgesamt */
function colItems() {
  const cnt = {};
  return COL_STAGES.map(s => ({...s, items: s.add.flatMap(([k, n]) => Array.from({length: n}, () => { cnt[k] = (cnt[k] || 0) + 1; return {k, i: cnt[k], id: k + '#' + cnt[k]}; })) }));
}
function colHave() { return (state.colony && state.colony.have) || {}; }
/* Bilanz der abgehakten Gebäude: Strom, Klone erzeugt / benötigt (Klon lebt 3 h → 1/3 Klon pro Arbeitsplatz und Stunde) */
function colBalance(have) {
  let kw = 0, slots = 0, clones = 0, n = 0, cc = false;
  for (const id of Object.keys(have || {})) {
    if (!have[id]) continue;
    const b = COL_B[id.split('#')[0]]; if (!b) continue;
    n++; kw += b[1]; slots += b[2]; clones += b[3]; if (id.startsWith('cc#')) cc = true;
  }
  return {n, kw, need: slots / 3, clones: cc ? clones : 0};
}
const colTbl = (h, rows) => `<div class="tw"><table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const colF = x => Math.round(x).toLocaleString('de-DE');
/* Bausatz-Gewinne: selbst gebaut in 40 Eridani B (Gebühr + Bauteile zu 115 %), Ankauf tau Ceti laut Bild 11.12. */
const COL_KITS = [
  ['Solarfeld', 28980, 47347, 3, '70 / 70 / 140', 40, 70],
  ['Insektenfarm', 61971, 94809, 6, '30 / 30 / 60', 16, 30],
  ['Mischanlage', 41084, 62618, 4, '51 / 50 / 100', 24, 49],
  ['Verwaltungszentrum', 125855, 189618, 12, '20 / 20 / 50', 11, 30],
  ['Forschungsstation', 83920, 126412, 8, '20 / 20 / 50', 11, 30],
  ['Klonkammer', 30603, 46100, 3, '74 / 70 / 140', 31, 66],
  ['Mühle', 31004, 45513, 3, '76 / 70 / 140', 28, 64],
  ['Luftkuppel', 19090, 27707, 2, '131 / 100 / 200', 27, 69],
  ['Gewächshaus', 120198, 166028, 12, '27 / 20 / 50', 5, 23],
  ['Abbau-Fahrzeug', 20532, 26187, 2, '147 / 100 / 200', 2, 53],
  ['Klonzentrum', 126360, 151562, 12, '33 / 20 / 50', 0, 16],
  ['Wasserpumpe', 84054, 93546, 8, '39 / 20 / 50', 0, 11],
];
/* Gangnetz je Stufe (neu dazu): [Gangknoten, Gangstücke], passend zum Anordnungsplan */
const COL_NET = {1: [2, 7], 2: [4, 8], 3: [4, 8]};
/* Bedarf bis einschließlich Stufe n, Bestand aus state.colony.net, fehlende Menge */
function colNetNeed(n, stock) {
  let k = 0, g = 0; for (let i = 1; i <= n; i++) { k += COL_NET[i][0]; g += COL_NET[i][1]; }
  const sk = (stock && stock.k) || 0, sg = (stock && stock.g) || 0;
  return {k, g, missK: Math.max(0, k - sk), missG: Math.max(0, g - sg)};
}
function renderColony() {
  const have = colHave(), st = colItems(), bal = colBalance(have);
  const stages = st.map(s => {
    const net = colNetNeed(s.n, state.colony && state.colony.net), nid = 'net#' + s.n, nk = COL_NET[s.n];
    const done = s.items.filter(x => have[x.id]).length, all = done === s.items.length && !!have[nid];
    const rows = s.items.map(x => `<label class="chk"><input type="checkbox" data-col="${x.id}"${have[x.id] ? ' checked' : ''}> ${esc(COL_B[x.k][0])} <span class="rank">#${x.i}</span></label>`).join('');
    return `<div class="card"${all ? ' style="border-color:var(--ok)"' : ''}><h3 style="margin:0 0 4px">${all ? '✅' : '⬜'} Stufe ${s.n}: ${s.t} <span class="pill${all ? ' ok' : ''}">${done} / ${s.items.length}</span> <span class="pill">${s.ph} Cr/h</span></h3>
      <div class="sub" style="margin-top:0">${s.txt}</div>
      <div class="colgrid">${rows}</div>
      <div class="colnet"><label class="chk"><input type="checkbox" data-col="${nid}"${have[nid] ? ' checked' : ''}> <b>Gangnetz gelegt:</b> ${nk[0]} Gangknoten + ${nk[1]} Gangstücke</label>
        <span class="rank">Bis hier insgesamt ${net.k} Knoten und ${net.g} Gangstücke. ${net.missK || net.missG ? `<b style="color:var(--bad)">Fehlt dir noch: ${net.missK ? net.missK + ' Knoten' : ''}${net.missK && net.missG ? ' und ' : ''}${net.missG ? net.missG + ' Gangstücke' : ''}</b>` : '<b style="color:var(--ok)">Dein Bestand reicht.</b>'}</span></div>
      <div class="row"><button class="b" data-act="colAll" data-s="${s.n}">Alle abhaken</button><button data-act="colNone" data-s="${s.n}">Alle entfernen</button></div></div>`;
  }).join('');
  const next = st.flatMap(s => s.items.map(x => ({...x, s: s.n}))).find(x => !have[x.id]);
  const kwOk = bal.kw >= 0, clOk = bal.clones >= bal.need - 0.05;
  const status = `<div class="card"><div class="row" style="gap:8px;align-items:center">
    <span class="pill">${bal.n} / 35 Gebäude</span>
    <span class="pill ${kwOk ? 'ok' : 'warn'}">Strom ${bal.kw >= 0 ? '+' : ''}${colF(bal.kw)} kW</span>
    <span class="pill ${clOk ? 'ok' : 'warn'}">Klone ${bal.clones.toFixed(1).replace('.', ',')} / ${bal.need.toFixed(1).replace('.', ',')} pro h</span>
    ${next ? `<span class="pill">Als Nächstes: ${esc(COL_B[next.k][0])} (Stufe ${next.s})</span>` : '<span class="pill ok">Endausbau fertig</span>'}</div>
    <div class="row" style="gap:8px;align-items:end;margin-top:8px"><label>Meine Gangknoten (inkl. verbaute)<input type="number" min="0" data-colnet="k" value="${(state.colony && state.colony.net && state.colony.net.k) || 0}" style="width:90px"></label><label>Meine Gangstücke (inkl. verbaute)<input type="number" min="0" data-colnet="g" value="${(state.colony && state.colony.net && state.colony.net.g) || 0}" style="width:90px"></label>
      <span class="rank">Gangnetz gesamt bis Stufe 3: 10 Knoten, 23 Gangstücke (+ 1 Luftkuppel als Kreuzung). Pro Stufe steht unten, was dir noch fehlt.</span></div>
    <div class="sub">Bilanz der abgehakten Gebäude. Strom muss ≥ 0 sein. Erzeugte Klone sollten die benötigten decken (ein Klon lebt 3 h, also 1/3 Klon pro Arbeitsplatz und Stunde), sonst laufen die Gebäude nur anteilig.</div></div>`;
  const bt = colTbl(['Gebäude', 'Strom (kW)', 'Arbeitsplätze', 'Leistung pro Stunde (voll besetzt)'],
    Object.values(COL_B).map(b => [esc(b[0]), (b[1] > 0 ? '+' : '') + b[1], b[2] || '–', esc(b[4])]));
  const kt = colTbl(['Bausatz', 'Kosten selbst gebaut', 'Ankauf tau Ceti', 'Gewinn/Stück', 'Gewinn/Fabrik-Min', 'Bestand jetzt / normal / max', 'Stück bis Gewinn halbiert', 'Stück bis kein Gewinn'],
    COL_KITS.map(([n, c, p, m, s, h, z]) => [esc(n), colF(c), colF(p), colF(p - c), colF((p - c) / m), s, h, z]));
  const vt = colTbl(['Ernte → Produkt', 'Wo', 'Ertrag pro Gewächshaus (Cr/h)', 'Extra pro Stunde'], [
    ['Weizen → Schrot → Erd-Whisky (3 Schrot + 7 Wasser)', 'Mühle + Labor', '~10.200', '1 Mühle, 28 Wasser'],
    ['Weizen → Schrot → Bio-Treibstoff (1 Schrot + 1 Wasser = 8)', 'Mühle + Raffinerie', '~7.000', '1 Mühle, 12 Wasser'],
    ['Heilkraut → Bergbau-Booster, verkauft in 40 Eridani B (6.584 Cr)', 'Labor', '~6.800', '7 Wasser'],
    ['Heilkraut → Booster in tau Ceti (4.870 Cr)', 'Labor', '~5.000', '7 Wasser'],
    ['Hanf → Strukturplatten (1 Hanf + 2 Schlacke)', 'Fabrik', '~4.900', '29 Schlacke'],
    ['Heilkraut → Medizinkiste (7 Kraut + 7 Wasser = 3)', 'Labor', '~4.700', '7 Wasser'],
    ['Weizenschrot roh', 'Mühle', '~2.660', '1 Mühle'],
    ['Hanf / Weizen / Heilkraut roh', '–', '~2.310 / 2.200 / 1.970', '–']]);
  return `<h2>🌱 Kolonie</h2>${status}${stages}
  <details class="card"><summary><b>Gebäude: Strom, Arbeitsplätze, Leistung</b></summary>${bt}
    <div class="sub">Bausätze gibt es nur in 40 Eridani B (kaufen oder in der Fabrik bauen). tau Ceti kauft sie nur an. Limit 35 Gebäude; ob Gangstücke mitzählen, ist offen.</div></details>
  <details class="card" open><summary><b>Anordnungsplan: von innen (Stufe 1) nach außen (Stufe 3)</b></summary>${colPlanSvg()}
    ${[1, 2, 3].map(n => `<div class="sub" style="margin-top:8px"><b>Stufe ${n}:</b></div><ol style="margin:4px 0">${COL_STEPS[n].map(x => `<li>${x}</li>`).join('')}</ol>`).join('')}
    <div class="sub"><b>Material:</b> Stufe 1: 2 Gangknoten, 7 Gangstücke. Bis Stufe 2: 6 Knoten, 15 Gangstücke. Bis Stufe 3: 10 Knoten, 23 Gangstücke. <b>Annahmen:</b> Verwaltungszentrum hat Anschlüsse nach Ost und West; die Klonkammern docken am Klonzentrum an; die Kuppel reicht bis an die Enden der Arme (sonst Pumpe 6 gegen eine 2. Kuppel bei K4 tauschen).</div></details>
  <details class="card" open><summary><b>Anschließen: Gangnetz, Knoten, Luftkuppeln</b></summary><ul>
    <li><b>„Kein freier Anschluss in der Nähe“:</b> Setz einen Gangknoten in einen bestehenden Gang, das gibt zwei neue Anschlüsse. „Gang“ darüber macht ihn wieder zum geraden Stück.</li>
    <li><b>Gangstück</b> (790 Cr): gerades Stück, verlängert das Netz. <b>Gangknoten</b> (7.900 Cr): 4 Anschlüsse, hier verzweigt das Netz.</li>
    <li><b>Luftkuppel:</b> auch eine 4er-Kreuzung im Gangnetz und verteilt Luft im Umkreis. Gebäude ohne Kuppel in Reichweite arbeiten nicht.</li>
    <li><b>Klonkammern</b> docken direkt am Klonzentrum an, so viele, wie es Anschlusspunkte hat.</li></ul>
    <div class="sub"><b>Layout:</b> Vom Verwaltungszentrum eine lange gerade Hauptstraße ziehen. Alle paar Gangstücke einen Knoten oder eine Luftkuppel einsetzen: zwei Anschlüsse führen die Straße weiter, links und rechts kommt je ein Gebäude dran. Kuppeln so verteilen, dass jedes Gebäude nah an einer steht. Klonzentrum an einen Seitenarm, Kammern rundherum. Offen: Anschlusszahl von Verwaltungs- und Klonzentrum, Reichweite der Kuppel, ob Gänge zu den 35 zählen.</div></details>
  <details class="card"><summary><b>Ketten und Verhältnisse</b></summary><ol>
    <li>Abbau-Fahrzeug gräbt 67,2 Rohboden/h, genau genug für 1 Mischanlage.</li>
    <li>Mischanlage macht mit Dünger (oder Schlacke) 67,2 Fruchtbare Erde/h, genug für 9 Heilkraut- oder 5,6 Weizen-Gewächshäuser.</li>
    <li>Gewächshäuser liefern Ernte plus gleich viel Pflanzenreste; Wasser: Hanf 5,2, Weizen 4,3, Heilkraut 2,6 pro Stunde.</li>
    <li>Insektenfarm macht aus 33,6 Resten 26 Protein + 16,8 Dünger, genau der Dünger für 1 Mischanlage.</li>
    <li>Klonkammer macht 3,9 Klone/h aus je 1 Protein, das reicht für 1 Gewächshaus (12 Plätze).</li></ol>
    <div class="sub">tau Ceti verkauft kein Wasser, also bestimmen die Pumpen, wie viel du im Labor veredeln kannst. Saatgut kommt fast komplett zurück, ein kleiner Startvorrat reicht.</div></details>
  <details class="card"><summary><b>Was sich lohnt (Veredelung)</b></summary>${vt}
    <div class="sub">Whisky, Medizinkisten und Booster haben in tau Ceti nur Normalbestand 20, der Preis fällt schnell. 40 Eridani B kauft Bergbau-Booster mit Normalbestand 500 an; dort bricht der Preis nicht ein. Hanf und Protein haben dort ebenfalls sehr große Märkte.</div></details>
  <details class="card"><summary><b>Bausätze in 40 Eridani B bauen, in tau Ceti verkaufen</b></summary>${kt}
    <div class="sub">Preise und Bestände in tau Ceti vom 11.12.2026. Jeder Verkauf erhöht den Bestand um 1, Preis = Normalpreis × √((normal + 3) / (Bestand + 3)), bei „max“ kauft der Markt nichts mehr. Fertig gekaufte Bausätze (z. B. Gewächshaus 189.750 Cr) weiterzuverkaufen ist Verlust.</div></details>
  <details class="card"><summary><b>Noch offen (im Spiel prüfen)</b></summary><ul>
    <li>Läuft die Kolonie weiter, wenn du offline bist?</li><li>Sind die Raten pro Arbeitsplatz und Stunde (volles Weizen-Gewächshaus ≈ 12 Weizen/h)?</li>
    <li>Zählen Gangstücke zum Limit von 35?</li><li>Hat die Luftkuppel eine Reichweite?</li><li>Wie schnell erholt sich der Marktbestand?</li></ul></details>`;
}
function colNetSet(k, v) {
  state.colony = state.colony || {have: {}};
  state.colony.net = Object.assign({k: 0, g: 0}, state.colony.net || {}, {[k]: Math.max(0, Math.round(+v || 0))});
}
function colSet(id, on) {
  state.colony = state.colony || {have: {}};
  if (on) state.colony.have[id] = true; else delete state.colony.have[id];
}
/* Anordnungsplan von innen nach außen (Stufe 1 innen, Stufe 3 außen).
   Mitte: Verwaltungszentrum, direkt östlich die Luftkuppel als 4er-Kreuzung. Arme: Ost und Süd ab der Kuppel, West ab dem
   Verwaltungszentrum, Nord: Klonzentrum mit Kammern. Annahmen: Verwaltungszentrum hat mind. 2 Anschlüsse (Ost/West),
   Klonkammern docken am Klonzentrum an, Kuppel-Reichweite deckt die Arme. [Arm, Knoten, links/oben, rechts/unten] */
const COL_PLAN = [
  ['O', 'K1', ['Gewächshaus Weizen', 1], ['Mühle', 1]],
  ['O', 'K2', ['Gewächshaus Kraut 1', 2], ['Gewächshaus Kraut 2', 2]],
  ['O', 'K3', ['Gewächshaus Kraut 3', 3], ['Gewächshaus Kraut 4', 3]],
  ['O', 'K4', ['Gewächshaus Kraut 5', 3], ['Pumpe 6', 3]],
  ['W', 'K5', ['Pumpe 1', 1], ['Solarfeld 1', 1]],
  ['W', 'K6', ['Pumpe 2', 2], ['Solarfeld 2', 2]],
  ['W', 'K7', ['Pumpe 3', 3], ['Pumpe 4', 3]],
  ['W', 'K8', ['Solarfeld 3', 3], ['Solarfeld 4', 3]],
  ['S', 'K9', ['Insektenfarm', 2], ['Mischanlage', 2]],
  ['S', 'K10', ['Abbau-Fahrzeug', 2], ['Pumpe 5', 3]],
];
/* Schritt-für-Schritt je Stufe */
const COL_STEPS = {
  1: ['Verwaltungszentrum etwas links der Kreismitte setzen.', 'Am Ost-Anschluss 1 Gangstück, dann die Luftkuppel (4er-Kreuzung, Mitte der Kolonie).', 'Kuppel Nord: 2 Gangstücke, dann das Klonzentrum; Klonkammer 1 und 2 direkt daran (mit R den Anschluss wechseln).', 'Kuppel Ost: 2 Gangstücke, Knoten K1: oben Gewächshaus Weizen, unten Mühle.', 'Verwaltungszentrum West: 2 Gangstücke, Knoten K5: oben Pumpe 1, unten Solarfeld 1.'],
  2: ['Klonkammer 3 bis 6 ans Klonzentrum.', 'Ost weiter: 2 Gangstücke, K2: Gewächshaus Kraut 1 und 2.', 'West weiter: 2 Gangstücke, K6: Pumpe 2, Solarfeld 2.', 'Kuppel Süd: 2 Gangstücke, K9: Insektenfarm, Mischanlage; weiter 2 Gangstücke, K10: Abbau-Fahrzeug (andere Seite bleibt frei).'],
  3: ['Klonkammer 7 bis 12 ans Klonzentrum.', 'Ost weiter: K3 (Kraut 3 und 4), K4 (Kraut 5, Pumpe 6), je 2 Gangstücke davor.', 'West weiter: K7 (Pumpe 3 und 4), K8 (Solarfeld 3 und 4).', 'Süd: an K10 die freie Seite: Pumpe 5.'],
};
function colPlanSvg() {
  const W = 1010, H = 780, cx = 545, cy = 370, u = 96, col = {1: '#2e7d32', 2: '#1565c0', 3: '#8e24aa'}, ax = cx - 100;
  const lbl = t => t.startsWith('Gewächshaus ') ? ['Gewächshaus', t.slice(12)] : [t, ''];
  const box = (x, y, [t, st]) => { const [a, b] = lbl(t); return `<rect x="${x - 45}" y="${y - 22}" width="90" height="44" rx="7" fill="${col[st]}"/><text x="${x}" y="${y + (b ? -3 : 4)}" fill="#fff" font-size="11" text-anchor="middle">${a}</text>${b ? `<text x="${x}" y="${y + 12}" fill="#fff" font-size="11" text-anchor="middle">${b}</text>` : ''}`; };
  const road = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#9aa4b2" stroke-width="10" stroke-linecap="round"/>`;
  const knot = (x, y, n) => `<rect x="${x - 13}" y="${y - 13}" width="26" height="26" rx="4" fill="#cfd8dc" stroke="#455a64"/><text x="${x}" y="${y + 4}" font-size="10" text-anchor="middle" fill="#263238">${n}</text>`;
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:${W}px;font-family:system-ui,sans-serif">`;
  s += `<rect x="4" y="4" width="${W - 8}" height="${H - 50}" rx="20" fill="#c1693c" opacity=".1"/>`;
  const arm = {O: [cx, cy, 1, 0], W: [ax, cy, -1, 0], S: [cx, cy, 0, 1]}, cnt = {O: 0, W: 0, S: 0}, ends = {O: [cx, cy], W: [ax, cy], S: [cx, cy]};
  const parts = [];
  for (const [a, n, l, r] of COL_PLAN) {
    const [x0, y0, dx, dy] = arm[a], k = ++cnt[a] + (a === 'S' ? 0.9 : 0), x = x0 + dx * u * k, y = y0 + dy * u * k;
    ends[a] = [x, y];
    if (dy) { parts.push(`<line x1="${x - 52}" y1="${y}" x2="${x + 52}" y2="${y}" stroke="#9aa4b2" stroke-width="6"/>` + box(x - 100, y, l) + box(x + 100, y, r) + knot(x, y, n)); }
    else { parts.push(`<line x1="${x}" y1="${y - 52}" x2="${x}" y2="${y + 52}" stroke="#9aa4b2" stroke-width="6"/>` + box(x, y - 75, l) + box(x, y + 75, r) + knot(x, y, n)); }
  }
  for (const a of ['O', 'W', 'S']) s += road(arm[a][0], arm[a][1], ends[a][0], ends[a][1]);
  s += road(ax, cy, cx, cy) + road(cx, cy, cx, cy - 120);
  s += parts.join('');
  /* Klonzentrum mit Kammern oben */
  const ky = cy - 150;
  for (let i = 0; i < 12; i++) { const ang = Math.PI * (1.0 + i / 11), px = cx + Math.cos(ang) * 105, py = ky + Math.sin(ang) * 95, st = i < 2 ? 1 : i < 6 ? 2 : 3;
    s += `<circle cx="${px}" cy="${py}" r="15" fill="${col[st]}"/><text x="${px}" y="${py + 4}" fill="#fff" font-size="10" text-anchor="middle">${i + 1}</text>`; }
  s += `<rect x="${cx - 52}" y="${ky - 24}" width="104" height="48" rx="24" fill="#2e7d32" stroke="#fff"/><text x="${cx}" y="${ky - 2}" fill="#fff" font-size="12" text-anchor="middle">Klonzentrum</text><text x="${cx}" y="${ky + 13}" fill="#fff" font-size="10" text-anchor="middle">Kreise = Kammern</text>`;
  s += `<rect x="${ax - 52}" y="${cy - 30}" width="104" height="60" rx="10" fill="#5d4037" stroke="#fff"/><text x="${ax}" y="${cy - 3}" fill="#fff" font-size="12" text-anchor="middle">Verwaltungs-</text><text x="${ax}" y="${cy + 13}" fill="#fff" font-size="12" text-anchor="middle">zentrum</text>`;
  s += `<circle cx="${cx}" cy="${cy}" r="24" fill="#29b6f6" stroke="#fff" stroke-width="2"/><text x="${cx}" y="${cy + 4}" font-size="10" text-anchor="middle" fill="#00334d">Kuppel</text>`;
  s += `<g font-size="12"><rect x="14" y="${H - 30}" width="14" height="14" fill="${col[1]}"/><text x="34" y="${H - 19}">Stufe 1 (innen)</text><rect x="150" y="${H - 30}" width="14" height="14" fill="${col[2]}"/><text x="170" y="${H - 19}">Stufe 2</text><rect x="240" y="${H - 30}" width="14" height="14" fill="${col[3]}"/><text x="260" y="${H - 19}">Stufe 3 (außen)</text><text x="400" y="${H - 19}" fill="#78909c">K = Gangknoten, zwischen zwei Knoten je 2 Gangstücke</text></g></svg>`;
  return s;
}
