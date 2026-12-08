/* Tab Verkaufswert: Inventar-Screenshot einfügen, Gesamterlös je Station und bester Verkaufsort */
"use strict";
ui.valBusy = false; ui.valMsg = ''; ui.valNote = {};
/* Bewertung des Bestands inv = {Ware: Menge}.
   Je Station: Erlös mit Mengenabschlag (sellRev) ab Verkaufspreis 1. Stück (eigener Eintrag, sonst Schätzung).
   best = Station mit dem höchsten Gesamterlös (alles an einem Ort), mix = jede Ware an ihrer besten Station. */
function valueInv(inv) {
  const goods = Object.keys(inv || {}).filter(g => inv[g] > 0 && G(g)).sort((a, b) => G(a).name.localeCompare(G(b).name, 'de'));
  const sts = state.stations.map(s => ({id: s.id, name: s.name, total: 0, est: 0, missing: 0}));
  const items = goods.map(g => {
    const q = inv[g], per = {};
    for (const s of sts) {
      const own = state.prices[g + '|' + s.id], ownOk = !!own && num(own.sell) && own.sell > 0;
      const p0 = price(g, s.id, 'sell'), r = sellRev(g, p0, q);
      per[s.id] = {p0, est: !ownOk, rev: r.rev, avg: r.avg, sold: r.sold};
      if (r.rev == null) s.missing++; else { s.total += r.rev; if (!ownOk) s.est += r.rev; }
    }
    const bs = sts.filter(s => per[s.id].rev != null).sort((a, b) => per[b.id].rev - per[a.id].rev)[0];
    return {g, q, per, best: bs ? bs.id : null, bestRev: bs ? per[bs.id].rev : null, split: valSplit(g, q, per, bs)};
  });
  const best = [...sts].sort((a, b) => b.total - a.total)[0] || null;
  const mix = items.reduce((t, x) => t + x.split.rev, 0);
  return {items, stations: sts, best: best && best.total > 0 ? best : null, mix};
}
/* Menge auf die Stationen verteilen: jeder Markt hat sein eigenes Lager, also stückweise (40 Portionen) dorthin,
   wo die nächste Portion am meisten bringt. Liefert {rev, at: {Station: Menge}} */
function valSplit(g, q, per, bs) {
  const ids = Object.keys(per).filter(id => per[id].rev != null), at = {}, done = {};
  ids.forEach(id => { at[id] = 0; done[id] = 0; });
  let rev = 0, left = q;
  const c = Math.max(1, Math.ceil(q / 40));
  while (left > 0 && ids.length) {
    const k = Math.min(c, left);
    let bi = null, bg = 0;
    for (const id of ids) { const gn = sellRev(g, per[id].p0, at[id] + k).rev - done[id]; if (gn > bg + 1e-9) { bg = gn; bi = id; } }
    if (!bi) break;
    at[bi] += k; done[bi] += bg; rev += bg; left -= k;
  }
  for (const id of Object.keys(at)) if (!at[id]) delete at[id];
  /* Lohnt das Aufteilen kaum (< 2 % mehr), alles an der besten Station verkaufen: eine Reise weniger */
  if (bs && rev < per[bs.id].rev * 1.02) return {rev: per[bs.id].rev, at: {[bs.id]: q}, left: q - per[bs.id].sold};
  return {rev, at, left};
}
async function runValOcr(blob) {
  ui.invLog = []; ui.valBusy = true; ui.valMsg = ''; render();
  try {
    const {rows} = await invOcrRead(blob, 'val-status');
    ui.valBusy = false;
    const ok = rows.filter(r => r.qty > 0), bad = rows.filter(r => !(r.qty > 0));
    if (ok.length) {
      state.val = {}; ui.valNote = {};
      ok.forEach(r => { state.val[r.good] = (state.val[r.good] || 0) + r.qty; if (r.note) ui.valNote[r.good] = r.note; });
      ui.valMsg = bad.length ? 'Menge nicht lesbar bei: ' + bad.map(r => G(r.good)?.name || r.good).join(', ') + ' – bitte unten eintragen.' : '';
      save(); render(); toast(ok.length + ' Positionen erkannt');
    } else { ui.valMsg = 'Keine Items erkannt – bitte unten von Hand eintragen.'; render(); toast(ui.valMsg); }
  } catch (e) {
    invLog('FEHLER: ' + (e && e.message || e));
    ui.valBusy = false; render();
    toast('Texterkennung nicht möglich (' + (e && e.message || e) + '). Datei lokal im Browser öffnen.');
  }
}
function valEdit(t) {
  const g = t.dataset.val, q = Math.max(0, Math.round(parseNum(t.value) || 0));
  if (q) state.val[g] = q; else delete state.val[g];
  delete ui.valNote[g]; save();
}
function valAdd() {
  const g = document.getElementById('val-add-good').value, q = Math.round(parseNum(document.getElementById('val-add-qty').value) || 0);
  if (!g || q <= 0) return toast('Bitte Ware und Menge angeben.');
  state.val[g] = (state.val[g] || 0) + q; save(); render();
}
function renderVal() {
  if (ui.tab !== 'val') return '';
  state.val = state.val || {};
  const gs = [...state.goods].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  let h = `<div class="card" id="val-zone" tabindex="0" style="border-style:dashed;text-align:center;cursor:pointer">📋 Inventar-Screenshot hier mit Strg + V einfügen<br><span class="rank">Erst hier klicken, dann Strg + V. Waren und Mengen werden gelesen und sofort mit dem Verkaufspreis bewertet. Die Texterkennung braucht Internet.</span></div>`;
  if (ui.valBusy) h += `<div class="card" id="val-status">Screenshot wird ausgelesen…</div>`;
  if (ui.valMsg) h += `<div class="hint">${esc(ui.valMsg)}</div>`;
  const ids = Object.keys(state.val).filter(g => G(g)).sort((a, b) => G(a).name.localeCompare(G(b).name, 'de'));
  h += `<h2>Inventar</h2>` + (ids.length ? `<div class="tw"><table style="min-width:420px"><thead><tr><th>Ware</th><th>Menge</th><th></th></tr></thead><tbody>${ids.map(g => `<tr><td>${esc(G(g).name)}${ui.valNote[g] ? ` <span class="u">(${esc(ui.valNote[g])})</span>` : ''}</td><td><input inputmode="numeric" style="width:110px" data-val="${esc(g)}" value="${state.val[g]}"></td><td><button class="d" data-act="valDel" data-id="${esc(g)}">×</button></td></tr>`).join('')}</tbody></table></div><div class="row"><button class="d" data-act="valClear">Inventar leeren</button></div>` : `<div class="hint">Noch nichts eingefügt. Screenshot einfügen oder Waren unten von Hand eintragen.</div>`);
  h += `<div class="card"><div class="row"><label>Ware hinzufügen<select id="val-add-good">${opts(gs, '')}</select></label><label>Menge<input id="val-add-qty" inputmode="numeric" style="width:110px"></label><button class="b" data-act="valAdd">Hinzufügen</button></div></div>`;
  return h + `<div id="val-results">${valResults()}</div>`;
}
/* Verkaufen in Portionen: Verlust-Grenze für das letzte Stück einer Portion */
const LOSS_OPTS = [[0.05, '5 %'], [0.1, '10 %'], [0.15, '15 %'], [0.2, '20 %'], [0.3, '30 %'], [0.5, '50 %'], [1, 'egal – alles auf einmal']];
const LOSS_DEF = 0.1;
const sellLoss = () => { const v = state.settings && state.settings.sellLoss; return LOSS_OPTS.some(([x]) => x === v) ? v : LOSS_DEF; };
/* Plan für eine Ware: Portionsgröße n, Anzahl Portionen, Erlös mit Erholung dazwischen vs. alles auf einmal */
function batchPlan(g, p0, q, loss) {
  const b = sellBatch(g, p0, loss), n = Math.max(1, Math.floor(b.n)), full = Math.floor(q / n), rest = q - full * n;
  const rev = full * sellRev(g, p0, n).rev + sellRev(g, p0, rest).rev, once = sellRev(g, p0, q);
  return {n: Math.min(n, q), runs: Math.ceil(q / n), avg: sellRev(g, p0, Math.min(n, q)).avg, last: sellRev(g, p0, Math.min(n, q)).last, rev, once: once.rev, onceLeft: q - once.sold, wait: Math.ceil(n / 20)};
}
function sellTips(V) {
  const L = sellLoss(), sn = id => esc(state.stations.find(s => s.id === id)?.name || id);
  let h = `<h2>So verkaufst du am besten</h2><div class="card"><div class="row"><label>Wie viel darf das letzte Stück einer Portion unter dem Normalpreis liegen?<select id="val-loss">${LOSS_OPTS.map(([v, l]) => `<option value="${v}"${v === L ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <ul class="sub" style="margin:8px 0 0 18px;padding:0">
  <li><b>Nicht einzeln klicken:</b> Der Preis hängt nur davon ab, wie voll das Lager ist. 10 Einzelverkäufe bringen genau dasselbe wie 10 Stück auf einmal. Stell gleich die Menge aus der Tabelle ein.</li>
  <li><b>In Portionen verkaufen:</b> Portion verkaufen, dann warten, bis die Spalte „Bestand“ im Markt wieder auf dem Normalwert ist. Das Lager erholt sich in Schritten, im Spiel etwa jede Minute (bei Läufen 20 Stück je Schritt). Die Wartezeit unten ist eine Faustregel daraus.</li>
  <li><b>Abwechseln:</b> Jede Ware hat ihr eigenes Lager. Während eine Ware sich erholt, verkaufst du die nächste.</li>
  <li><b>Große Mengen verteilen:</b> Jede Station hat ihr eigenes Lager (Spalte „Aufgeteilt“ weiter oben).</li>
  <li>Je kleiner die Verlust-Grenze, desto mehr bekommst du je Stück, aber desto öfter musst du warten.</li></ul></div>`;
  const rows = V.items.filter(x => x.best && x.per[x.best].p0 > 0).map(x => ({x, p0: x.per[x.best].p0, P: batchPlan(x.g, x.per[x.best].p0, x.q, L)}));
  if (!rows.length) return h;
  const tot = rows.reduce((t, r) => t + r.P.rev, 0), once = rows.reduce((t, r) => t + r.P.once, 0);
  h += `<div class="tw"><table style="min-width:760px"><thead><tr><th>Ware</th><th>Menge</th><th>Station</th><th>Stück je Portion</th><th>Portionen</th><th>Ø-Preis / letztes Stück</th><th>Warten je Portion</th><th>Erlös in Portionen</th><th>Alles auf einmal</th></tr></thead><tbody>${rows.map(({x, p0, P}) => `<tr><td>${esc(G(x.g)?.name || x.g)}</td><td>${fmt(x.q)}</td><td>${sn(x.best)}</td><td><b>${fmt(P.n)}</b></td><td>${fmt(P.runs)}</td><td>${money(Math.round(P.avg))} / ${money(Math.round(P.last))}<br><span class="rank">Normal ${money(Math.round(p0))}</span></td><td>${P.runs > 1 ? '≈ ' + fmt(P.wait) + ' min' : '–'}</td><td><b>${money(Math.round(P.rev))}</b></td><td>${money(Math.round(P.once))}${P.onceLeft > 0.5 ? `<br><span class="u">${fmt(Math.round(P.onceLeft))} nimmt der Markt nicht</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
  <div class="sub">Mit Portionen und Warten: <b>${money(Math.round(tot))}</b> statt ${money(Math.round(once))} auf einmal (${once > 0 ? '+' + fmt(Math.round((tot / once - 1) * 100)) + ' %' : ''}). Gerechnet an der besten Station je Ware, mit voller Erholung zwischen den Portionen. Normalbestand je Ware: gemessen oder ${fmt(state.settings.nstockDef > 0 ? state.settings.nstockDef : NSTOCK_DEF)} Stück (einstellbar im Tab „Preise“).</div>`;
  return h;
}
function valResults() {
  const V = valueInv(state.val || {});
  if (!V.items.length) return '';
  const nm = g => esc(G(g)?.name || g), sp = sellPct();
  const cell = (l, v, b) => `<div>${l}<br>${b ? '<b>' + v + '</b>' : v}</div>`;
  const B = V.best, estShare = B && B.total ? B.est / B.total : 0;
  let h = `<h2>Verkaufswert</h2><div class="card" style="border:2px solid var(--ac)"><div class="row" style="gap:28px">`
    + (B ? cell('Alles verkaufen bei <b>' + esc(B.name) + '</b> (beste Station)', money(Math.round(B.total)), 1) : cell('Verkaufswert', '<span class="u">keine Preise</span>'))
    + cell('Aufgeteilt auf alle Stationen', money(Math.round(V.mix)))
    + cell('Positionen / Stück', fmt(V.items.length) + ' / ' + fmt(V.items.reduce((t, x) => t + x.q, 0)))
    + `</div><div class="sub">${estShare > 0.001 ? `≈ ${fmt(Math.round(estShare * 100))} % davon beruhen auf geschätzten Preisen (${fmt(sp.pct)} % vom Wiki-Grundpreis, ${esc(sp.src)}). ` : 'Alle Preise sind eigene Einträge. '}Mengenabschlag beim Verkauf großer Mengen ist eingerechnet${qtyOn() ? '' : ' (zurzeit ausgeschaltet)'}.</div></div>`;
  /* Stationen im Vergleich */
  const sts = [...V.stations].sort((a, b) => b.total - a.total);
  h += `<div class="tw"><table style="min-width:420px"><thead><tr><th>Station</th><th>Erlös gesamt</th><th>davon geschätzt</th></tr></thead><tbody>${sts.map(s => `<tr><td>${esc(s.name)}${B && s.id === B.id ? ' ⭐' : ''}</td><td><b>${money(Math.round(s.total))}</b>${s.missing ? ` <span class="u">(${s.missing} ohne Preis)</span>` : ''}</td><td>${s.est > 0 ? '≈ ' + money(Math.round(s.est)) : '–'}</td></tr>`).join('')}</tbody></table></div>`;
  /* Je Ware */
  const sn = id => esc(state.stations.find(s => s.id === id)?.name || id);
  h += `<h2>Je Ware</h2><div class="tw"><table style="min-width:760px"><thead><tr><th>Ware</th><th>Menge</th><th>Beste Station</th><th>Aufgeteilt</th>${sts.map(s => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${V.items.map(x => `<tr><td>${nm(x.g)}</td><td>${fmt(x.q)}</td><td>${x.best ? `<b>${sn(x.best)}</b><br><span class="rank">${x.per[x.best].est ? '≈ ' : ''}${money(Math.round(x.bestRev))}</span>` : '–'}</td><td>${Object.keys(x.split.at).length ? `${Object.entries(x.split.at).map(([id, n]) => fmt(n) + '× ' + sn(id)).join('<br>')}<br><span class="rank">${money(Math.round(x.split.rev))}</span>` : '–'}</td>${sts.map(s => { const p = x.per[s.id]; return `<td${x.best === s.id ? ' style="font-weight:600"' : ''}>${p.rev == null ? '<span class="u">kein Preis</span>' : `${p.est ? '≈ ' : ''}${money(Math.round(p.rev))}<br><span class="rank">${p.est ? '≈ ' : ''}${fmt(Math.round(p.p0 * 10) / 10)} → Ø ${fmt(Math.round(p.avg * 10) / 10)}${p.sold < x.q ? ' · ' + fmt(Math.round(x.q - p.sold)) + ' unverkauft' : ''}</span>`}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><div class="sub">≈ = geschätzter Preis (kein eigener Verkaufspreis eingetragen). Zahl unter dem Erlös: Verkaufspreis 1. Stück → Ø Preis über die Menge. „Aufgeteilt“: jede Station hat ihr eigenes Lager, große Mengen bringen verteilt mehr (nur wenn es mindestens 2 % mehr bringt; Reisezeit nicht eingerechnet). Eigene Preise trägst du unter „Preise“ ein, dann wird die Bewertung genauer.</div>`;
  return h + sellTips(V);
}
document.addEventListener('change', e => {
  if (!e.target || e.target.id !== 'val-loss') return;
  state.settings.sellLoss = parseFloat(e.target.value); save();
  const el = document.getElementById('val-results'); if (el) el.innerHTML = valResults();
});
/* Mengen live ändern, ohne den Fokus zu verlieren */
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.dataset || t.dataset.val === undefined) return;
  valEdit(t); const el = document.getElementById('val-results'); if (el) el.innerHTML = valResults();
});
