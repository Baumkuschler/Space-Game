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
  const tot = ids.reduce((t, g) => t + state.val[g], 0), open = !ids.length || ui.open?.valinv;
  h += `<details class="fold" data-fold="valinv"${open ? ' open' : ''}><summary><h2>Inventar <span class="rank">${ids.length ? fmt(ids.length) + ' Waren, ' + fmt(tot) + ' Stück · aufklappen zum Prüfen oder Ändern' : ''}</span></h2></summary>` + (`<h2>Inventar</h2>` + (ids.length ? `<div class="tw"><table style="min-width:420px"><thead><tr><th>Ware</th><th>Menge</th><th></th></tr></thead><tbody>${ids.map(g => `<tr><td>${esc(G(g).name)}${ui.valNote[g] ? ` <span class="u">(${esc(ui.valNote[g])})</span>` : ''}</td><td><input inputmode="numeric" style="width:110px" data-val="${esc(g)}" value="${state.val[g]}"></td><td><button class="d" data-act="valDel" data-id="${esc(g)}">×</button></td></tr>`).join('')}</tbody></table></div><div class="row"><button class="d" data-act="valClear">Inventar leeren</button></div>` : `<div class="hint">Noch nichts eingefügt. Screenshot einfügen oder Waren unten von Hand eintragen.</div>`)).replace('<h2>Inventar</h2>', '') + `<div class="card"><div class="row"><label>Ware hinzufügen<select id="val-add-good">${opts(gs, '')}</select></label><label>Menge<input id="val-add-qty" inputmode="numeric" style="width:110px"></label><button class="b" data-act="valAdd">Hinzufügen</button></div></div>` + `</details>`;
  return h + `<div id="val-results">${valResults()}</div>`;
}
/* Verkaufen in Portionen: Verlust-Grenze für das letzte Stück einer Portion */
const LOSS_OPTS = [[0.05, '5 %'], [0.1, '10 %'], [0.15, '15 %'], [0.2, '20 %'], [0.25, '25 %'], [0.3, '30 %'], [0.4, '40 %'], [0.5, '50 %'], [1, 'egal – alles auf einmal']];
const LOSS_DEF = 0.1;
const sellLoss = () => { const v = state.settings && state.settings.sellLoss; return LOSS_OPTS.some(([x]) => x === v) ? v : LOSS_DEF; };
/* Plan für eine Ware: Portionsgröße n, Anzahl Portionen, Erlös mit Erholung dazwischen vs. alles auf einmal */
function batchPlan(g, p0, q, loss) {
  const b = sellBatch(g, p0, loss), n = Math.max(1, Math.floor(b.n)), full = Math.floor(q / n), rest = q - full * n;
  const rev = full * sellRev(g, p0, n).rev + sellRev(g, p0, rest).rev, once = sellRev(g, p0, q);
  return {n: Math.min(n, q), runs: Math.ceil(q / n), avg: sellRev(g, p0, Math.min(n, q)).avg, last: sellRev(g, p0, Math.min(n, q)).last, rev, once: once.rev, onceLeft: q - once.sold, wait: Math.ceil(n / 20)};
}
/* Alles in einer Station/einem System verkaufen, mit Verlust-Grenze L:
   jetzt = so viele Stück, bis das letzte L unter dem Normalpreis liegt (ohne Warten),
   portionen = alles, in Portionen dieser Größe mit Warten dazwischen, einmal = alles sofort */
function valAt(V, sid, L) {
  const rows = V.items.map(x => {
    const p0 = x.per[sid].p0;
    if (!(p0 > 0)) return {x, p0: null};
    /* aktueller Bestand im Markt (eingetragen), sonst Normalbestand */
    const S = (state.valStock || {})[x.g + '|' + sid], hasS = S >= 0 && S !== nstock(x.g);
    const P = batchPlan(x.g, p0, x.q, L);
    if (!hasS) { const now = sellRev(x.g, p0, P.n); return {x, p0, est: x.per[sid].est, P, S: null, nowN: P.n, nowRev: now.rev, nowAvg: now.avg, nowLast: P.last, rest: x.q - P.n, waitMin: (P.runs - 1) * P.wait}; }
    /* erste Portion ab dem aktuellen Bestand, der Rest nach Erholung in normalen Portionen */
    const n = Math.min(x.q, nowCount(x.g, p0, S, L)), now = sellFrom(x.g, p0, n, S), R = batchPlan(x.g, p0, x.q - n, L), once = sellFrom(x.g, p0, x.q, S);
    const Q = {...P, rev: now.rev + (x.q - n > 0 ? R.rev : 0), runs: (n > 0 ? 1 : 0) + (x.q - n > 0 ? R.runs : 0), once: once.rev, onceLeft: x.q - once.sold, n: P.n};
    return {x, p0, est: x.per[sid].est, P: Q, S, nowN: n, nowRev: now.rev, nowAvg: n ? now.avg : null, nowLast: n ? now.last : null, rest: x.q - n, waitMin: Math.max(0, Q.runs - 1) * P.wait};
  });
  const ok = rows.filter(r => r.p0);
  return {sid, rows, now: ok.reduce((t, r) => t + r.nowRev, 0), nowN: ok.reduce((t, r) => t + r.nowN, 0), rest: ok.reduce((t, r) => t + r.rest, 0),
    batch: ok.reduce((t, r) => t + r.P.rev, 0), once: ok.reduce((t, r) => t + r.P.once, 0), onceLeft: ok.reduce((t, r) => t + r.P.onceLeft, 0),
    wait: Math.max(0, ...ok.map(r => r.waitMin)), missing: rows.length - ok.length, est: ok.some(r => r.est)};
}
function valResults() {
  const V = valueInv(state.val || {});
  if (!V.items.length) return '';
  const L = sellLoss(), pct = L >= 1 ? null : Math.round(L * 100), nm = g => esc(G(g)?.name || g), sp = sellPct();
  const A = state.stations.map(s => ({s, ...valAt(V, s.id, L)})).sort((a, b) => b.batch - a.batch);
  if (!A.some(a => a.s.id === ui.valSt)) ui.valSt = A[0].s.id;
  const sel = A.find(a => a.s.id === ui.valSt), mins = m => m >= 60 ? fmt(Math.round(m / 6) / 10) + ' Std' : fmt(m) + ' Min';
  /* 1. Einstellung */
  let h = `<h2>Verkaufswert</h2><div class="card"><div class="row"><label>Das letzte verkaufte Stück darf höchstens so weit unter dem Normalpreis liegen:<select id="val-loss">${LOSS_OPTS.map(([v, l]) => `<option value="${v}"${v === L ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <div class="sub">Jedes verkaufte Stück füllt das Lager der Station, der Preis fällt mit jedem Stück (im Spiel gemessen). Die Grenze legt fest, wie viele Stück du auf einmal verkaufst. Danach wartest du, bis sich das Lager erholt hat (etwa jede Minute ein Schritt), und verkaufst die nächste Portion. Verglichen wird immer: <b>alles in einem System</b> verkaufen.</div></div>`;
  /* 2. Systeme im Vergleich */
  h += `<h2>Alles in einem System verkaufen</h2><div class="tw"><table class="valsys"><thead><tr><th>System</th><th>Sofort${pct ? ` (bis −${pct} %)` : ''}</th><th>Alles, in Portionen mit Warten</th><th>Alles auf einmal</th></tr></thead><tbody>${A.map((a, i) => `<tr class="${a.s.id === ui.valSt ? 'on' : ''}" data-act="valSt" data-id="${esc(a.s.id)}"><td><b>${esc(a.s.name)}</b>${i === 0 ? ' ⭐' : ''}${a.missing ? `<br><span class="u">${a.missing} ohne Preis</span>` : ''}</td>`
    + `<td><b>${money(Math.round(a.now))}</b><br><span class="rank">${fmt(a.nowN)} Stück verkauft${a.rest ? ', ' + fmt(a.rest) + ' bleiben übrig' : ', alles weg'}</span></td>`
    + `<td><b>${money(Math.round(a.batch))}</b><br><span class="rank">${a.wait ? '≈ ' + mins(a.wait) + ' Warten (Waren abwechseln)' : 'kein Warten nötig'}</span></td>`
    + `<td>${money(Math.round(a.once))}<br><span class="rank">${a.onceLeft > 0.5 ? fmt(Math.round(a.onceLeft)) + ' Stück nimmt der Markt nicht' : 'Ø ' + fmt(Math.round(a.once / Math.max(1, V.items.reduce((t, x) => t + x.q, 0)) )) + ' Cr je Stück'}</span></td></tr>`).join('')}</tbody></table></div>
  <div class="sub">Zeile anklicken für die Details. ${sel.est ? `Ohne eigenen Verkaufspreis gilt ${fmt(sp.pct)} % vom Wiki-Grundpreis, bei allen Stationen gleich. Trag Verkaufspreise im Tab „Preise“ ein, dann unterscheiden sich die Systeme.` : ''}</div>`;
  /* 3. Details je Ware im gewählten System */
  h += `<h2>Details: ${esc(sel.s.name)}</h2><div class="tw"><table class="valdet"><thead><tr><th>Ware</th><th>Menge</th><th>Normalpreis</th><th title="Spalte „Bestand“ im Markt ablesen. Leer = Normalbestand (Markt erholt)">Bestand im Markt jetzt</th><th>Sofort${pct ? ` (bis −${pct} %)` : ''}</th><th>Rest</th><th>In Portionen</th><th>Alles auf einmal</th></tr></thead><tbody>${sel.rows.map(r => !r.p0 ? `<tr><td>${nm(r.x.g)}</td><td>${fmt(r.x.q)}</td><td colspan="6" class="u">kein Preis</td></tr>`
    : `<tr><td><b>${nm(r.x.g)}</b></td><td>${fmt(r.x.q)}</td><td>${r.est ? '≈ ' : ''}${money(Math.round(r.p0))}</td>`
    + `<td><input inputmode="numeric" class="vstock" data-vstock="${esc(r.x.g + '|' + sel.s.id)}" value="${r.S != null ? r.S : ''}" placeholder="${fmt(nstock(r.x.g))}" aria-label="Bestand im Markt jetzt"></td><td><b>${fmt(r.nowN)} Stück</b> → ${money(Math.round(r.nowRev))}<br><span class="rank">${r.nowN ? `Ø ${money(Math.round(r.nowAvg))}, letztes ${money(Math.round(r.nowLast))}` : 'Preis liegt schon unter der Grenze, erst warten'}</span></td>`
    + `<td>${r.rest ? fmt(r.rest) : '–'}</td>`
    + `<td>${r.P.runs > 1 ? `${r.S != null && r.nowN ? fmt(r.nowN) + ' + ' + fmt(r.P.runs - 1) : fmt(r.P.runs)} × ${fmt(r.P.n)} Stück<br><span class="rank">${money(Math.round(r.P.rev))} · ≈ ${mins(r.waitMin)} Warten</span>` : '<span class="rank">eine Portion reicht</span>'}</td>`
    + `<td>${money(Math.round(r.P.once))}<br><span class="rank">Ø ${money(Math.round(r.P.once / Math.max(1, r.x.q - r.P.onceLeft)))}${r.P.onceLeft > 0.5 ? ', ' + fmt(Math.round(r.P.onceLeft)) + ' nimmt der Markt nicht' : ''}</span></td></tr>`).join('')}</tbody></table></div>`;
  h += `<div class="sub"><b>Bestand im Markt jetzt:</b> Spalte „Bestand“ im Markt ablesen und eintragen. Leer = Normalbestand (Markt erholt). Hat vorher jemand verkauft, ist der Bestand höher und der Preis schon gefallen. Beispiel: Läufe bei Bestand 40 statt 30 bringen für 19 Stück 19.121 Cr statt 21.325 Cr (im Spiel gemessen: 19.113 Cr).</div>`;
  h += `<details class="fold"${ui.open?.valwhy ? ' open' : ''} data-fold="valwhy"><summary><h2>Warum ist der Ø-Preis so niedrig?</h2></summary><div class="card sub" style="margin-top:0">
  Der Preis hängt nur davon ab, wie voll das Lager der Station ist: Preis = Normalpreis × √((Normalbestand + 3) ÷ (Bestand + 3)). Kleine Lager fallen schnell. Läufe haben einen Normalbestand von nur 30 Stück: Nach 10 verkauften fällt der Preis von 1.258 auf 1.102 Cr, nach 30 auf 910 Cr. Im Spiel gemessen: 170 Läufe auf einmal bringen 123.197 Cr, also Ø 725 Cr je Stück. Das passt auf 1 Cr genau zur Formel. Darum lohnt es sich, in Portionen zu verkaufen und zwischendurch zu warten.
  Einzeln klicken bringt nichts: 10 Einzelverkäufe ergeben dasselbe wie 10 Stück auf einmal. Normalbestand je Ware: gemessen oder ${fmt(state.settings.nstockDef > 0 ? state.settings.nstockDef : NSTOCK_DEF)} Stück (einstellbar im Tab „Preise“).</div></details>`;
  return h;
}
document.addEventListener('change', e => {
  const d = e.target && e.target.dataset;
  if (d && d.vstock !== undefined) {
    const v = parseNum(e.target.value); state.valStock = state.valStock || {};
    if (v != null && v >= 0) state.valStock[d.vstock] = Math.round(v); else delete state.valStock[d.vstock];
    save(); const el = document.getElementById('val-results'); if (el) el.innerHTML = valResults(); return;
  }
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
