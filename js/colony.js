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
function renderColony() {
  const have = colHave(), st = colItems(), bal = colBalance(have);
  const stages = st.map(s => {
    const done = s.items.filter(x => have[x.id]).length, all = done === s.items.length;
    const rows = s.items.map(x => `<label class="chk"><input type="checkbox" data-col="${x.id}"${have[x.id] ? ' checked' : ''}> ${esc(COL_B[x.k][0])} <span class="rank">#${x.i}</span></label>`).join('');
    return `<div class="card"${all ? ' style="border-color:var(--ok)"' : ''}><h3 style="margin:0 0 4px">${all ? '✅' : '⬜'} Stufe ${s.n}: ${s.t} <span class="pill${all ? ' ok' : ''}">${done} / ${s.items.length}</span> <span class="pill">${s.ph} Cr/h</span></h3>
      <div class="sub" style="margin-top:0">${s.txt}</div>
      <div class="colgrid">${rows}</div>
      <div class="row"><button class="b" data-act="colAll" data-s="${s.n}">Alle abhaken</button><button data-act="colNone" data-s="${s.n}">Alle entfernen</button></div></div>`;
  }).join('');
  const next = st.flatMap(s => s.items.map(x => ({...x, s: s.n}))).find(x => !have[x.id]);
  const kwOk = bal.kw >= 0, clOk = bal.clones >= bal.need - 0.05;
  const status = `<div class="card"><div class="row" style="gap:8px;align-items:center">
    <span class="pill">${bal.n} / 35 Gebäude</span>
    <span class="pill ${kwOk ? 'ok' : 'warn'}">Strom ${bal.kw >= 0 ? '+' : ''}${colF(bal.kw)} kW</span>
    <span class="pill ${clOk ? 'ok' : 'warn'}">Klone ${bal.clones.toFixed(1).replace('.', ',')} / ${bal.need.toFixed(1).replace('.', ',')} pro h</span>
    ${next ? `<span class="pill">Als Nächstes: ${esc(COL_B[next.k][0])} (Stufe ${next.s})</span>` : '<span class="pill ok">Endausbau fertig</span>'}</div>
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
  <details class="card" open><summary><b>Anordnungsplan für alle 35 Gebäude</b></summary>${colPlanSvg()}
    <ul><li>Eine gerade Hauptstraße vom Verwaltungszentrum nach Osten, zwischen zwei Knoten je 2 Gangstücke. An jedem Knoten links und rechts ein Gebäude.</li>
    <li>Die Luftkuppel sitzt in der Mitte, alle Gebäude mit Arbeitern (Gewächshäuser, Pumpen, Mühle, Insektenfarm, Mischanlage, Abbau-Fahrzeug) liegen höchstens 3 Knoten von ihr entfernt. Solarfelder (ohne Arbeiter) liegen außen.</li>
    <li>Am Ende der Straße das Klonzentrum, die Klonkammern docken rundherum direkt an.</li>
    <li>Bedarf: 9 Gangknoten, 1 Luftkuppel, etwa 22 Gangstücke. Knoten für Stufe 3 kannst du später in den fertigen Gang setzen, also gleich die ganze Straße legen.</li>
    <li><b>Annahmen:</b> Reichweite der Kuppel unbekannt. Arbeiten Gebäude am Rand nicht, tausch Pumpe 6 gegen eine 2. Luftkuppel bei Knoten 8. Wenn das Klonzentrum weniger als 12 Anschlüsse hat, hängst du die übrigen Kammern an einen Knoten daneben.</li></ul></details>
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
function colSet(id, on) {
  state.colony = state.colony || {have: {}};
  if (on) state.colony.have[id] = true; else delete state.colony.have[id];
}
/* Anordnungsplan: eine Hauptstraße vom Verwaltungszentrum nach Osten, je Knoten links/rechts ein Gebäude.
   Annahmen: Gebäude docken an einen Knoten-Anschluss, Luftkuppel in der Mitte reicht für die Arbeitsgebäude,
   Klonkammern docken direkt am Klonzentrum an (bis zu 12). Zahl = Stufe. */
const COL_PLAN = [
  ['K', ['Solarfeld 1', 1], ['Solarfeld 2', 2]],
  ['K', ['Pumpe 1', 1], ['Pumpe 2', 2]],
  ['K', ['Gewächshaus Weizen', 1], ['Mühle', 1]],
  ['K', ['Gewächshaus Kraut 1', 2], ['Gewächshaus Kraut 2', 2]],
  ['D', ['Gewächshaus Kraut 3', 3], ['Insektenfarm', 2]],
  ['K', ['Gewächshaus Kraut 4', 3], ['Gewächshaus Kraut 5', 3]],
  ['K', ['Mischanlage', 2], ['Abbau-Fahrzeug', 2]],
  ['K', ['Pumpe 3', 3], ['Pumpe 4', 3]],
  ['K', ['Pumpe 5', 3], ['Pumpe 6', 3]],
  ['K', ['Solarfeld 3', 3], ['Solarfeld 4', 3]],
];
function colPlanSvg() {
  const dx = 104, x0 = 120, y = 190, W = x0 + dx * (COL_PLAN.length + 1) + 170, H = 380;
  const col = {1: '#2e7d32', 2: '#1565c0', 3: '#8e24aa'};
  const box = (x, yy, [t, s]) => { const [a, b] = t.startsWith('Gewächshaus ') ? ['Gewächshaus', t.slice(12)] : [t, '']; return `<rect x="${x - 46}" y="${yy}" width="92" height="46" rx="7" fill="${col[s]}" opacity=".9"/><text x="${x}" y="${yy + (b ? 19 : 27)}" fill="#fff" font-size="11" text-anchor="middle">${a}</text>${b ? `<text x="${x}" y="${yy + 34}" fill="#fff" font-size="11" text-anchor="middle">${b}</text>` : ''}`; };
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:${W}px;font-family:system-ui,sans-serif"><rect x="${x0 + dx * 1.5}" y="40" width="${dx * 7}" height="${H - 80}" rx="14" fill="#29b6f6" opacity=".08" stroke="#29b6f6" stroke-dasharray="6 6"/>`;
  const xe = x0 + dx * (COL_PLAN.length + 1) - 10;
  s += `<line x1="${x0}" y1="${y}" x2="${xe}" y2="${y}" stroke="#9aa4b2" stroke-width="10" stroke-linecap="round"/>`;
  s += `<rect x="20" y="${y - 40}" width="${x0 - 30}" height="80" rx="10" fill="#5d4037"/><text x="${(x0 - 10) / 2 + 10}" y="${y - 4}" fill="#fff" font-size="12" text-anchor="middle">Verwaltungs-</text><text x="${(x0 - 10) / 2 + 10}" y="${y + 12}" fill="#fff" font-size="12" text-anchor="middle">zentrum</text>`;
  COL_PLAN.forEach(([k, n, so], i) => {
    const x = x0 + dx * (i + 1);
    s += `<line x1="${x}" y1="${y - 70}" x2="${x}" y2="${y + 70}" stroke="#9aa4b2" stroke-width="6"/>`;
    s += k === 'D' ? `<circle cx="${x}" cy="${y}" r="20" fill="#29b6f6" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y + 4}" font-size="10" text-anchor="middle" fill="#00334d">Kuppel</text>`
      : `<rect x="${x - 12}" y="${y - 12}" width="24" height="24" rx="4" fill="#cfd8dc" stroke="#455a64"/><text x="${x}" y="${y + 4}" font-size="10" text-anchor="middle" fill="#263238">K${i + 1 - (i >= 4 ? 1 : 0)}</text>`;
    s += box(x, y - 120, n) + box(x, y + 74, so);
    if (i < COL_PLAN.length) s += `<text x="${x - dx / 2}" y="${y - 10}" font-size="9" text-anchor="middle" fill="#78909c">2 Gänge</text>`;
  });
  const xc = xe + 70;
  s += `<rect x="${xc - 55}" y="${y - 32}" width="110" height="64" rx="32" fill="#6d4c41"/><text x="${xc}" y="${y - 2}" fill="#fff" font-size="12" text-anchor="middle">Klonzentrum</text><text x="${xc}" y="${y + 14}" fill="#fff" font-size="10" text-anchor="middle">+12 Klonkammern</text>`;
  s += `<text x="${xc}" y="${y - 50}" font-size="10" text-anchor="middle" fill="#78909c">Kammern 1–2 (St. 1), 3–6 (St. 2), 7–12 (St. 3)</text>`;
  s += `<g font-size="11"><rect x="20" y="${H - 28}" width="14" height="14" fill="${col[1]}"/><text x="40" y="${H - 17}">Stufe 1</text><rect x="110" y="${H - 28}" width="14" height="14" fill="${col[2]}"/><text x="130" y="${H - 17}">Stufe 2</text><rect x="200" y="${H - 28}" width="14" height="14" fill="${col[3]}"/><text x="220" y="${H - 17}">Stufe 3</text><text x="300" y="${H - 17}" fill="#78909c">K = Gangknoten (4 Anschlüsse), blau hinterlegt = angenommene Reichweite der Luftkuppel</text></g></svg>`;
  return s;
}
