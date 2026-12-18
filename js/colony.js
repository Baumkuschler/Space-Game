/* Kolonie: Ausbau in drei Stufen bis 35 Gebäude, abhakbar, dazu Ketten, Veredelung und Bausatz-Gewinne.
   Werte aus dem Spielkatalog 0.6.1 (colonyBuildings, mit Spieldaten 0.7.2 abgeglichen: Strom, Plätze, Raten unverändert) und Alex' Marktbildern vom 11.12.2026 (tau Ceti / 40 Eridani B). */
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
  research: ['Forschungsstation', -20, 8, 0, 'Expeditionen: Gesteine, Erze, Alien-Bruchstück (Mengen noch nicht gemessen)'],
};
/* Stufen: was jeweils neu dazukommt (Reihenfolge = Aufstellreihenfolge) */
const COL_STAGES = [
  {n: 1, t: 'Start', ph: '~4.000', add: [['admin', 1], ['dome', 1], ['solar', 1], ['cc', 1], ['pod', 2], ['ghW', 1], ['mill', 1], ['pump', 1]],
    txt: 'Liefert 12 Weizenschrot pro Stunde. Mit dem übrigen Wasser etwa 1 Whisky/h, den Rest Schrot verkaufen. Fruchtbare Erde und Protein in tau Ceti zukaufen (unter 1.000 Cr/h).'},
  {n: 2, t: 'Selbstversorgung', ph: '~13.000', add: [['cc', 1], ['solar', 1], ['pod', 4], ['pump', 1], ['dome', 1], ['ghH', 2], ['insect', 1], ['mixer', 1], ['dome', 1], ['excav', 1]],
    txt: 'Erde und Protein macht die Kolonie jetzt selbst. Dazu 14,4 Heilkraut/h (2 Booster) und 12 Schrot/h. Zwei weitere Luftkuppeln, weil eine Kuppel nur einen kleinen Kreis versorgt. Ein zweites Klonzentrum, weil an eines höchstens 5 Klonkammern passen.'},
  {n: 3, t: 'Endausbau (34 von 35)', ph: '~25.500', add: [['pod', 4], ['ghH', 1], ['pump', 2], ['dome', 1], ['ghH', 2], ['solar', 1]],
    txt: 'Noch 3 Gewächshäuser Heilkraut, 2 Pumpen und eine vierte Kuppel. Ergebnis pro Stunde etwa 4–5 Booster und 12 Schrot; das Wasser der 4 Pumpen ist hier die Grenze. 10 Klonkammern decken etwa 98 % der Arbeitsplätze; ein 35. Platz bleibt frei (Reserve, falls Gänge mitzählen).'},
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
/* Bausatz-Gewinne: selbst gebaut in 40 Eridani B (Gebühr + Bauteile zu 115 %), Ankauf tau Ceti laut Bild 11.12. (Staffel 1; Lager wurden zu Staffel 2 zurückgesetzt) */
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
/* Gangnetz je Stufe (neu dazu): [Gangknoten, Abschnitte der Hauptstraße, Stichgänge zu Gebäuden], passend zum Anordnungsplan.
   Stufe 1: Verw–K4, K4–(K5)–Kuppel 1 = 2 Abschnitte (K5 wird in Stufe 2 nur eingesetzt), Kuppel 1–K1. Gangstücke pro Abschnitt
   und pro Stichgang hängen vom Abstand ab (das Spiel legt so viele Stücke, wie die Strecke braucht): Schätzwerte COL_SEG/COL_SPUR,
   von Alex in state.colony.net.seg/.spur überschreibbar. */
const COL_NET = {1: [2, 4, 5], 2: [2, 3, 8], 3: [1, 3, 5]};
const COL_SEG = 3, COL_SPUR = 1;
function colSeg(stock) { const v = stock && stock.seg; return v == null ? COL_SEG : v; }
function colSpur(stock) { const v = stock && stock.spur; return v == null ? COL_SPUR : v; }
/* Pro Gebäude: [Abschnitte Hauptstraße, Stichgänge], die du beim Aufstellen dieses Gebäudes legst (Summe je Stufe = COL_NET).
   Die Straße bis zu einer Station zählt beim ersten Gebäude dieser Station; Klonkammern docken direkt am Klonzentrum an. */
const COL_PIPE = {'cc#1': [1, 1], 'solar#1': [0, 1], 'dome#1': [2, 0], 'ghW#1': [0, 1], 'mill#1': [0, 1], 'pump#1': [1, 1],
  'cc#2': [0, 1], 'solar#2': [0, 1], 'pump#2': [0, 1], 'dome#2': [1, 0], 'ghH#1': [0, 1], 'ghH#2': [0, 1], 'insect#1': [1, 1], 'mixer#1': [0, 1], 'dome#3': [1, 0], 'excav#1': [0, 1],
  'solar#3': [1, 0], 'ghH#3': [0, 1], 'pump#3': [1, 1], 'pump#4': [0, 1], 'dome#4': [1, 0], 'ghH#4': [0, 1], 'ghH#5': [0, 1]};
function colPieces(id, stock) { const c = COL_PIPE[id]; return c ? c[0] * colSeg(stock) + c[1] * colSpur(stock) : 0; }
function colPlanId(label) {
  const m = label.match(/(\d+)$/), n = m ? m[1] : '1';
  if (/Weizen/.test(label)) return 'ghW#1'; if (/Kraut/.test(label)) return 'ghH#' + n; if (/^Pumpe/.test(label)) return 'pump#' + n;
  if (/^Klonzentrum/.test(label)) return 'cc#' + n;
  if (/^Solarfeld/.test(label)) return 'solar#' + n; if (/^Kuppel/.test(label)) return 'dome#' + n;
  return {Klonzentrum: 'cc#1', 'Mühle': 'mill#1', Insektenfarm: 'insect#1', Mischanlage: 'mixer#1', 'Abbau-Fahrzeug': 'excav#1'}[label] || '';
}
function colNetStage(i, stock) { const c = COL_NET[i]; return {k: c[0], g: c[1] * colSeg(stock) + c[2] * colSpur(stock), sec: c[1], spur: c[2]}; }
/* Bedarf bis einschließlich Stufe n, Bestand aus state.colony.net, fehlende Menge */
function colNetNeed(n, stock) {
  let k = 0, g = 0; for (let i = 1; i <= n; i++) { const c = colNetStage(i, stock); k += c.k; g += c.g; }
  const sk = (stock && stock.k) || 0, sg = (stock && stock.g) || 0;
  return {k, g, missK: Math.max(0, k - sk), missG: Math.max(0, g - sg)};
}
function renderColony() {
  const have = colHave(), st = colItems(), bal = colBalance(have);
  const stages = st.map(s => {
    const net = colNetNeed(s.n, state.colony && state.colony.net), nid = 'net#' + s.n, nk = colNetStage(s.n, state.colony && state.colony.net);
    const done = s.items.filter(x => have[x.id]).length, all = done === s.items.length && !!have[nid];
    const rows = s.items.map(x => `<label class="chk"><input type="checkbox" data-col="${x.id}"${have[x.id] ? ' checked' : ''}> ${esc(COL_B[x.k][0])} <span class="rank">#${x.i}${colPieces(x.id, state.colony && state.colony.net) ? ` · ${colPieces(x.id, state.colony && state.colony.net)} Gangst.` : ''}</span></label>`).join('');
    return `<div class="card"${all ? ' style="border-color:var(--ok)"' : ''}><h3 style="margin:0 0 4px">${all ? '✅' : '⬜'} Stufe ${s.n}: ${s.t} <span class="pill${all ? ' ok' : ''}">${done} / ${s.items.length}</span> <span class="pill">${s.ph} Cr/h</span></h3>
      <div class="sub" style="margin-top:0">${s.txt}</div>
      <div class="colgrid">${rows}</div>
      <div class="colnet"><label class="chk"><input type="checkbox" data-col="${nid}"${have[nid] ? ' checked' : ''}> <b>Gangnetz gelegt:</b> ${nk.k} Gangknoten + ~${nk.g} Gangstücke <span class="rank">(${nk.sec} Abschnitte Hauptstraße, ${nk.spur} Stichgänge zu Gebäuden)</span></label>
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
      <label>Gangstücke je Abschnitt (geschätzt)<input type="number" min="0" data-colnet="seg" value="${colSeg(state.colony && state.colony.net)}" style="width:90px"></label><label>Gangstücke je Stichgang (geschätzt)<input type="number" min="0" data-colnet="spur" value="${colSpur(state.colony && state.colony.net)}" style="width:90px"></label>
      <span class="rank">Gangnetz gesamt bis Stufe 3: 5 Knoten, 10 Abschnitte Hauptstraße und 18 Stichgänge, also ~${colNetNeed(3, state.colony && state.colony.net).g} Gangstücke (dazu 4 Luftkuppeln als Kreuzungen, die stehen in den Stufenlisten). <b>Die Stückzahlen sind Schätzungen:</b> Das Spiel legt so viele Stücke, wie der Abstand braucht. Zähl nach Stufe 1 nach, wie viele Stücke ein Abschnitt wirklich hatte, und trag es hier ein; dann rechnen Plan und Fehlmengen damit. Abschnitte kurz halten, damit alles im Kuppelkreis bleibt.</span></div>
    <div class="sub">Bilanz der abgehakten Gebäude. Strom muss ≥ 0 sein. Erzeugte Klone sollten die benötigten decken (ein Klon lebt 3 h, also 1/3 Klon pro Arbeitsplatz und Stunde), sonst laufen die Gebäude nur anteilig.</div></div>`;
  const bt = colTbl(['Gebäude', 'Strom (kW)', 'Arbeitsplätze', 'Leistung pro Stunde (voll besetzt)'],
    Object.values(COL_B).map(b => [esc(b[0]), (b[1] > 0 ? '+' : '') + b[1], b[2] || '–', esc(b[4])]));
  const kt = colTbl(['Bausatz', 'Kosten selbst gebaut', 'Ankauf tau Ceti', 'Gewinn/Stück', 'Gewinn/Fabrik-Min', 'Bestand jetzt / normal / max', 'Stück bis Gewinn halbiert', 'Stück bis kein Gewinn'],
    COL_KITS.map(([n, c, p, m, s, h, z]) => [esc(n), colF(c), colF(p), colF(p - c), colF((p - c) / m), s, h, z]));
  const vt = colTbl(['Ernte → Produkt', 'Wo', 'Ertrag pro Gewächshaus (Cr/h)', 'Extra pro Stunde'], [
    ['Weizen → Schrot → Erd-Whisky (3 Schrot + 7 Wasser = 1 Whisky)', 'Mühle + Labor im Weltraumlift tau Ceti h', '~10.200 (4 Whisky à 2.550)', '1 Mühle, 28 Wasser (2,3 Pumpen)'],
    ['Weizen → Schrot → Bio-Treibstoff (1 Schrot + 1 Wasser = 8)', 'Mühle + Raffinerie', '~7.000', '1 Mühle, 12 Wasser'],
    ['Heilkraut → Bergbau-Booster, verkauft in 40 Eridani B (6.584 Cr)', 'Labor', '~6.800', '7 Wasser'],
    ['Heilkraut → Booster in tau Ceti (4.870 Cr)', 'Labor', '~5.000', '7 Wasser'],
    ['Hanf → Strukturplatten (1 Hanf + 2 Schlacke)', 'Fabrik', '~4.900', '29 Schlacke'],
    ['Heilkraut → Medizinkiste (7 Kraut + 7 Wasser = 3)', 'Labor', '~4.700', '7 Wasser'],
    ['Weizenschrot roh', 'Mühle', '~2.660', '1 Mühle'],
    ['Hanf / Weizen / Heilkraut roh', '–', '~2.310 / 2.200 / 1.970', '–']]);
  return `<h2>🌱 Kolonie</h2>${status}${stages}
  <details class="card"><summary><b>Gebäude: Strom, Arbeitsplätze, Leistung</b></summary>${bt}
    <div class="sub">Bausätze gibt es seit 0.7 in 40 Eridani B und Sirius (kaufen oder in der Fabrik bauen). tau Ceti kauft sie nur an. Eine Kolonie geht nur in 40 Eridani B und Sirius (Procyon hat seit 0.7 keinen Weltraumlift mehr). Limit 35 Gebäude; ob Gangstücke mitzählen, ist offen.</div></details>
  <details class="card" open><summary><b>Produktionsübersicht: was woraus entsteht</b></summary>${colFlowSvg()}<div class="sub">Pro Gebäude und Stunde bei voller Besetzung. Strom (Solarfeld +135 kW), Atemluft (Luftkuppel) und Arbeiter (Klonzentrum) brauchen alle Arbeitsgebäude. Labor- und Raffinerie-Rezepte laufen auf der Station, nicht in der Kolonie. Biomasse-Startkultur (für ein selbstgebautes Klonzentrum) = 16 Protein + 16 Klone + 3 Heilkraut. Expeditionen startest du an der Forschungsstation; die Klone dafür kommen aus den Klonzentren.</div></details>
  <details class="card" open><summary><b>Anordnungsplan: von innen (Stufe 1) nach außen (Stufe 3)</b></summary><div class="sub" style="color:var(--bad)"><b>Nur Schema, nicht maßstabsgetreu:</b> Die Grafik zeigt Reihenfolge und welches Gebäude an welchem Knoten hängt. Abstände und Gangstück-Zahlen stimmen nicht mit den echten Größen überein (Solarfelder und Klonzentrum sind viel größer). Ein maßstabsgetreuer Plan folgt, sobald die Maße aus dem Spiel gemessen sind.</div><div class="sub" style="border-left:3px solid var(--bad);padding-left:8px"><b>Wichtig, Luft (im Spiel geprüft 11.12.):</b> Jedes Arbeitsgebäude muss im <b>grünen Luftkreis</b> stehen, sonst meldet es „keine Luftkuppel in Reichweite“ und steht still. Der Kreis ist groß (Durchmesser etwa 2 Kuppelbreiten) und wird beim Anwählen eines Gebäudes angezeigt. Mehrere Knoten mit Gebäuden passen hinein, Gebäude außerhalb brauchen eine weitere Kuppel. Ein Gebäude im Kreis zeigt unter „Luft“: versorgt. Klonzentrum, Klonkammern und Solarfelder brauchen keine Luft und dürfen weiter weg stehen.</div>${colPlanSvg()}
    ${[1, 2, 3].map(n => `<div class="sub" style="margin-top:8px"><b>Stufe ${n}:</b></div><ol style="margin:4px 0">${COL_STEPS[n].map(x => `<li>${x}</li>`).join('')}</ol>`).join('')}
    <div class="sub"><b>Wofür die Kuppel:</b> Gebäude mit Arbeitern (Gewächshäuser, Pumpen, Mühle, Insektenfarm, Mischanlage, Abbau-Fahrzeug) arbeiten nur im grünen Luftkreis einer Kuppel. Verwaltung, Klonzentrum, Klonkammern und Solarfelder haben keine Arbeiter und dürfen draußen stehen (Annahme). Jede Kuppel ist zugleich eine 4er-Kreuzung, ersetzt also einen Knoten. <b>Material:</b> bis Stufe 3 insgesamt 4 Kuppeln, 5 Gangknoten und je nach Abstand rund 45 Gangstücke (siehe Status oben). Damit 4 Kuppeln ins Limit von 35 passen, plant der Endausbau 4 Pumpen und 3 Solarfelder statt 6 und 4.</div></details>
  <details class="card" open><summary><b>Anschließen: Gangnetz, Knoten, Luftkuppeln</b></summary><ul>
    <li><b>„Kein freier Anschluss in der Nähe“:</b> Setz einen Gangknoten in einen bestehenden Gang, das gibt zwei neue Anschlüsse. „Gang“ darüber macht ihn wieder zum geraden Stück.</li>
    <li><b>Gangstück</b> (790 Cr): gerades Stück, verlängert das Netz. <b>Gangknoten</b> (7.900 Cr): 4 Anschlüsse, hier verzweigt das Netz.</li>
    <li><b>Luftkuppel:</b> auch eine 4er-Kreuzung im Gangnetz und verteilt Luft im Umkreis. Gebäude ohne Kuppel in Reichweite arbeiten nicht.</li>
    <li><b>Klonkammern</b> docken direkt am Klonzentrum an, höchstens 5 pro Zentrum (im Spiel bestätigt). Für mehr Kammern brauchst du ein zweites Klonzentrum.</li></ul>
    <div class="sub"><b>Layout:</b> Vom Verwaltungszentrum eine lange gerade Hauptstraße ziehen. Alle paar Gangstücke einen Knoten oder eine Luftkuppel einsetzen: zwei Anschlüsse führen die Straße weiter, links und rechts kommt je ein Gebäude dran. Kuppeln so verteilen, dass jedes Gebäude nah an einer steht. Klonzentren an die ersten Knoten, je 5 Kammern rundherum. Das Verwaltungszentrum hat nur einen Anschluss (Osten). Offen: Anschlusszahl des Klonzentrums, Reichweite der Kuppel, ob Gänge zu den 35 zählen.</div></details>
  <details class="card"><summary><b>Ketten und Verhältnisse</b></summary><ol>
    <li>Abbau-Fahrzeug gräbt 67,2 Rohboden/h, genau genug für 1 Mischanlage.</li>
    <li>Mischanlage macht mit Dünger (oder Schlacke) 67,2 Fruchtbare Erde/h, genug für 9 Heilkraut-, 5,6 Weizen- oder 4,7 Hanf-Gewächshäuser (Weizen braucht 12, Hanf 14,4 Erde pro Stunde, im Spiel geprüft 12.12.).</li>
    <li>Gewächshäuser liefern Ernte plus gleich viel Pflanzenreste; Wasser: Hanf 5,2, Weizen 4,3, Heilkraut 2,6 pro Stunde.</li>
    <li>Insektenfarm macht aus 33,6 Resten 26 Protein + 16,8 Dünger, genau der Dünger für 1 Mischanlage.</li>
    <li>Klonkammer macht 3,9 Klone/h aus je 1 Protein, das reicht für 1 Gewächshaus (12 Plätze).</li></ol>
    <div class="sub">tau Ceti verkauft kein Wasser, also bestimmen die Pumpen, wie viel du im Labor veredeln kannst. Saatgut kommt komplett zurück (Weizen: 1,2 rein, 1,2 raus pro Stunde, im Spiel geprüft 12.12.), ein kleiner Startvorrat reicht.</div></details>
  <details class="card"><summary><b>Was sich lohnt (Veredelung)</b></summary>${vt}
    <div class="sub"><b>Erd-Whisky genau:</b> Ein Weizen-Gewächshaus gibt 12 Weizen/h, die Mühle macht daraus 12 Schrot, das Labor (Weltraumlift tau Ceti h, 1 Min je Flasche) daraus 4 Whisky. Eine Flasche bringt bei Normalbestand 2.550 Cr (Grundpreis 3.000 × 0,85), also ~10.200 Cr pro Stunde und Gewächshaus. Das ist Umsatz: Schrot und Wasser roh verkauft brächten schon ~2.660 + ~2.860 Cr, der Mehrwert des Labors ist also ~4.700 Cr/h. Verkaufst du viele auf einmal, fällt der Preis: 20 Flaschen bringen im Schnitt ~2.170 Cr (die letzte ~1.890), 40 Flaschen ~1.930 Cr. Wie schnell der Markt sich erholt, ist nicht gemessen.</div>
    <div class="sub">Whisky, Medizinkisten und Booster haben in tau Ceti nur Normalbestand 20, der Preis fällt schnell. 40 Eridani B kauft Bergbau-Booster mit Normalbestand 500 an; dort bricht der Preis nicht ein. Hanf und Protein haben dort ebenfalls sehr große Märkte.</div></details>
  <details class="card"><summary><b>Genussmittel-Boost im Verwaltungszentrum</b></summary>
    <div class="sub">Im Spiel geprüft 12.12.: Legst du im Verwaltungszentrum ein Genussmittel ein, arbeiten <b>alle Gebäude 1,1× so schnell</b> (+10 %). Ein Erd-Whisky wirkt etwa 2 Stunden (6 Flaschen Vorrat reichten für gut 12,5 h, also ~2,1 h je Flasche). Weitere Genussmittel im selben Fach: Echter Kaffee, Medizinkiste, Papierbuch, Schallplatte (Wirkdauer noch nicht gemessen).</div>
    <div class="sub"><b>Lohnt es sich?</b> Ein Whisky alle ~2,1 h kostet rund 1.200 Cr pro Stunde (2.550 Cr Verkaufswert). Der Boost bringt 10 % der Kolonie-Leistung. Das rechnet sich ab etwa 12.000 Cr/h Kolonie-Ertrag, also ab Stufe 2. In Stufe 1 (~4.000 Cr/h) verkaufst du den Whisky besser. Ob der Boost auch die Klonkammern schneller macht, ist nicht geprüft.</div></details>
  <details class="card"><summary><b>Forschungsstation und Expeditionen</b></summary>
    <div class="sub">Im Spiel geprüft 12.12.: Die Forschungsstation braucht 20 kW, Luft und Arbeitsklone (8 Plätze). Über „Expedition starten“ schickst du ein Team los. <b>Jedes Teammitglied kostet 3 Klone, das volle Team (8) also 24.</b> Die Klone kommen aus den Klonzentren, nicht aus der Liftstation. Mögliche Beute: Silikatgestein, Kohlenstoff-Chondrit, Eisen-Nickel-Erz, Kristallgeode, Meteoriteneisen, Alien-Bruchstück.</div>
    <div class="sub">Die Station steht nicht im Stufenplan. Sie passt als 35. Gebäude auf den freien Reserveplatz. Ein volles Team braucht 24 Klone, ein Klonzentrum speichert nur 30, also vorher volllaufen lassen. <b>Noch nicht gemessen:</b> wie lange eine Expedition dauert, wie viel Beute sie bringt, ob die Klone zurückkommen und was die Beute wert ist. Erst damit lässt sich sagen, ob sich Expeditionen gegenüber Gewächshäusern lohnen.</div></details>
  <details class="card"><summary><b>Bausätze in 40 Eridani B oder Sirius bauen, in tau Ceti verkaufen</b></summary>${kt}<div class="sub">Preise und Lager laut Marktbildern vom 11.12. (Staffel 1). Seit Staffel 2 wurden die Lager zurückgesetzt; die Spanne (+35,2 % Aufschlag in tau Ceti) gilt laut Spieldaten 0.7.2 weiter.</div>
    <div class="sub">Preise und Bestände in tau Ceti vom 11.12.2026. Jeder Verkauf erhöht den Bestand um 1, Preis = Normalpreis × √((normal + 3) / (Bestand + 3)), bei „max“ kauft der Markt nichts mehr. Fertig gekaufte Bausätze (z. B. Gewächshaus 189.750 Cr) weiterzuverkaufen ist Verlust.</div></details>
  <details class="card"><summary><b>Noch offen (im Spiel prüfen)</b></summary><ul>
    <li>Läuft die Kolonie weiter, wenn du offline bist?</li>
    <li>Zählen Gangstücke zum Limit von 35?</li><li>Wie lange wirken Kaffee, Medizinkiste, Papierbuch und Schallplatte im Verwaltungszentrum?</li><li>Wie schnell erholt sich der Marktbestand?</li></ul></details>`;
}
function colNetSet(k, v) {
  state.colony = state.colony || {have: {}};
  state.colony.net = Object.assign({k: 0, g: 0}, state.colony.net || {}, {[k]: Math.max(0, Math.round(+v || 0))});
}
function colSet(id, on) {
  state.colony = state.colony || {have: {}};
  if (on) state.colony.have[id] = true; else delete state.colony.have[id];
}
/* Anordnungsplan von innen nach außen, kompakt um mehrere Luftkuppeln (Luft reicht nur etwa 2 Verwaltungszentrum-Breiten weit,
   Bild von Alex 11.12.). Hauptstraße nach Osten: Kuppel und Knoten abwechselnd, je 1 Abschnitt Gang dazwischen (Stückzahl geschätzt, COL_SEG), je Station oben/unten
   ein Arbeitsgebäude. Das Verwaltungszentrum hat nur EINEN Anschluss (Osten, im Spiel bestätigt 11.12.), daher liegen
   Klonzentren (je höchstens 5 Kammern, im Spiel bestätigt 11.12.) und Solarfelder auf den ersten Knoten derselben Straße (brauchen keine Luft).
   [Arm, Typ (D = Kuppel, K = Knoten, E = Gebäude am Straßenende), Name, oben, unten] */
const COL_PLAN = [
  ['O', 'K', 'K4', ['Klonzentrum 1', 1], ['Solarfeld 1', 1]],
  ['O', 'K', 'K5', ['Klonzentrum 2', 2], ['Solarfeld 2', 2]],
  ['O', 'D', 'Kuppel 1', ['Gewächshaus Weizen', 1], ['Mühle', 1]],
  ['O', 'K', 'K1', ['Pumpe 1', 1], ['Pumpe 2', 2]],
  ['O', 'D', 'Kuppel 2', ['Gewächshaus Kraut 1', 2], ['Gewächshaus Kraut 2', 2]],
  ['O', 'K', 'K2', ['Insektenfarm', 2], ['Mischanlage', 2]],
  ['O', 'D', 'Kuppel 3', ['Abbau-Fahrzeug', 2], ['Gewächshaus Kraut 3', 3]],
  ['O', 'K', 'K3', ['Pumpe 3', 3], ['Pumpe 4', 3]],
  ['O', 'D', 'Kuppel 4', ['Gewächshaus Kraut 4', 3], ['Gewächshaus Kraut 5', 3]],
  ['O', 'E', '', ['Solarfeld 3', 3]],
  ];
const COL_STEPS = {
  1: ['Verwaltungszentrum an den Westrand setzen: es hat nur einen Anschluss, nach Osten.', 'Daran 1 Abschnitt Gang, Knoten K4: oben Klonzentrum 1 mit Klonkammer 1 und 2 (R wechselt den Anschluss; höchstens 5 Kammern pro Zentrum), unten Solarfeld 1.', 'Hinter K4: 1 langer Abschnitt (2 Abschnitte breit, Platz für K5), Luftkuppel 1. Direkt daran oben Gewächshaus Weizen, unten Mühle.', 'Hinter Kuppel 1: 1 Abschnitt Gang, Knoten K1, oben Pumpe 1.', 'Alle Arbeitsgebäude müssen im grünen Luftkreis einer Kuppel stehen (beim Anwählen sichtbar; „Luft: versorgt“). Klone kommen erst, wenn Protein da ist oder du Klone aus dem Inventar auf das Klonzentrum ziehst.'],
  2: ['Knoten K5 in den Gang zwischen K4 und Kuppel 1 setzen (geht in bestehende Gänge): oben Klonzentrum 2, unten Solarfeld 2.', 'Klonkammer 3 bis 5 an Klonzentrum 1 (dann voll), Klonkammer 6 an Klonzentrum 2.', 'An K1 unten Pumpe 2.', 'Ost weiter: 1 Abschnitt Gang, Kuppel 2 mit Gewächshaus Kraut 1 und 2.', '1 Abschnitt Gang, K2 mit Insektenfarm und Mischanlage.', '1 Abschnitt Gang, Kuppel 3, oben Abbau-Fahrzeug.'],
  3: ['Klonkammer 7 bis 10 an Klonzentrum 2 (dann voll).', 'An Kuppel 3 unten Gewächshaus Kraut 3.', '1 Abschnitt Gang, K3 mit Pumpe 3 und 4.', '1 Abschnitt Gang, Kuppel 4 mit Gewächshaus Kraut 4 und 5.', 'Am freien Ostanschluss von Kuppel 4: 1 Abschnitt Gang, Solarfeld 3.'],
};
function colPlanSvg() {
  const seg = colSeg(state.colony && state.colony.net), spur = colSpur(state.colony && state.colony.net);
  const W = 1400, H = 600, cy = 300, u = 108, ax = 80, col = {1: '#2e7d32', 2: '#1565c0', 3: '#8e24aa'};
  const lbl = t => t.startsWith('Gewächshaus ') ? ['Gewächshaus', t.slice(12)] : [t, ''];
  const badge = (x, y, t) => { const g = colPieces(colPlanId(t), state.colony && state.colony.net); return g ? `<circle cx="${x}" cy="${y}" r="10" fill="#ffb300" stroke="#fff"/><text x="${x}" y="${y + 4}" font-size="10" font-weight="bold" text-anchor="middle" fill="#3e2723">${g}</text>` : ''; };
  const box = (x, y, [t, st]) => { const [a, b] = lbl(t); return `<rect x="${x - 47}" y="${y - 22}" width="94" height="44" rx="7" fill="${col[st]}"/><text x="${x}" y="${y + (b ? -3 : 4)}" fill="#fff" font-size="11" text-anchor="middle">${a}</text>${b ? `<text x="${x}" y="${y + 12}" fill="#fff" font-size="11" text-anchor="middle">${b}</text>` : ''}` + badge(x + 47, y - 22, t); };
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:${W}px;font-family:system-ui,sans-serif"><rect x="4" y="4" width="${W - 8}" height="${H - 50}" rx="20" fill="#c1693c" opacity=".1"/>`;
  const pos = COL_PLAN.map(([a], i) => { const k = COL_PLAN.slice(0, i + 1).filter(p => p[0] === a).length; return ax + 140 + 120 * (k - 1); });
  COL_PLAN.forEach(([a, t], i) => { if (t === 'D') s += `<circle cx="${pos[i]}" cy="${cy}" r="${u * 1.25}" fill="#66bb6a" opacity=".1" stroke="#66bb6a" stroke-width="2"/>`; });
  const xs = [...pos, ax], x1 = Math.min(...xs), x2 = Math.max(...xs);
  s += `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="#9aa4b2" stroke-width="10" stroke-linecap="round"/>`;
  COL_PLAN.forEach(([a, t, n, top, bot], i) => {
    const x = pos[i];
    if (t === 'E') { s += box(x, cy, top); return; }
    s += `<line x1="${x}" y1="${cy - 58}" x2="${x}" y2="${cy + 58}" stroke="#9aa4b2" stroke-width="6"/>` + box(x, cy - 80, top) + box(x, cy + 80, bot);
    s += t === 'D' ? `<circle cx="${x}" cy="${cy}" r="21" fill="#29b6f6" stroke="#fff" stroke-width="2"/><text x="${x}" y="${cy + 4}" font-size="10" text-anchor="middle" fill="#00334d">${n.replace('Kuppel ', 'Kup. ')}</text>${badge(x + 20, cy - 20, n)}`
      : `<rect x="${x - 14}" y="${cy - 14}" width="28" height="28" rx="4" fill="#cfd8dc" stroke="#455a64"/><text x="${x}" y="${cy + 4}" font-size="10" text-anchor="middle" fill="#263238">${n}</text>`;
  });
  [ax, ...pos].forEach((x, i, a) => { if (i) { const m = (a[i - 1] + x) / 2 + (i === 1 ? 14 : 0); s += `<rect x="${m - 13}" y="${cy - 30}" width="26" height="18" rx="9" fill="#ffb300"/><text x="${m}" y="${cy - 17}" font-size="11" font-weight="bold" text-anchor="middle" fill="#3e2723">${seg}</text>`; } });
  for (let i = 0; i < 10; i++) { const kx = pos[i < 5 ? 0 : 1], j = i % 5, ang = Math.PI * (1.0 + j / 4), px = kx + Math.cos(ang) * 42, py = cy - 126 + Math.sin(ang) * 44, st = i < 2 ? 1 : i < 6 ? 2 : 3;
    s += `<circle cx="${px}" cy="${py}" r="14" fill="${col[st]}"/><text x="${px}" y="${py + 4}" fill="#fff" font-size="10" text-anchor="middle">${i + 1}</text>`; }
  s += `<rect x="${ax - 55}" y="${cy - 30}" width="110" height="60" rx="10" fill="#5d4037" stroke="#fff"/><text x="${ax}" y="${cy - 3}" fill="#fff" font-size="12" text-anchor="middle">Verwaltungs-</text><text x="${ax}" y="${cy + 13}" fill="#fff" font-size="12" text-anchor="middle">zentrum</text>`;
  s += `<g font-size="12" fill="currentColor"><rect x="14" y="${H - 30}" width="14" height="14" fill="${col[1]}"/><text x="34" y="${H - 19}">Stufe 1 (innen)</text><rect x="150" y="${H - 30}" width="14" height="14" fill="${col[2]}"/><text x="170" y="${H - 19}">Stufe 2</text><rect x="240" y="${H - 30}" width="14" height="14" fill="${col[3]}"/><text x="260" y="${H - 19}">Stufe 3 (außen)</text><rect x="372" y="${H - 31}" width="26" height="16" rx="8" fill="#ffb300"/><text x="385" y="${H - 19}" font-size="11" font-weight="bold" text-anchor="middle" fill="#3e2723">${seg}</text><text x="406" y="${H - 19}" fill="#78909c">= Stücke je Abschnitt · Punkt am Gebäude = Stücke beim Aufstellen (Straße + Anschluss) · Schätzwerte · grün = Luftkreis</text></g></svg>`;
  return s;
}

/* Produktionsübersicht (Fluss): Quellen → Kolonie-Gebäude → Produkte. Werte aus Spielkatalog 0.6.1 (0.7.2 unverändert), Strom/Plätze im Spiel bestätigt 11.12. */
const COL_FLOW = {
  excav: [100, 130, 'Abbau-Fahrzeug', '67,2 Rohboden/h', 'b'], pump: [100, 300, 'Wasserpumpe', '12,1 Wasser/h · 8 Pl.', 'b'],
  seed: [100, 440, 'Saatgut', 'Kauf, kommt ganz zurück', 's'], mixer: [330, 130, 'Mischanlage', '→ 67,2 Fruchtb. Erde/h', 'b'],
  gh: [560, 300, 'Gewächshaus', '12 Weizen · 7,2 Kraut · 14,4 Hanf', 'b'], insect: [790, 130, 'Insektenfarm', '33,6 Reste → 26 Prot. + 16,8 Dünger', 'b'],
  mill: [790, 245, 'Mühle', '12 Weizen → 12 Schrot', 'b'], pod: [1020, 130, 'Klonkammer', '3,9 Klone/h (je 1 Protein)', 'b'],
  cc: [1250, 130, 'Klonzentrum', '30 Plätze · max. 5 Kammern', 'b'],
  whisky: [1150, 255, 'Erd-Whisky', 'Labor: 3 Schrot + 7 Wasser', 'p'], fuel: [1150, 310, 'Bio-Treibstoff', 'Raff.: 1 Schrot + 1 Wasser → 8', 'p'],
  boost: [1150, 385, 'Booster (4 Sorten)', 'Labor: 7 Kraut + 7 Wasser', 'p'], med: [1150, 440, 'Medizinkisten', 'Labor: 7 Kraut + 7 Wasser → 3', 'p'],
  plates: [1150, 510, 'Strukturplatten', '1 Hanf + 2 Schlacke', 'p'],
};
const COL_EDGES = [['excav', 'mixer', 'Rohboden'], ['mixer', 'gh', 'Erde'], ['pump', 'gh', 'Wasser'], ['seed', 'gh', 'Saat'], ['gh', 'insect', 'Pflanzenreste'],
  ['insect', 'pod', 'Protein'], ['pod', 'cc', 'Klone'], ['gh', 'mill', 'Weizen'], ['mill', 'whisky', 'Schrot'], ['mill', 'fuel', ''], ['gh', 'boost', 'Heilkraut'],
  ['gh', 'med', ''], ['gh', 'plates', 'Hanf']];
function colFlowSvg() {
  const W = 1360, H = 580, bw = 170, bh = 46, fill = {b: '#37474f', s: '#2e7d32', p: '#6d4c41'};
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:${W}px;font-family:system-ui,sans-serif"><defs><marker id="colArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#90a4ae"/></marker></defs>`;
  const edge = (a, b, t) => {
    const [x1, y1] = COL_FLOW[a], [x2, y2] = COL_FLOW[b], side = x2 > x1 + 10;
    const sx = side ? x1 + bw / 2 : x1, sy = side ? y1 : y1 + (y2 > y1 ? bh / 2 : -bh / 2);
    const ex = side ? x2 - bw / 2 : x2, ey = side ? y2 : y2 + (y2 > y1 ? -bh / 2 : bh / 2);
    const mx = (sx + ex) / 2, my = (sy + ey) / 2;
    return `<path d="M${sx},${sy} C${mx},${sy} ${mx},${ey} ${ex},${ey}" fill="none" stroke="#90a4ae" stroke-width="2.5" marker-end="url(#colArr)"/>` + (t ? `<text x="${mx}" y="${my - 6}" font-size="11" text-anchor="middle" fill="currentColor" opacity=".8">${t}</text>` : '');
  };
  COL_EDGES.forEach(e => { s += edge(...e); });
  const [ix, iy] = COL_FLOW.insect, [mx2, my2] = COL_FLOW.mixer;
  s += `<path d="M${ix},${iy - bh / 2} C${ix},${iy - 95} ${mx2},${my2 - 95} ${mx2},${my2 - bh / 2}" fill="none" stroke="#8bc34a" stroke-width="2.5" marker-end="url(#colArr)"/><text x="${(ix + mx2) / 2}" y="${iy - 78}" font-size="11" text-anchor="middle" fill="#8bc34a">Dünger (oder Schlacke)</text>`;
  const [cx, cy] = COL_FLOW.cc;
  s += `<path d="M${cx},${cy + bh / 2} L${cx},${cy + 70}" stroke="#90a4ae" stroke-width="2.5" stroke-dasharray="6 4" marker-end="url(#colArr)"/><text x="${cx}" y="${cy + 86}" font-size="11" text-anchor="middle" fill="currentColor" opacity=".8">Arbeiter für alle Gebäude (Klon lebt 3 h)</text>`;
  for (const [x, y, n, d, t] of Object.values(COL_FLOW))
    s += `<rect x="${x - bw / 2}" y="${y - bh / 2}" width="${bw}" height="${bh}" rx="8" fill="${fill[t]}"/><text x="${x}" y="${y - 5}" fill="#fff" font-size="12.5" font-weight="bold" text-anchor="middle">${n}</text><text x="${x}" y="${y + 13}" fill="#e0e0e0" font-size="10" text-anchor="middle">${d}</text>`;
  s += `<g font-size="12" fill="currentColor"><rect x="14" y="${H - 26}" width="14" height="14" fill="${fill.b}"/><text x="34" y="${H - 15}">Kolonie-Gebäude</text><rect x="170" y="${H - 26}" width="14" height="14" fill="${fill.s}"/><text x="190" y="${H - 15}">Einkauf</text><rect x="270" y="${H - 26}" width="14" height="14" fill="${fill.p}"/><text x="290" y="${H - 15}">Weiterverarbeitung auf der Station</text></g></svg>`;
  return s;
}
