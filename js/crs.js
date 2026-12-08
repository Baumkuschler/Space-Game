/* Tab Cr/s und Produktionsverlauf */
"use strict";
/* ---- Stufe (I/II) und Standort-Filter ---- */
/* Stufe = römische Ziffer „II“ im Namen des Ergebnisses, sonst Stufe I; pro Rezept überschreibbar (Preise → Verwalten) */
function tierOf(r) { return r.tier || (outsOf(r).some(o => / II$/.test(G(o.good)?.name || o.good)) ? 2 : 1); }
function recOk(r) { return (!ui.tier || tierOf(r) === +ui.tier) && (!ui.loc || (ui.loc === '-' ? !r.sys : r.sys === ui.loc)); }
ui.tier = (() => { try { return localStorage.getItem('sg_tier') || ''; } catch (e) { return ''; } })();
ui.loc = '';
function tierBar() {
  const locs = [...new Set(state.recipes.map(r => r.sys).filter(Boolean))];
  return `<label>Stufe<select data-tier><option value="">Alle</option><option value="1"${ui.tier === '1' ? ' selected' : ''}>Stufe I</option><option value="2"${ui.tier === '2' ? ' selected' : ''}>Stufe II</option></select></label><label>Standort<select data-loc><option value="">Alle</option><option value="-"${ui.loc === '-' ? ' selected' : ''}>ohne Beschränkung</option>${locs.map(l => `<option${ui.loc === l ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
}

/* ---- Cr/s-Rechner: Gewinn pro Sekunde je Rezept (Zutaten zum Marktpreis, keine Kettenauflösung) ---- */
ui.crs = {mode: 'buy', st: '*', where: '', q: '', full: false};
ui.sort.crs = {k: 'crs', d: -1};
const recName = r => r.label || G(r.out)?.name || '?';
function crsRows() {
  const c = ui.crs, own = c.mode === 'own', q = c.q.toLowerCase();
  return RECS().filter(recOk).map(r => {
    const os = outsOf(r), miss = [];
    let rev = 0, cost = r.fee || 0;
    for (const o of os) { const p = best(o.good, c.st, 'sell'); if (p == null) miss.push(G(o.good)?.name || o.good); else rev += o.qty * p; }
    if (!own) for (const i of r.ing) { const p = best(i.good, c.st, 'buy'); if (p == null) miss.push(G(i.good)?.name || i.good); else cost += i.qty * p; }
    const ok = !miss.length && os.some(o => o.qty > 0), net = ok ? rev - cost : null;
    return {r, os, miss, rev: ok ? rev : null, cost: ok ? cost : null, net, crs: ok && r.secs > 0 ? net / r.secs : null};
  }).filter(x => (!c.where || (x.r.where || '').includes(c.where)) && (!q || recName(x.r).toLowerCase().includes(q) || x.os.some(o => (G(o.good)?.name || '').toLowerCase().includes(q))) && (!c.full || !x.miss.length));
}
function renderCrs() {
  const c = ui.crs;
  if (c.st !== '*' && !S(c.st)) c.st = '*';
  const rows = crsRows(), cell = v => v == null ? '<span class="u">–</span>' : money(v);
  const cols = [
    {k:'n', l:'Produkt', v:x => recName(x.r), f:x => `<button class="lnk" data-act="crsSel" data-id="${esc(x.r.id)}">${esc(recName(x.r))}</button>` + `<br><span class="rank">${x.os.map(o => fmt(o.qty) + '× ' + esc(G(o.good)?.name || o.good)).join(', ')} · ${esc(x.r.where || '')}${x.r.sys ? ' · nur ' + esc(x.r.sys) : ''}${x.r.fee ? ' · Gebühr ' + money(x.r.fee) : ''}</span>` + (x.miss.length ? `<br><span class="u">Preise fehlen: ${esc([...new Set(x.miss)].join(', '))}</span>` : '')},
    {k:'secs', l:'Dauer', v:x => x.r.secs, f:x => fmt(x.r.secs) + ' s'},
    {k:'tier', l:'Stufe', v:x => tierOf(x.r), f:x => 'I'.repeat(tierOf(x.r))},
    {k:'rev', l:'Erlös/Durchgang', v:x => x.rev, f:x => cell(x.rev)},
    {k:'cost', l:'Kosten/Durchgang', v:x => x.cost, f:x => cell(x.cost)},
    {k:'net', l:'Reingewinn', v:x => x.net, f:x => gain(x.net, ' Cr', '–')},
    {k:'crs', l:'Cr/s', v:x => x.crs, f:x => x.crs == null ? `<span class="u">${x.miss.length ? 'Preise fehlen' : 'keine Dauer'}</span>` : gain(x.crs, ' Cr/s') + `<br><span class="rank">${fmt(x.crs * 60)} Cr/Min · ${fmt(x.crs * 3600)} Cr/Std</span>`}
  ];
  const wh = [['', 'Alle'], ['Fabrik', 'Fabrik'], ['Raffinerie', 'Raffinerie'], ['Schmelze an Bord', 'Schmelze an Bord'], ['Labor', 'Labor']];
  return `<div class="card"><div class="row">
    ${tierBar()}${ySel()}<label>Modus<select data-crs="mode"><option value="buy"${c.mode === 'buy' ? ' selected' : ''}>Zukauf-Produktion</option><option value="own"${c.mode === 'own' ? ' selected' : ''}>Eigenproduktion (Zutaten 0 Cr)</option></select></label>
    <label>Preisbasis<select data-crs="st"><option value="*">Beste Preise (alle Stationen)</option>${opts(state.stations, c.st)}</select></label>
    <label>Ort<select data-crs="where">${wh.map(([v, l]) => `<option value="${v}"${c.where === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Suche<input data-crs="q" type="search" value="${esc(c.q)}" placeholder="Produkt…"></label>
    <label class="chk"><input type="checkbox" data-crs="full"${c.full ? ' checked' : ''}>Nur vollständig bepreiste</label></div>
    <div class="sub">Cr/s = (Erlös − Zutaten − Gebühr) ÷ Dauer je Durchgang. „Beste Preise“ nimmt den günstigsten Einkauf und den höchsten Verkauf über alle Stationen. Zwischenprodukte werden zum Marktpreis angesetzt, nicht weiter aufgelöst.</div></div>` + crsDetail(rows.find(x => x.r.id === ui.crsSel)) + (rows.length ? tbl(cols, rows, 'crs') : `<div class="hint">Keine Treffer. Prüfe die Filter oder trage Preise ein (Tab „Preise“).</div>`);
}
/* ---- Produktionsverlauf zum angeklickten Rezept ---- */
ui.crsSel = null;
function chainNode(g, q, seen, depth) {
  const c = ui.crs, name = esc(G(g)?.name || g), r = pickRecipe(g, seen), mp = best(g, c.st, 'buy');
  const pad = `style="margin-left:${depth * 18}px;padding:4px 0 4px 8px;border-left:2px solid var(--bd)"`;
  if (!r) {
    const p = c.mode === 'own' ? 0 : mp;
    return `<div ${pad}>${fmt(q)}× ${name} <span class="rank">${c.mode === 'own' ? 'selbst abgebaut' : 'Rohstoff'}</span> ${p == null ? '<span class="u">Preis fehlt</span>' : '<span class="rank">' + money(q * p) + '</span>'}</div>`;
  }
  const passes = q / outPerPass(r);
  return `<div ${pad}><b>${fmt(q)}× ${name}</b> <span class="rank">← ${fmt(passes)} Durchg. ${esc(recName(r))} (${esc(r.where || '')}, ${fmt(passes * r.secs)} s${r.fee ? ', Gebühr ' + money(passes * r.fee) : ''})${mp == null ? '' : ' · Marktpreis ' + money(q * mp)}</span></div>` + r.ing.map(i => chainNode(i.good, passes * i.qty, [...seen, g], depth + 1)).join('');
}
function crsDetail(x) {
  if (!x) return '';
  const r = x.r, c = ui.crs, os = outsOf(r), outs = os.map(o => o.good), acc = newAcc();
  r.ing.forEach(i => expand(i.good, i.qty, outs, acc));
  let raw = 0; const miss = [];
  for (const [g, q] of Object.entries(acc.raw)) { const p = c.mode === 'own' ? 0 : best(g, c.st, 'buy'); if (p == null) miss.push(G(g)?.name || g); else raw += q * p; }
  const fee = (r.fee || 0) + acc.fee, secs = r.secs + acc.secs, ok = x.rev != null && !miss.length;
  const net = ok ? x.rev - raw - fee : null, per = ok && secs > 0 ? net / secs : null;
  const rawList = Object.entries(acc.raw).map(([g, q]) => `${fmt(q)}× ${esc(G(g)?.name || g)}`).join(', ');
  return `<div class="card" id="crs-detail" style="border:2px solid var(--ac);scroll-margin-top:70px"><div class="row"><b>Produktionsverlauf: ${esc(recName(r))}</b><button class="d" data-act="crsSel" data-id="${esc(r.id)}" style="margin-left:auto">Schließen</button></div><div class="sub">Je Durchgang des gewählten Rezepts. Zwischenprodukte werden bis zu den Rohstoffen aufgelöst (Durchgänge anteilig, real aufrunden). Zeiten laufen nacheinander auf einer Anlage.</div><div style="padding:4px 0"><b>${os.map(o => fmt(o.qty) + '× ' + esc(G(o.good)?.name || o.good)).join(', ')}</b> <span class="rank">← 1 Durchg. ${esc(r.where || '')}, ${fmt(r.secs)} s${r.fee ? ', Gebühr ' + money(r.fee) : ''}</span></div>${r.ing.map(i => chainNode(i.good, i.qty, outs, 1)).join('')}<div class="sub" style="margin-top:10px">Rohstoffe gesamt: <b>${rawList || '–'}</b></div><div class="sub">Rohstoffkosten ${miss.length ? '<span class="u">Preise fehlen: ' + esc(miss.join(', ')) + '</span>' : money(raw)} · Gebühren gesamt ${money(fee)} · Dauer gesamt ${fmt(secs)} s · Erlös ${x.rev == null ? '–' : money(x.rev)}</div><div>Reingewinn ganze Kette ${gain(net, ' Cr', '–')} · <b>Cr/s ganze Kette</b> ${gain(per, ' Cr/s', '–')} <span class="rank">(nur dieses Rezept: ${x.crs == null ? '–' : fmt(x.crs) + ' Cr/s'})</span></div></div>`;
}
/* Suche tippen, ohne den Fokus zu verlieren */
document.addEventListener('input', e => {
  if (e.target.dataset.crs !== 'q') return;
  ui.crs.q = e.target.value;
  const p = document.getElementById('p-crs'); p.innerHTML = renderCrs();
  const i = p.querySelector('[data-crs="q"]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
});
