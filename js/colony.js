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
