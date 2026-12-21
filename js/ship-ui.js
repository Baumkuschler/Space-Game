/* Tab Schiffe & Fitting: Oberfläche */
"use strict";
/* ---- Schiffe & Fitting: Oberfläche ---- */
ui.sh = {q:'', slot:'', list:false, msg:''};
function shipState() {
  const s = state.ship = Object.assign({id:'Weasel', au:1, thr:1, solarKw:null, role:'', prefs:{}, auto:false}, state.ship && typeof state.ship === 'object' ? state.ship : {});
  if (!(s.thr >= 0 && s.thr <= 1)) s.thr = 1;
  if (!(s.solarKw > 0)) s.solarKw = null;
  if (!HULLS.some(h => h.id === s.id)) s.id = 'Weasel';
  if (!(s.au > 0)) s.au = 1;
  if (!s.prefs || typeof s.prefs !== 'object') s.prefs = {};
  if (s.shopMode !== 'buy') s.shopMode = 'cheap';
  if (!s.shopOv || typeof s.shopOv !== 'object') s.shopOv = {};
  if (!s.shopQty || typeof s.shopQty !== 'object') s.shopQty = {};
  if (!s.shopDone || typeof s.shopDone !== 'object') s.shopDone = {};
  if (!s.upg || typeof s.upg !== 'object') s.upg = {};
  s.lens = lensOf(s.lens);
  if (!state.fits || typeof state.fits !== 'object') state.fits = {};
  return s;
}
function curFit() { const s = shipState(), h = upHull(hullOf(s.id), s.upg[s.id]); state.fits[h.id] = cleanFit(h, state.fits[h.id]); return {h, f:state.fits[h.id], s, env:{au:s.au, thr:s.thr, solarKw:s.solarKw, lens:s.lens}}; }
/* Kurzbeschreibung der Wirkung eines Moduls */
function modTxt(m) {
  const p = (v, l) => (v > 0 ? '+' : '−') + fmt(Math.abs(v)) + ' % ' + l, t = [];
  if (m.dps) t.push(`${fmt(m.dps)} DPS ${DT[m.dt]}, ${fmt(m.rng / 1000)} km`);
  if (m.mine) t.push(`${m.mine} m³ je ${m.cyc} s (${fmt(m.mine * 60 / m.cyc)} m³/Min), Laserstufe ${m.lst}, ${fmt(m.rng / 1000)} km`);
  if (m.scrap) t.push(`Bergung, ${fmt(m.rng / 1000)} km`);
  if (m.shield) t.push(`Schild ${fmt(m.shield)}`);
  if (m.shPct) t.push(p(m.shPct, 'Schild')); if (m.arPct) t.push(p(m.arPct, 'Panzerung')); if (m.huPct) t.push(p(m.huPct, 'Rumpf'));
  for (const k of Object.keys(DT)) { if (m['res' + k]) t.push(`${m['res' + k]} % Resistenz ${DT[k]}`); if (m['x' + k]) t.push(`+${m['x' + k]} % ${DT[k]}-Schaden, Takt −8 %`); }
  if (m.shRes) t.push(`+${m.shRes} % Schildresistenz (aktiv)`);
  if (m.cargoPct) t.push(p(m.cargoPct, 'Fracht')); if (m.spdPct) t.push(p(m.spdPct, 'Tempo')); if (m.accPct) t.push(p(m.accPct, 'Beschleunigung'));
  if (m.ab) t.push(`+${m.ab} % Tempo (aktiv)`); if (m.bat) t.push(`${m.bat} kWh Batterie`); if (m.dynPct) t.push(`+${m.dynPct} % Dynamo`);
  if (m.harPct) t.push(`+${m.harPct} % Kabelbaum-Durchsatz`); if (m.solar) t.push(`${m.solar} kW Solar bei 1 AU`); if (m.smelt) t.push('Erz an Bord schmelzen (Ausbeute 70 %)');
  if (m.dmgPct) t.push(`+${m.dmgPct} % Waffenschaden`); if (m.minePct) t.push(`+${m.minePct} % Abbau`);
  if (m.tempo) t.push(`${m.tempo} m/s, ${m.acc} m/s², Warp ${m.warp} AU/s, Dynamo ${m.dyn} kW`);
  if (m.cap) t.push(`${m.cap} kW Durchsatz, ${m.loss} % Verlust`);
  if (m.fx === 0) t.push('Wirkung nicht eingerechnet');
  return t.join(' · ');
}
const kw = m => m.kw ? `${m.kw} kW ${USE[m.use] || ''}` : '–';
function bar(l, v, max, unit = '', note = '') {
  const p = max > 0 ? v / max : v > 0 ? 2 : 0, c = p > 1 + 1e-9 ? 'bad' : p > 0.9 ? 'mid' : 'ok';
  return `<div class="bar"><div class="bl"><span>${l}</span><span>${fmt(v)} / ${fmt(max)}${unit}${note}</span></div><div class="bt"><div class="bf ${c}" style="width:${Math.min(100, p * 100)}%"></div></div></div>`;
}
const runTxt = (n, t, br) => n >= 0 ? `<span class="g">+${fmt(n)} kW</span>` : `<span class="r">${fmt(n)} kW</span>${br ? '<br>' : ' '}<span class="rank">Batterie ${t === Infinity ? '–' : fmtT(t)}</span>`;
function slotSel(h, f, k, i) {
  const core = k === 'drive' || k === 'har' || k === 'jump';
  const cur = k === 'drive' ? f.drive : k === 'har' ? f.harness : k === 'jump' ? f.jump : f[k][i], key = core ? k : k + i;
  const list = MODS.filter(m => m.slot === k && (k !== 'har' || m.size === h.harness)), m = MOD[cur];
  const o = (k === 'drive' ? '<option value="">– kein Antrieb –</option>' : k === 'jump' ? '<option value="">– kein Sprungantrieb –</option>' : k === 'har' ? '' : '<option value="">– leer –</option>') + list.map(x => `<option value="${esc(x.n)}"${x.n === cur ? ' selected' : ''}>${esc(x.n)} · ${x.cpu} CPU · ${x.net} Netz${x.kw ? ' · ' + x.kw + ' kW' : ''}</option>`).join('');
  const run = m && m.kw > 0 && m.use !== 'D' ? `<label class="chk"><input type="checkbox" data-shrun="${key}"${isOn(f, {k:key, m}) ? ' checked' : ''}>läuft</label>` : '';
  return `<div class="slot"><select data-shslot="${k}|${i}">${o}</select>${run}<div class="rank">${m ? esc(modTxt(m)) + (m.kw ? ' · Strom ' + kw(m) : '') : ''}</div></div>`;
}
const costRow = (n, q) => { const buy = best(n, ui.hst, 'buy'), c = RECS().some(r => r.out === n) ? cheapest(n, [], true) : null; return {n, q, buy, build: c ? c.cost : null}; };
function fitCost(f) {
  const cnt = {}; slotList(f).forEach(x => { cnt[x.m.n] = (cnt[x.m.n] || 0) + 1; });
  return Object.entries(cnt).map(([n, q]) => costRow(n, q));
}
/* Module für die Einkaufsliste: Anzahl je Modul frei wählbar (state.ship.shopQty[Schiff][Modul]), Standard = Anzahl im Fitting;
   weitere Module lassen sich dazunehmen, 0 nimmt eins heraus */
function shopRows(h, f, s) {
  const qm = s.shopQty[h.id] || {}, fit = fitCost(f), rows = fit.map(x => ({...x, fitQ: x.q, q: qm[x.n] ?? x.q}));
  for (const [n, q] of Object.entries(qm)) if (!rows.some(x => x.n === n) && MOD[n]) rows.push({...costRow(n, q), fitQ: 0});
  return rows;
}
/* Einkaufsliste als Text zum Kopieren: was du kaufst (mit Station) und was du in der Fabrik herstellst */
/* Abhaken: state.ship.shopDone[Schiff][Art|Ware] = erledigte Menge. Art b = Zutat gekauft, M = Modul gekauft,
   m = Zwischenprodukt hergestellt, B = Modul gebaut. Steigt die Menge später, bleibt der Rest offen. */
function shopDoneOf(h) { const s = shipState(); return s.shopDone[h.id] || {}; }
const openQ = (dn, k, q) => Math.max(0, q - Math.min(dn[k] || 0, q));
function shopText(rows) {
  const s = shipState(), h = curFit().h, dn = shopDoneOf(h), pl = shopPlan(rows, shopPol(s.shopMode, s.shopOv)), L = [];
  const nm = g => G(g)?.name || g, q = v => fmt(Math.ceil(v - 1e-9));
  const by = {}, add = (st, t) => (by[st] = by[st] || []).push(t);
  for (const x of pl.buyL) { const o = openQ(dn, 'M|' + x.n, x.q); if (o > 1e-9) add(buyStation(x.n)?.name || '?', `${q(o)}× ${x.n}`); }
  for (const [g, v] of Object.entries(pl.buys)) { const o = openQ(dn, 'b|' + g, v); if (o > 1e-9) add(buyStation(g)?.name || 'Preis fehlt', `${q(o)}× ${nm(g)}`); }
  L.push('EINKAUFEN');
  for (const [st, xs] of Object.entries(by)) { L.push(st + ':'); xs.forEach(x => L.push('  ' + x)); }
  if (!Object.keys(by).length) L.push('  alles gekauft');
  const made = Object.entries(pl.made).filter(([g, v]) => openQ(dn, 'm|' + g, v) > 1e-9), mods = pl.makeL.filter(x => openQ(dn, 'B|' + x.n, x.q) > 0);
  if (made.length || mods.length) {
    L.push('', 'HERSTELLEN in dieser Reihenfolge (Bauzeit ' + fmtT(pl.secs) + ', Gebühren ' + money(pl.fee) + ')');
    made.forEach(([g, v]) => L.push(`  ${q(openQ(dn, 'm|' + g, v))}× ${nm(g)} (${pl.runs[g]} Durchg.${pl.extra[g] ? ', ' + fmt(pl.extra[g]) + ' übrig' : ''})`));
    mods.forEach(x => L.push(`  ${openQ(dn, 'B|' + x.n, x.q)}× ${x.n}`));
  }
  return L.join('\n');
}
function shopList(rows) {
  const s = shipState(), h = curFit().h, dn = shopDoneOf(h), ov = s.shopOv, pl = shopPlan(rows, shopPol(s.shopMode, ov)), {buyL, makeL} = pl;
  const sw = (g, to, l) => `<button class="lnk" data-act="shOv" data-id="${esc(g)}" data-to="${to}">${l}</button>`;
  const mine = g => ov[g] ? ` <span class="rank">(deine Wahl${sw(g, '', ', zurücksetzen')})</span>` : '';
  /* Häkchen und Mengen: q = gesamt, o = noch offen */
  const box = (k, q, o, t) => `<label class="chk" title="${t}"><input type="checkbox" data-shdone="${esc(k)}" data-q="${q}"${o <= 1e-9 ? ' checked' : ''}></label>`;
  const qTx = (q, o) => o < q - 1e-9 && o > 1e-9 ? `${fmt(o)} <span class="rank">noch offen von ${fmt(q)}</span>` : fmt(q);
  const buyRows = Object.entries(pl.buys).map(([g, q]) => {
    const p = best(g, ui.hst, 'buy'), st = buyStation(g), rec = hasRecipe(g), mk = rec ? cheapest(g, [], true) : null, o = openQ(dn, 'b|' + g, q);
    return {g, q, o, p, st, rec, mk, sum: p == null ? null : p * q, open: p == null ? 0 : p * o};
  }).sort((x, y) => (y.rec - x.rec) || (y.sum ?? 0) - (x.sum ?? 0));
  const madeRows = Object.entries(pl.made).map(([g, q]) => {
    const p = best(g, ui.hst, 'buy'), mk = cheapest(g, [], true);
    return {g, q, o: openQ(dn, 'm|' + g, q), p, st: p == null ? null : buyStation(g), mk};
  });
  const miss = buyRows.filter(r => r.p == null).map(r => G(r.g)?.name || r.g);
  const zsum = buyRows.reduce((s, r) => s + (r.sum || 0), 0), rawSum = buyRows.filter(r => !r.rec).reduce((s, r) => s + (r.sum || 0), 0);
  const zw = buyRows.filter(r => r.rec).reduce((s, r) => s + (r.sum || 0), 0);
  const btr = r => `<tr><td>${box('b|' + r.g, r.q, r.o, 'gekauft')}</td><td>${esc(G(r.g)?.name || r.g)}${mine(r.g)}${forTx(r.g)}</td><td>${r.rec ? '<span class="g">fertig</span>' : 'Rohstoff'}</td><td>${qTx(r.q, r.o)}</td><td>${r.st ? esc(r.st.name) : '–'}</td><td>${r.p == null ? '<span class="u">Preis fehlt</span>' : money(r.p * (r.o > 1e-9 ? r.o : r.q))}</td><td class="rank">${r.mk ? `selbst ${money(r.mk.cost * r.q)}, ${fmtT(r.mk.secs * r.q)} ${sw(r.g, 'make', 'selbst herstellen')}` : ''}</td></tr>`;
  const forTx = g => pl.use[g] ? `<div class="rank" style="white-space:normal;max-width:340px">für ${Object.entries(pl.use[g]).map(([k, v]) => fmt(v) + ' → ' + esc(G(k)?.name || k)).join(', ')}</div>` : '';
  const runTx = g => pl.runs[g] ? ` <span class="rank">${fmt(pl.runs[g])} Durchg.${pl.extra[g] ? `, ${fmt(pl.extra[g])} übrig` : ''}</span>` : '';
  const mtr = r => `<tr><td>${box('m|' + r.g, r.q, r.o, 'hergestellt')}</td><td>${esc(G(r.g)?.name || r.g)}${mine(r.g)}${forTx(r.g)}</td><td>${qTx(r.q, r.o)}${runTx(r.g)}</td><td>${r.mk ? money(r.mk.cost * r.q) + ' · ' + fmtT(r.mk.secs * r.q) : '–'}</td><td>${r.p == null ? '<span class="rank">nirgends zu kaufen</span>' : `${money(r.p * r.q)} <span class="rank">bei ${esc(r.st ? r.st.name : '?')}${r.mk ? ` (${r.p * r.q >= r.mk.cost * r.q ? '+' : ''}${money(r.p * r.q - r.mk.cost * r.q)})` : ''}</span> ${sw(r.g, 'buy', 'fertig kaufen')}`}</td></tr>`;
  const buyM = buyL.map(x => ({...x, o: openQ(dn, 'M|' + x.n, x.q)})), makeM = makeL.map(x => ({...x, o: openQ(dn, 'B|' + x.n, x.q)}));
  const bmod = x => `${box('M|' + x.n, x.q, x.o, 'gekauft')} ${x.o > 0 && x.o < x.q ? `${x.o} von ${x.q}` : x.q}× ${esc(x.n)} <span class="rank">${x.buy == null ? 'Preis fehlt' : money(x.buy * x.q) + ' bei ' + esc(buyStation(x.n)?.name || '?')}</span>${mine(x.n)}${x.build != null ? ' ' + sw(x.n, 'make', 'selbst bauen') : ''}`;
  const mmod = x => `${box('B|' + x.n, x.q, x.o, 'gebaut')} ${x.o > 0 && x.o < x.q ? `${x.o} von ${x.q}` : x.q}× ${esc(x.n)} <span class="rank">Material ${money(x.build * x.q)}</span>${mine(x.n)}${x.buy != null ? ` ${sw(x.n, 'buy', `fertig kaufen (${money(x.buy * x.q)})`)}` : ' <span class="rank">· nicht zu kaufen</span>'} <button class="lnk" data-act="shMake" data-id="${esc(x.n)}">Kette im Herstellen-Tab</button>`;
  const isOpen = x => x.o > 1e-9, isDone = x => !isOpen(x);
  const buySum = buyL.reduce((s, x) => s + (x.buy || 0) * x.q, 0);
  const openSum = buyRows.reduce((s, r) => s + r.open, 0) + buyM.reduce((s, x) => s + (x.buy || 0) * x.o, 0);
  const done = {b: buyRows.filter(isDone), M: buyM.filter(isDone), m: madeRows.filter(isDone), B: makeM.filter(isDone)};
  const nDone = done.b.length + done.M.length + done.m.length + done.B.length;
  const modeBtn = (k, l, d) => `<button class="chip${s.shopMode === k ? ' on' : ''}" data-act="shMode" data-id="${k}" title="${esc(d)}">${l}</button>`;
  const anyOv = Object.keys(ov).length;
  const bHead = '<thead><tr><th>✔</th><th>Einkaufen</th><th>Art</th><th>Menge</th><th>Kaufen bei</th><th>Kosten</th><th>Selbst herstellen wäre</th></tr></thead>';
  const mHead = '<thead><tr><th>✔</th><th>Selbst herstellen <span class="rank">(in dieser Reihenfolge)</span></th><th>Menge</th><th>Material · Bauzeit</th><th>Fertig kaufen wäre</th></tr></thead>';
  const ob = buyRows.filter(isOpen), om = madeRows.filter(isOpen);
  return `<div class="card" id="sh-list" style="border:2px solid var(--ac)"><div class="row"><b>Einkaufs- & Bauliste</b> <span class="rank">für ${rows.map(x => x.q + '× ' + esc(x.n)).join(', ')}</span><button data-act="shCopy" style="margin-left:auto">📋 Offene Liste kopieren</button><button class="d" data-act="shList">Schließen</button></div>
  <div class="row" style="gap:6px">${modeBtn('cheap', '💰 Am günstigsten', 'Je Modul und Zutat das Billigere: fertig kaufen oder selbst herstellen')}${modeBtn('buy', '⏱️ Möglichst fertig kaufen', 'Alles fertig kaufen, was ein Händler anbietet (Module, Steuereinheit, Energieblock, Leiterkabel …). Kostet meist etwas mehr, spart Bauzeit.')}${anyOv ? `<button class="lnk" data-act="shOvReset">Deine ${anyOv} Einzelwahl${anyOv === 1 ? '' : 'en'} zurücksetzen</button>` : ''}</div>
  <div class="sub">${s.shopMode === 'buy' ? 'Alles, was ein Händler fertig verkauft, wird gekauft (ganze Module und Zwischenprodukte wie Steuereinheit, Energieblock, Leiterkabel). Selbst gebaut wird nur, was es nirgends zu kaufen gibt.' : 'Je Modul und je Zutat das Billigere: fertig kaufen oder selbst herstellen. Fertige Zwischenprodukte kosten beim Händler meist etwas mehr als die Rohstoffe, sparen aber Bauzeit.'} Bei jeder Zeile kannst du einzeln umschalten. Hake ab, was du gekauft oder hergestellt hast: es rutscht nach unten zu „Erledigt“.</div>
  ${buyM.some(isOpen) ? `<b>Module fertig kaufen</b><div>${buyM.filter(isOpen).map(bmod).join('<br>')}</div><div class="sub">Summe ${money(buySum)}</div>` : ''}
  ${makeL.length ? `${makeM.some(isOpen) ? `<b>Module selbst bauen</b><div>${makeM.filter(isOpen).map(mmod).join('<br>')}</div>` : ''}
  ${ob.length ? `<div class="tw" style="margin-top:8px"><table style="min-width:520px">${bHead}<tbody>${ob.map(btr).join('')}</tbody></table></div>` : buyRows.length ? '<div class="sub g">✔ Alle Zutaten gekauft.</div>' : ''}
  ${om.length ? `<div class="tw" style="margin-top:8px"><table style="min-width:520px">${mHead}<tbody>${om.map(mtr).join('')}</tbody></table></div>` : ''}
  <div class="sub">Rohstoffe ${money(rawSum)} + fertige Zwischenprodukte ${money(zw)} + Gebühren ${money(pl.fee)}${miss.length ? ' <span class="u">(ohne Preis: ' + esc(miss.join(', ')) + ')</span>' : ''} · Bauzeit ${fmtT(pl.secs)}</div>` : ''}
  <div style="margin-top:6px"><b>Gesamt: ${money(buySum + zsum + pl.fee)}</b>${nDone ? ` · <b>noch einzukaufen: ${money(openSum)}</b>` : ''}</div>
  ${nDone ? `<details style="margin-top:8px"${ui.sh.doneOpen ? ' open' : ''}><summary data-act="shDoneTog"><b>✔ Erledigt (${nDone})</b> <span class="rank">Häkchen entfernen holt die Zeile zurück</span></summary>
  ${done.M.length ? `<div>${done.M.map(bmod).join('<br>')}</div>` : ''}${done.B.length ? `<div>${done.B.map(mmod).join('<br>')}</div>` : ''}
  ${done.b.length ? `<div class="tw" style="margin-top:6px;opacity:.65"><table style="min-width:520px">${bHead}<tbody>${done.b.map(btr).join('')}</tbody></table></div>` : ''}
  ${done.m.length ? `<div class="tw" style="margin-top:6px;opacity:.65"><table style="min-width:520px">${mHead}<tbody>${done.m.map(mtr).join('')}</tbody></table></div>` : ''}
  <button class="lnk" data-act="shDoneReset">Alle Häkchen entfernen</button></details>` : ''}</div>`;
}
const PREFLIGHT = [
  ['⛽', 'Sprit-Reserve', 'Treibstoff (CO/O₂) für Hin- und Rückweg plus Reserve an Bord; ein gefüllter Sprungtank für Sprünge.'],
  ['🔎', 'Fokuslinsen & Munition', 'Bergbaulaser verbrauchen Linsen: Fokuslinse hält 10 Zyklen, Harte Fokuslinse 30, Präzisionslinse 8 Zyklen bei +35 % Ertrag (Auswahl im Schiffe-Tab); Railguns brauchen Geschosse, Raketenwerfer Raketen.'],
  ['☀️', 'Solarzelle außerhalb von tau Ceti', 'Im Stand liefert nur die Solarzelle Strom. Weiter weg von der Sonne liefert sie weniger: Sonnenabstand oben anpassen.'],
  ['🔋', 'Batterie geladen', 'Vor dem Abbauen unter Schub laden. Leere Batterie = BLACKOUT; ⚡ LADEN oder Hilfe per „Fracht geben“.'],
  ['🌀', 'Warp-Socket-Zustand', 'Vor dem Warp den Zustand des Warp-Sockets prüfen; Warp-Störer in Reichweite blockieren den Sprung.'],
  ['📦', 'Fracht frei', 'Laderaum leeren oder Platz für die Ausbeute lassen; Bordschmelze verkleinert das Erz-Volumen.']
];
/* Warp und Treibstoff: Spielwerte je Antrieb (Energie-&-Treibstoff-Fenster) */
const f3 = n => n.toLocaleString('de-DE', {maximumFractionDigits: 3});
function warpCard(h, s, st) {
  if (st.wfA == null) return `<div class="card"><b>🌀 Warp & Treibstoff</b><div class="sub">Für ${esc(MOD[(curFit().f.drive)]?.n || 'diesen Antrieb')} fehlen noch Spielwerte (Sprit je AU, Socket-Verschleiß). Schick einen Screenshot vom Energie-&-Treibstoff-Fenster, dann trage ich sie ein.</div></div>`;
  const d = s.wAU > 0 ? s.wAU : 5, fuel = st.wf0 + st.wfA * d, wear = st.ws0 + st.wsA * d;
  return `<div class="card"><b>🌀 Warp & Treibstoff</b> <span class="rank">Spielwerte ${esc(curFit().f.drive)}</span>
  <div class="row"><label>Warp-Strecke (AU)<input data-shset="wAU" inputmode="decimal" style="width:90px" value="${String(d).replace('.', ',')}"></label></div>
  <div class="kpis">${[['Sprit je Warp', `${fmt(fuel)} E <span class="rank">(${fmt(st.wf0)} + ${fmt(st.wfA)} je AU)</span>`], ['Warp-Socket', `−${fmt(wear)} % <span class="rank">(${fmt(st.ws0)} + ${fmt(st.wsA)} je AU)</span>`], ['Warps mit vollem Tank', fuel > 0 ? fmt(Math.floor(h.tank / fuel)) : '–'], ['Warp-Reichweite (voller Tank)', fmt(st.warpRange) + ' AU'], ['Sprit bei Vollschub', f3(st.fuelFull) + ' E/s'], [`Bei ${Math.round(st.thr * 100)} % Schub`, st.fuelNow > 0 ? `${f3(st.fuelNow)} E/s <span class="rank">(Tank ${fmtT(h.tank / st.fuelNow)})</span>` : '0 E/s']].map(([l, v]) => `<div><span class="rank">${l}</span><br><b>${v}</b></div>`).join('')}</div>
  ${repairTxt(wear, st)}
  <div class="sub">Tank ${fmt(h.tank)} E. Warp-Reichweite = (Tank − ${fmt(st.wf0)}) ÷ ${fmt(st.wfA)} je AU, wie im Spiel. Der Socket-Zustand sinkt mit jedem Warp; rechtzeitig reparieren.</div></div>`;
}
/* Reparatur in der Werft laut Spieldaten: Warp-Socket Cr je %, Sprung-Socket Schaltkreise + Aluminium je % */
function repairTxt(wear, st) {
  const sys = state.stations.filter(x => SYSINFO[x.id]).map(x => ({n: x.name, c: SYSINFO[x.id].warpRep})).sort((a, b) => a.c - b.c);
  if (!sys.length) return '';
  const lo = sys[0], hi = sys[sys.length - 1];
  let t = `<div class="sub">🔧 Reparatur je Warp (−${fmt(wear)} %): <b>${money(wear * lo.c)}</b> in ${esc(lo.n)} (${lo.c} Cr je %) bis ${money(wear * hi.c)} in ${esc(hi.n)}. Werft-Preise je %: ${sys.map(x => `${esc(x.n)} ${x.c} Cr`).join(' · ')} (Spieldaten).</div>`;
  if (st.jw) { const r = (SYSINFO[ui.hst] || SYSINFO.tau).jumpRep; t += `<div class="sub">🌌 Sprung: −${fmt(st.jw)} % Sprung-Socket je Sprung, Reparatur je Sprung ${Object.entries(r).map(([g, k]) => `${fmt(k * st.jw)} ${esc(g)}`).join(' + ')} (${fmt(r.Schaltkreise)} bzw. ${fmt(r.Aluminium)} je %, Spieldaten 0.7). Ein Sprung braucht einen gefüllten Sprungtank.</div>`; }
  else if (st.jumpOk) t += `<div class="sub">🌌 Dieses Schiff hat einen Sprung-Slot: Sprungantrieb I (5 CPU, 10 Netz) dort einbauen, dann zählt er hier mit.</div>`;
  return t;
}
/* Abbaugebiete aller Systeme mit Sonnenabstand (Spieldaten) für die Strombilanz */
function beltOpts(au) {
  return state.stations.filter(x => SYSINFO[x.id]).map(x => `<optgroup label="${esc(x.name)}">${SYSINFO[x.id].belts.map(b => { const m = Math.round((b.min + b.max) / 2 * 100) / 100; return `<option value="${m}"${Math.abs(m - au) < 1e-9 ? ' selected' : ''}>${esc(b.name)} · ${esc(b.ore)} · ${fmt(b.min)}–${fmt(b.max)} AU (${fmt(solarAt(m))} kW)</option>`; }).join('')}</optgroup>`).join('');
}
/* Werft-Upgrades: Stufe je Linie wählen, Wirkung mit dem aktuellen Fitting und Preis der nächsten Stufe */
function upgCard(h, f, s, env, st) {
  const h0 = h.base0 || h, u = upgOf(s.upg[h0.id]);
  const nxt = id => { const v = {...u, [id]: u[id] + 1}, h1 = upHull(h0, v); return {h1, st1: fitStats(h1, f, env, false)}; };
  const val = (id, H, S) => id === 'cpu' ? `${fmt(H.cpu)} CPU` : id === 'net' ? `${fmt(H.net)} Netz` : id === 'cargo' ? `${fmt(S.cargo)} m³` : `${fmt(S.hull)} / ${fmt(S.armor)}`;
  let spent = 0;
  const rows = UPG.lines.map(l => {
    const lv = u[l.id]; spent += upgSpent(lv);
    const btn = [0, 1, 2, 3, 4].map(i => `<button class="chip${i === lv ? ' on' : ''}" style="min-height:30px;padding:0 10px" data-act="shUpg" data-id="${l.id}" data-lv="${i}">${i}</button>`).join('');
    let next = '<span class="g">voll ausgebaut</span>', gain = '–';
    if (lv < UPG.max) {
      const {h1, st1} = nxt(l.id), p = upgPrice(lv + 1);
      if (l.id === 'cargo') { const d = st1.cargo - st.cargo; gain = `+${fmt(d)} m³ <span class="rank">(${money(p / Math.max(1e-9, d))} je m³)</span>`; }
      else if (l.id === 'hull') gain = `+${fmt(st1.hull - st.hull)} / +${fmt(st1.armor - st.armor)} <span class="rank">(Ø EHP +${fmt(Math.round(st1.ehp - st.ehp))})</span>`;
      else gain = `+${fmt(l.id === 'cpu' ? h1.cpu - h.cpu : h1.net - h.net)}`;
      next = `<b>${money(p)}</b> <span class="rank">→ ${val(l.id, h1, st1)}</span>`;
    }
    return `<tr><td><b>${esc(l.n)}</b><br><span class="rank">${esc(l.txt)} je Stufe</span></td><td style="white-space:nowrap">${btn}</td><td>${val(l.id, h, st)}</td><td>${next}</td><td>${gain}</td></tr>`;
  }).join('');
  const all = UPG.lines.length * upgSpent(UPG.max);
  return `<div class="card"><b>⬆️ Upgrades an der Werft</b> <span class="rank">${esc(h0.id)} · Stufe je Linie 0 bis ${UPG.max} anklicken (was du eingebaut hast)</span>
  <table class="mini"><tbody><tr><th>Linie</th><th>Stufe</th><th>Jetzt</th><th>Nächste Stufe</th><th>Bringt (mit deinem Fitting)</th></tr>${rows}</tbody></table>
  <div class="sub">Preise je Stufe: ${[1, 2, 3, 4].map(i => money(upgPrice(i))).join(' → ')} (jede Stufe ${UPG.factor}× teurer, setzt die vorige voraus). Eine Linie ganz: ${money(upgSpent(UPG.max))}, alle vier: ${money(all)} je Schiff. Eingebaut: <b>${money(spent)}</b>${spent ? `, noch ${money(all - spent)} bis alles voll` : ''}.
  Aufrüsten geht nur in der Werft, das Upgrade hängt am Schiff: Einpacken oder Zerstörung = weg, Umbau auf ein anderes Schiff geht nicht. Prozente zählen vom Rumpfwert und addieren sich mit Modulboni (z. B. Frachtraumerweiterung), so wie mehrere Module im Spiel. Die eingestellten Stufen rechnen überall in diesem Tab mit (Bilanz, Optimierer, Fracht im Handel). Quelle: Spieldaten ${esc(GAME_VER)}.</div></div>`;
}
/* Linsenwahl für den Bergbaulaser: Ertrag, Verbrauch und Kosten aller drei Linsen mit dem aktuellen Fitting */
function lensCard(h, f, s, env, st) {
  const lasers = SLOTS.flatMap(([k]) => f[k]).filter(n => n && MOD[n]?.mine).length;
  const chips = Object.keys(LENS).map(n => `<button class="chip${n === s.lens ? ' on' : ''}" data-act="shLens" data-id="${esc(n)}">${esc(n)}</button>`).join('');
  let o = `<div class="card"><b>🔎 Linse im Bergbaulaser</b> <span class="rank">die gewählte Linse rechnet überall mit (Abbau, Frachtraum voll, „Was lohnt sich abzubauen?“)</span><div class="row" style="gap:6px">${chips}</div>`;
  if (!lasers) return o + `<div class="sub">Kein Bergbaulaser im Fitting. Mit Laser zeigt die Tabelle hier Ertrag, Verbrauch und Kosten je Linse.</div></div>`;
  const load = st.cargo + (st.pod || 0);
  const rows = Object.entries(LENS).map(([n, L]) => {
    const x = fitStats(h, f, {...env, lens: n}, false), buy = best(n, ui.hst, 'buy'), mk = hasRecipe(n) ? cheapest(n, [], true) : null;
    const pc = Math.min(buy ?? Infinity, mk ? mk.cost : Infinity), perLoad = x.mineAvg > 0 ? x.lensH * x.duty * x.fillCont / 60 : 0;
    const perH = pc < Infinity ? pc * x.lensH * x.duty : null;
    return `<tr${n === s.lens ? ' class="best"' : ''}><td><b>${esc(n)}</b>${n === s.lens ? ' ✔' : ''}<br><span class="rank">${L.cyc} Zyklen je Linse · Ertrag ×${fmt(L.y)}</span></td>`
      + `<td><b>${fmt(Math.round(x.mineAvg * 10) / 10)} m³/Min</b>${L.y !== 1 ? ` <span class="g">+${fmt(Math.round((L.y - 1) * 100))} %</span>` : ''}<br><span class="rank">voll in ${fmtT(x.fillCont * 60)}</span></td>`
      + `<td>${fmt(Math.round(x.lensH * x.duty * 10) / 10)} je Std<br><span class="rank">${fmt(Math.ceil(perLoad))} je Ladung (${fmt(Math.round(load))} m³)</span></td>`
      + `<td>${buy != null ? money(buy) + ' Kauf' : '<span class="rank">kein Kaufpreis</span>'}${mk ? `<br><span class="rank">selbst ${money(mk.cost)}</span>` : ''}</td>`
      + `<td>${perH != null ? `${money(Math.round(perH))}/Std<br><span class="rank">${money(Math.round(pc * perLoad))} je Ladung · ${fmt(Math.round(perH / (x.mineAvg * 60) * 10) / 10)} Cr/m³</span>` : '–'}</td></tr>`;
  }).join('');
  return o + `<table class="mini"><tbody><tr><th>Linse</th><th>Abbau</th><th>Verbrauch</th><th>Preis je Linse</th><th>Linsenkosten</th></tr>${rows}</tbody></table>
  <div class="sub">Spieldaten ${esc(GAME_VER)}: Fokuslinse hält 10 Zyklen, Harte Fokuslinse 30 Zyklen bei gleichem Ertrag, Präzisionslinse 8 Zyklen bei 35 % mehr Erz je Zyklus (Bergbaulaser I 15 → 20 m³). Ohne Linse schneidet der Laser nicht, also genug Ersatz mitnehmen. Dauerabbau im Stand mit ${lasers}× Bergbaulaser${(st.duty < 1 - 1e-9) ? `, Laser laufen wegen Strommangel nur ${fmt(Math.round(st.duty * 100))} % der Zeit` : ''}, Preis je Linse = günstiger aus Kauf (Markt & Preise) und Selbstbau.</div></div>`;
}
function renderShip() {
  const {h, f, s, env} = curFit(), st = fitStats(h, f, env), P = s.prefs;
  /* Maximum mit Pflicht-Batterie: ein Low-Slot ist immer belegt, Rest mit Frachtraumerweiterung II (+50 %) */
  const maxCargo = h.cargo * (1 + (50 * Math.max(0, h.lo - 1) + (h.upCargo || 0)) / 100);
  let o = `<div class="card"><div class="row" style="gap:6px">${HULLS.map(x => `<button class="chip${x.id === h.id ? ' on' : ''}" data-act="shShip" data-id="${esc(x.id)}">${esc(x.id)}<span class="rank"> ${esc(x.role)}</span></button>`).join('')}</div>
  <div class="kpis">${[['Preis', money(h.price)], ['Fracht', fmt(h.cargo) + ' m³' + (h.pod ? ` <span class="rank">+ Frachtkiste ${fmt(h.pod)}</span>` : '')], ['Slots H/M/L', `${h.hi}/${h.mid}/${h.lo}`], ['CPU / Netz', `${fmt(h.cpu)} / ${fmt(h.net)}${h.upg ? ' <span class="rank">mit Upgrades</span>' : ''}`], ['Rumpf / Panzerung', `${fmt(h.hull)} / ${fmt(h.armor)}`], ['Grundlast', h.base + ' kW'], ['Kabelbaum / Antrieb', `${h.harness} / S`], ['Tempo Rumpf', (h.spd >= 0 ? '+' : '') + h.spd + ' m/s'], ['Tank', h.tank + ' E'], ['Werft', esc(h.from)]].map(([l, v]) => `<div><span class="rank">${l}</span><br><b>${v}</b></div>`).join('')}</div>
  <div class="sub">Werte laut Spieldaten ${esc(GAME_VER)} (Staffel 2). Dynamo-Faktor ${fmt(h.dyn)} (${h.dynOk ? 'im Spiel bestätigt' : 'laut Spieldaten'}).${h.yieldPct ? ` Abbau-Bonus des Rumpfs +${fmt(h.yieldPct)} % (eingerechnet).` : ''}${h.shPct ? ` Deflektor-Bonus des Rumpfs +${fmt(h.shPct)} % (eingerechnet).` : ''}${h.wfPct ? ` Warp-Treibstoff ${h.wfPct > 0 ? '+' : ''}${fmt(h.wfPct)} %${h.wsPct ? `, Warp-Verschleiß ${fmt(h.wsPct)} %` : ''} durch den Rumpf (eingerechnet).` : ''}${h.pod ? ` Frachtkiste: ${fmt(h.pod)} m³ zusätzlicher Laderaum, angehängt, hält 48 Stunden (Rezept im Herstellen-Tab).` : ''}${h.fixed ? ` Fest eingebaut: ${esc(h.fixed)} (Fähigkeit, belegt keinen Slot).` : ''}${h.jump ? ' Mit Sprung-Slot.' : ' Kein Sprung-Slot.'}${h.note ? ' ' + esc(h.note) + '.' : ''}</div></div>`;
  o += upgCard(h, f, s, env, st);
  o += lensCard(h, f, s, env, st);
  /* Optimierer */
  o += `<div class="card"><b>🤖 Bestes Fitting berechnen</b><div class="sub">Rolle wählen: das Fitting wird sofort berechnet. Präferenzen passen es live an.</div>
  <div class="row" style="gap:6px">${ROLES.map(([k, l, d]) => `<button class="chip${s.role === k ? ' on' : ''}" data-act="shRole" data-id="${k}" title="${esc(d)}">${l}</button>`).join('')}</div>
  <div class="row" style="gap:6px">${PREFS.map(([k, l]) => `<button class="chip pref${P[k] ? ' on' : ''}" data-act="shPref" data-id="${k}" aria-pressed="${!!P[k]}">${l}</button>`).join('')}</div>
  <div class="row"><button class="b" data-act="shOpt">Bestes Fitting berechnen</button><button data-act="shStd">Werft-Standard</button><button data-act="shClear">Alles leeren</button></div>
  ${ui.sh.msg ? `<div class="sub">${ui.sh.msg}</div>` : ''}</div>`;
  /* Fitting */
  o += `<div class="fitgrid"><div><h2>Fitting ${s.auto && s.role ? `<span class="rank">· optimiert: ${esc(ROLES.find(r => r[0] === s.role)[1])}</span>` : '<span class="rank">· manuell</span>'}</h2>`
    + SLOTS.map(([k, l]) => h[k] ? `<div class="card"><b>${l}-Slots</b> <span class="rank">${h[k]}× S</span>${f[k].map((_, i) => slotSel(h, f, k, i)).join('')}</div>` : '').join('')
    + `<div class="card"><b>Kern</b> <span class="rank">Antrieb S · Kabelbaum ${h.harness}${h.jump ? ' · Sprung' : ''}</span>${slotSel(h, f, 'drive', 0)}${h.jump ? slotSel(h, f, 'jump', 0) : ''}${slotSel(h, f, 'har', 0)}</div></div>`;
  /* Live-Bilanz */
  o += `<div><h2>Live-Bilanz ${st.ok ? '<span class="g">✔ gültig</span>' : '<span class="r">✖ ungültig</span>'}</h2><div class="card">
  ${bar('CPU', st.cpu, h.cpu)}${bar('Netz', st.net, h.net)}${bar('Kabelbaum', st.harLoad, st.harCap, ' kW', ` <span class="rank">(inkl. ${fmt(st.loss * 100)} % Verlust)</span>`)}${bar('Fracht', st.cargo, maxCargo, ' m³', ' <span class="rank">(vom Maximum mit Pflicht-Batterie)</span>')}
  <div class="sub">Kabelbaum: (Grundlast ${h.base} kW + laufende Verbraucher) × (1 + Verlust) muss in den Durchsatz passen.</div></div>
  <div class="card"><b>⚡ Strombilanz</b>
  <div class="row"><label>Schub ${Math.round(st.thr * 100)} %<input type="range" min="0" max="100" step="5" data-shset="thr" value="${Math.round(st.thr * 100)}" style="min-height:auto;width:150px;padding:0"></label>
  <label>Sonnenabstand (AU)<input data-shset="au" inputmode="decimal" style="width:80px" value="${String(s.au).replace('.', ',')}"></label>
  <label>Abbaugebiet<select data-shset="belt"><option value="">Gebiet wählen…</option>${beltOpts(s.au)}</select></label>
  <label>Solar je Zelle, im Spiel abgelesen (kW)<input data-shset="solarKw" inputmode="decimal" style="width:110px" placeholder="${fmt(solarAt(s.au))} (berechnet)" value="${s.solarKw ? String(s.solarKw).replace('.', ',') : ''}"></label></div>
  <table class="mini"><tbody>
  <tr><th></th><th>Unter Schub <span class="rank">${Math.round(st.thr * 100)} %</span></th><th>Im Stand</th><th>Alles an <span class="rank">(Stand)</span></th></tr>
  <tr><td>Dynamo</td><td>${fmt(st.dynamo)} kW</td><td>–</td><td>–</td></tr>
  <tr><td>Solarzelle${st.solarN ? ` <span class="rank">${st.solarN}× ${fmt(st.solarPer)} kW</span>` : ''}</td><td>${fmt(st.solar)} kW</td><td>${fmt(st.solar)} kW</td><td>${fmt(st.solar)} kW</td></tr>
  <tr><td>Verbrauch <span class="rank">inkl. ${fmt(st.loss * 100)} % Verlust</span></td><td>${fmt(st.useT)} kW</td><td>${fmt(st.useS)} kW</td><td>${fmt(st.solar - st.netAllS)} kW</td></tr>
  <tr><td><b>Bilanz</b></td><td>${runTxt(st.netT, st.runT, 1)}</td><td>${runTxt(st.netS, st.runS, 1)}</td><td>${st.netAllS >= 0 ? `<span class="g">+${fmt(st.netAllS)} kW</span>` : `<span class="r">${fmt(st.netAllS)} kW</span>`}</td></tr></tbody></table>
  <div class="iss ${st.stable ? 'info' : 'warn'}" style="margin-top:6px">${st.stable ? '<span class="g">✔ Komplett stabil:</span> Alle Module können dauerhaft laufen, auch im Stand ohne Schub. Die Batterie wird nie leer.' : `⚖️ Nicht dauerhaft stabil mit allen Modulen an: ${[st.netAllS < 0 ? `im Stand fehlen ${fmt(-st.netAllS)} kW` : '', st.netAllT < 0 ? `unter Schub fehlen ${fmt(-st.netAllT)} kW` : '', st.harAll > st.harCap + 1e-9 ? `Kabelbaum bräuchte ${fmt(st.harAll)} kW` : ''].filter(Boolean).join(', ')}.${st.needSolar ? (st.needSolar <= st.freeMid ? ` Lösung: ${st.needSolar} ${st.needSolar === 1 ? 'Solarzelle' : 'Solarzellen'} in freie Mid-Slots (je ${fmt(st.solarPer)} kW), Verbraucher abschalten oder „⚖️ Komplett stabil“ beim Optimierer wählen.` : ` Mehr Solarzellen passen nicht (${st.freeMid ? 'nur ' + st.freeMid + ' Mid-Slot frei' : 'kein Mid-Slot frei'}, je Zelle ${fmt(st.solarPer)} kW). Lösung: Verbraucher abschalten oder kleinere Module (z. B. Laser II → Laser I).${st.solarPer < 60 ? ` Hinweis: ${fmt(st.solarPer)} kW je Zelle ist sehr wenig – prüfe den Sonnenabstand oder trage den Wert aus dem Spiel ein.` : ''}`) : ' Lösung: Verbraucher abschalten, größeren Kabelbaum/Energieverstärker oder „⚖️ Komplett stabil“ beim Optimierer wählen.'}`}</div>
  <div class="sub">Bilanz wie im Spiel: Dynamo × Schub + Solar − (Grundlast + laufende Verbraucher) × (1 + Kabelbaum-Verlust). Dynamo linear zum Schub ist im Spiel bestätigt (50 % Schub = 90 von 180 kW). Im Stand liefert nur die Solarzelle: 120 kW × (1 AU ÷ Abstand)^0,45 (Spieldaten), oder dein im Spiel abgelesener Wert. Überschuss lädt die Batterie, ein Defizit leert sie (Laufzeit = Kapazität ÷ fehlende Leistung, Batterie ${fmt(st.bat)} kWh). Abbaugebiet setzt den Sonnenabstand auf die Mitte des Gebiets.</div></div>
  <div class="card kpis">${[['Fracht', fmt(st.cargo) + ' m³'], ['Tempo', fmt(st.speed) + ' m/s' + (st.speedAB > st.speed ? ` <span class="rank">(${fmt(st.speedAB)} mit Nachbrenner)</span>` : '')], ['Warp', fmt(st.warp) + ' AU/s'], ['Beschleunigung', fmt(st.acc) + ' m/s²'], ['Schild', fmt(st.shield)], ['Panzerung', fmt(st.armor)], ['Rumpf', fmt(st.hull)], ['Aushalten (Ø EHP)', fmt(Math.round(st.ehp))], ['Schaden', fmt(st.dps) + ' DPS'], ['Abbau dauerhaft', st.mine ? fmt(Math.round(st.mineAvg * 10) / 10) + ' m³/Min' + (st.duty < 1 - 1e-9 ? ` <span class="r">nur ${fmt(Math.round(st.duty * 100))} % Laserzeit</span><br><span class="rank">${fmt(Math.round(st.mine * 10) / 10)} m³/Min solange die Batterie reicht (${fmtT(st.mineRunMin * 60)})</span>` : ' <span class="g">stabil</span>') + (st.lst ? ` <span class="rank">Stufe ${st.lst} · ${esc(st.lens)}</span>` : '') : '–'], ['Frachtraum voll in', st.mine ? fmtT(st.fillMin * 60) + (st.duty < 1 - 1e-9 ? ` <span class="rank">mit voller Batterie, danach ${fmtT(st.fillCont * 60)} je Ladung</span>` : '') : '–']].map(([l, v]) => `<div><span class="rank">${l}</span><br><b>${v}</b></div>`).join('')}</div>
  ${warpCard(h, s, st)}
  ${st.issues.length ? `<div class="card">${st.issues.map(([t, m]) => `<div class="iss ${t}">${t === 'err' ? '✖' : t === 'warn' ? '⚠' : 'ℹ'} ${esc(m)}</div>`).join('')}</div>` : ''}`;
  /* Kosten */
  const all = shopRows(h, f, s), rows = all.filter(x => x.q > 0), sb = rows.reduce((a, x) => a + (x.buy || 0) * x.q, 0), smin = rows.reduce((a, x) => a + Math.min(x.buy ?? Infinity, x.build ?? Infinity) * x.q, 0);
  const changed = Object.keys(s.shopQty[h.id] || {}).length, others = MODS.filter(m => !all.some(x => x.n === m.n));
  o += `<div class="card"><b>💰 Kosten der Module</b> <span class="rank">Anzahl frei wählbar: so viele kaufen oder herstellen, wie du willst</span><table class="mini"><tbody><tr><th>Anzahl</th><th>Modul</th><th>Kauf</th><th>Selbstbau</th></tr>${all.map(x => `<tr${x.q > 0 ? '' : ' style="opacity:.5"'}><td><input data-shset="qty" data-id="${esc(x.n)}" type="number" min="0" step="1" inputmode="numeric" style="width:70px" value="${x.q}"> <span class="rank">${x.fitQ ? 'im Fitting ' + x.fitQ : 'zusätzlich'}</span></td><td>${esc(x.n)}</td><td>${x.buy == null ? '–' : money(x.buy * x.q)}</td><td>${x.build == null ? '<span class="u">kein Rezept</span>' : `<span class="${x.buy != null && x.build < x.buy ? 'g' : ''}">${money(x.build * x.q)}</span>`}</td></tr>`).join('')}</tbody></table>
  <div class="row"><label>Weiteres Modul dazunehmen<select data-shset="qtyAdd"><option value="">Modul wählen…</option>${others.map(m => `<option value="${esc(m.n)}">${esc(m.n)}</option>`).join('')}</select></label>${changed ? '<button class="lnk" data-act="shQtyReset">Anzahl wie im Fitting</button>' : ''}</div>
  <div class="sub">Alles kaufen: <b>${money(sb)}</b> · günstigste Mischung: <b>${money(smin === Infinity ? sb : smin)}</b> · Schiff: ${money(h.price)}. Preise laut „Markt &amp; Preise“ (beste Station), sonst Wiki-Grundpreis. Die Einkaufs- & Bauliste rechnet mit diesen Anzahlen alle Zutaten zusammen.</div>
  <button class="b" data-act="shList">Einkaufs- & Bauliste berechnen</button></div>${ui.sh.list ? shopList(rows) : ''}</div></div>`;
  o += `<details class="card"><summary><b>🧾 Pre-Flight-Checkliste</b></summary>${PREFLIGHT.map(([i, t, d]) => `<div style="padding:4px 0"><label class="chk"><input type="checkbox">${i} <b>${t}</b></label><div class="rank">${d}</div></div>`).join('')}</details>`;
  /* Modul-Datenbank */
  const q = ui.sh.q.toLowerCase(), ml = MODS.filter(m => (!ui.sh.slot || m.slot === ui.sh.slot) && (!q || (m.n + ' ' + modTxt(m)).toLowerCase().includes(q)));
  o += `<details class="card"${ui.sh.q || ui.sh.slot || ui.sh.db ? ' open' : ''}><summary><b>📚 Modul-Datenbank</b> <span class="rank">${MODS.length} Module, durchsuchbar</span></summary><div class="row"><input data-shq type="search" placeholder="Modul suchen…" value="${esc(ui.sh.q)}" style="flex:1;min-width:180px"><select data-shset="slot"><option value="">Alle Slots</option>${[...SLOTS, ['drive', 'Antrieb'], ['jump', 'Sprung'], ['har', 'Kabelbaum']].map(([k, l]) => `<option value="${k}"${ui.sh.slot === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="tw" id="sh-db"><table><thead><tr><th>Modul</th><th>Slot</th><th>CPU</th><th>Netz</th><th>Strom</th><th>Wirkung</th><th>Grundpreis</th></tr></thead><tbody>${ml.map(m => `<tr><td><b>${esc(m.n)}</b>${m.tier === 2 ? ' <span class="rank">II</span>' : ''}</td><td>${esc(({hi:'High', mid:'Mid', lo:'Low', drive:'Antrieb', har:'Kabelbaum ' + m.size})[m.slot])}</td><td>${m.cpu}</td><td>${m.net}</td><td>${kw(m)}</td><td style="white-space:normal;min-width:260px">${esc(modTxt(m))}</td><td>${REF[m.n] ? money(REF[m.n]) : '–'}</td></tr>`).join('')}</tbody></table></div>
  <div class="sub">Quelle: Spieldaten ${esc(GAME_VER)} (vorher Fan-Wiki-Modulvergleich). Gleiche Boni werden voll addiert (wie im Bordbuch; im Spiel bestätigt für 3× Frachtraumerweiterung II: GX3 3.000 → 7.500 m³); laut Wiki wirken mehrere gleiche Boni im Spiel schwächer, die Werte sind dann Obergrenzen. Resistenzen max. 75 % (Annahme).</div></details>`;
  return o;
}
/* Warum kein gültiges Fitting? Präferenzen einzeln weglassen und sagen, welche blockiert */
function shFail(h, s, env) {
  const per = solarPer(env), on = Object.keys(s.prefs).filter(k => s.prefs[k]), lab = k => PREFS.find(p => p[0] === k)[1];
  if (s.role === 'bergbau' && !h.hi) return `<span class="r">Die ${esc(h.id)} hat keine High-Slots und kann keinen Bergbaulaser tragen.</span> Anderes Schiff wählen.`;
  if (s.role === 'kampf' && !h.hi) return `<span class="r">Die ${esc(h.id)} hat keine High-Slots für Waffen.</span> Anderes Schiff wählen.`;
  const block = on.filter(k => optimize(h, s.role, {...s.prefs, [k]: false}, env).ok);
  const solarHint = (s.prefs.stable || s.prefs.autark || s.role === 'allround') && per < 120 ? ` Eine Solarzelle liefert hier nur ${fmt(per)} kW${s.solarKw ? ' (dein Spielwert)' : ` (berechnet für ${fmt(s.au)} AU)`}, bei ${h.mid} Mid-Slots also höchstens ${fmt(per * h.mid)} kW im Stand – ein Bergbaulaser I braucht allein 90 kW.` : '';
  let mineHint = '';
  if (s.role === 'bergbau' && !block.length) {
    const b = optimize(h, 'bergbau', {t1: s.prefs.t1}, env).stats;
    if (b.mine > 0 && b.runS / 60 < b.fillMin) mineHint = ` Beim Abbau im Stand ist die Batterie nach ${fmtT(b.runS)} leer, der Frachtraum (${fmt(b.cargo)} m³) aber erst nach ${fmtT(b.fillMin * 60)} voll. Zwischendurch Schub geben (der Dynamo lädt nach), näher an die Sonne oder den Solarwert aus dem Spiel eintragen.`;
  }
  return `<span class="r">Kein gültiges Fitting für die ${esc(h.id)} mit diesen Vorgaben</span> (das Fitting unten bleibt unverändert).${block.length ? ` Es klappt ohne: ${block.map(lab).join(' oder ')}.` : ' Präferenzen lockern oder anderes Schiff wählen.'}${solarHint}${mineHint}`;
}
/* Optimierung ausführen und ins Fitting übernehmen */
function shOptimize() {
  const {h, s, env} = curFit();
  if (!s.role) { ui.sh.msg = 'Bitte zuerst eine Rolle wählen.'; return; }
  const t0 = Date.now(), r = optimize(h, s.role, {...s.prefs, jump: curFit().f.jump}, env);
  if (!r.ok) { ui.sh.msg = shFail(h, s, env); return; }
  state.fits[h.id] = r.fit; s.auto = true;
  const st = r.stats, key = s.role === 'fracht' ? fmt(st.cargo) + ' m³ Fracht' : s.role === 'bergbau' ? fmt(Math.round(st.mineAvg * 10) / 10) + ' m³/Min Dauerabbau' + (st.duty < 1 - 1e-9 ? ` (${fmt(Math.round(st.duty * 100))} % Laserzeit)` : ', stabil') : s.role === 'kampf' ? fmt(st.dps) + ' DPS, ' + fmt(Math.round(st.ehp)) + ' EHP' : 'ausgewogen, autark';
  ui.sh.msg = `✔ Optimiert: <b>${key}</b> · Tempo ${fmt(st.speed)} m/s · ${fmt(r.evals)} Varianten geprüft in ${Date.now() - t0} ms.`;
}
function shipClick(a, t) {
  const {h, f, s} = curFit();
  if (a === 'shShip') { s.id = t.dataset.id; ui.sh.msg = ''; ui.sh.list = false; if (s.auto && s.role) shOptimize(); }
  else if (a === 'shRole') { s.role = t.dataset.id; shOptimize(); }
  else if (a === 'shPref') { s.prefs[t.dataset.id] = !s.prefs[t.dataset.id]; if (s.auto && s.role) shOptimize(); }
  else if (a === 'shOpt') shOptimize();
  else if (a === 'shUpg') { const u = upgOf(s.upg[h.id]); u[t.dataset.id] = +t.dataset.lv; if (UPG.lines.some(l => u[l.id])) s.upg[h.id] = u; else delete s.upg[h.id]; if (s.auto && s.role) shOptimize(); }
  else if (a === 'shLens') { s.lens = lensOf(t.dataset.id); }
  else if (a === 'shStd') { state.fits[h.id] = stdFit(h); s.auto = false; ui.sh.msg = ''; }
  else if (a === 'shClear') { state.fits[h.id] = {...emptyFit(h), drive:f.drive, jump:f.jump, harness:f.harness}; s.auto = false; ui.sh.msg = ''; }
  else if (a === 'shList') ui.sh.list = !ui.sh.list;
  else if (a === 'shMode') { s.shopMode = t.dataset.id; s.shopOv = {}; }
  else if (a === 'shOv') { if (t.dataset.to) s.shopOv[t.dataset.id] = t.dataset.to; else delete s.shopOv[t.dataset.id]; }
  else if (a === 'shOvReset') s.shopOv = {};
  else if (a === 'shQtyReset') delete s.shopQty[h.id];
  else if (a === 'shDoneReset') delete s.shopDone[h.id];
  else if (a === 'shDoneTog') { ui.sh.doneOpen = !t.closest('details').open; return; }
  else if (a === 'shCopy') { const txt = shopText(shopRows(h, f, s).filter(x => x.q > 0)); try { navigator.clipboard.writeText(txt).then(() => toast('Einkaufsliste kopiert'), () => toast('Kopieren nicht möglich')); } catch (e) { toast('Kopieren nicht möglich'); } return; }
  else if (a === 'shMake') { ui.target = t.dataset.id; ui.tab = 'make'; try { localStorage.setItem('sg_tab2', ui.tab); } catch (e) {} }
  save(); render();
  if (a === 'shList' && ui.sh.list) { const el = document.getElementById('sh-list'); if (el) el.scrollIntoView({block:'nearest', behavior:'smooth'}); }
  if (a === 'shMake') window.scrollTo(0, 0);
}
function shipChange(t) {
  const d = t.dataset, {h, f, s} = curFit();
  if (d.shslot) {
    const [k, i] = d.shslot.split('|'), v = t.value || null;
    if (k === 'drive') f.drive = v; else if (k === 'jump') f.jump = v; else if (k === 'har') f.harness = v || harOf(h); else f[k][+i] = v;
    delete f.off[k === 'drive' || k === 'har' || k === 'jump' ? k : k + i]; s.auto = false; ui.sh.msg = '';
  } else if (d.shrun) { if (t.checked) delete f.off[d.shrun]; else f.off[d.shrun] = true; s.auto = false; }
  else if (d.shset === 'belt') { const v = parseFloat(t.value); if (v > 0) { s.au = v; s.solarKw = null; if (s.auto && s.role) shOptimize(); } }
  else if (d.shset === 'au') { const v = parseNum(t.value); if (v > 0) s.au = v; if (s.auto && s.role) shOptimize(); }
  else if (d.shset === 'thr') { s.thr = Math.min(100, Math.max(0, +t.value || 0)) / 100; if (s.auto && s.role) shOptimize(); }
  else if (d.shset === 'wAU') { const v = parseNum(t.value); s.wAU = v > 0 ? v : 5; }
  else if (d.shset === 'solarKw') { const v = parseNum(t.value); s.solarKw = v > 0 ? v : null; if (s.auto && s.role) shOptimize(); }
  else if (d.shset === 'slot') ui.sh.slot = t.value;
  else if (d.shdone) { const dn = s.shopDone[h.id] = s.shopDone[h.id] || {}; if (t.checked) dn[d.shdone] = +d.q; else delete dn[d.shdone]; if (!Object.keys(dn).length) delete s.shopDone[h.id]; }
  else if (d.shset === 'qty' || d.shset === 'qtyAdd') {
    const n = d.shset === 'qty' ? d.id : t.value, v = d.shset === 'qty' ? Math.max(0, Math.floor(parseNum(t.value) || 0)) : 1;
    if (n) { const qm = s.shopQty[h.id] = s.shopQty[h.id] || {}, fq = fitCost(f).find(x => x.n === n)?.q; if ((fq ?? 0) === v) delete qm[n]; else qm[n] = v; if (!Object.keys(qm).length) delete s.shopQty[h.id]; }
  }
  save(); render();
}
/* Modulsuche ohne Fokusverlust */
document.addEventListener('input', e => {
  if (e.target.dataset.shq === undefined) return;
  ui.sh.q = e.target.value; ui.sh.db = true;
  const p = document.getElementById('p-ship'); p.innerHTML = renderShip();
  const i = p.querySelector('[data-shq]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
});

/* Handel: Frachtraum des aktuellen Fittings als Preset */
function fitCargoOpt() { const {h, f, env} = curFit(), c = Math.round(fitStats(h, f, env).cargo); return `<option value="${c}">Mein Fitting: ${esc(h.id)} (${fmt(c)} m³)</option>`; }
