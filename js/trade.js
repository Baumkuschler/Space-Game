/* Tab Handel */
"use strict";
/* ---- Handel ---- */
function tradeRows() {
  const out = [], c = Number(state.settings.cargo) || 0;
  for (const g of state.goods) for (const a of state.stations) for (const b of state.stations) {
    if (a.id === b.id) continue;
    const bu = price(g.id, a.id, "buy"), se = price(g.id, b.id, "sell");
    if (bu == null || se == null) continue;
    const units = g.vol > 0 ? Math.floor(c / g.vol) : 0, sr = sellRev(g.id, se, units), m = (units ? sr.avg : se) - bu, load = (sr.rev || 0) - bu * units, t = travel(a.id, b.id), old = isOld(g.id, a.id) || isOld(g.id, b.id);
    out.push({g, a, b, bu, se, m, units, load, t, pct: bu > 0 ? m / bu * 100 : null, perM3: g.vol > 0 ? m / g.vol : null, perMin: t ? load / (t * (state.settings.round ? 2 : 1)) : null, old});
  }
  return out;
}
function renderTrade() {
  const f = ui.f;
  const all = tradeRows(), q = (f.q || '').toLowerCase();
  let rows = all.filter(r => (!f.sys || r.a.system === f.sys || r.b.system === f.sys) && (!f.st || r.a.id === f.st || r.b.id === f.st) && (!f.min || (r.pct != null && r.pct >= f.min)) && (!f.pos || r.load > 0) && (!q || r.g.name.toLowerCase().includes(q)));
  const systems = [...new Set(state.stations.map(s => s.system))];
  const cols = [
    {k:"g", l:"Ware", v:r => r.g.name, f:r => esc(r.g.name) + (r.old ? ' <span class="u" title="Preis älter als 24 Std">⏱</span>' : '')},
    {k:"a", l:"Kaufen in", v:r => r.a.name, f:r => esc(r.a.name)},
    {k:"b", l:"Verkaufen in", v:r => r.b.name, f:r => esc(r.b.name)},
    {k:"bu", l:"Kauf", v:r => r.bu, f:r => money(r.bu)},
    {k:"se", l:"Verkauf", v:r => r.se, f:r => money(r.se)},
    {k:"m", l:"Marge", v:r => r.m, f:r => gain(r.m, " Cr")},
    {k:"pct", l:"Marge %", v:r => r.pct, f:r => gain(r.pct, " %")},
    {k:"perM3", l:"Gewinn/m³", v:r => r.perM3, f:r => gain(r.perM3, " Cr")},
    {k:"load", l:"Gewinn/Ladung", v:r => r.load, f:r => gain(r.load, " Cr") + ` <span class="rank">(${r.units} Stk.)</span>`},
    {k:"perMin", l:"Gewinn/Min", v:r => r.perMin, f:r => gain(r.perMin, " Cr", "keine Reisezeit")}
  ];
  return `<div class="card"><div class="row">
    <label>Sternsystem<select data-f="sys"><option value="">Alle</option>${opts(systems.map(x => ({n:x})), f.sys, x => x.n, x => x.n)}</select></label>
    <label>Station<select data-f="st"><option value="">Alle</option>${opts(state.stations, f.st)}</select></label>
    <label>Ware<input data-f="q" type="search" value="${esc(f.q || '')}" placeholder="z. B. Eisen"></label>
    <label>Mindestmarge (%)<input data-f="min" inputmode="decimal" value="${f.min ? String(f.min).replace(".", ",") : ""}" placeholder="0"></label>
    <label>Frachtraum (m³)<input data-set="cargo" inputmode="decimal" value="${state.settings.cargo}"></label><label>Schiff<select data-ship><option value="">Preset…</option>${fitCargoOpt()}${SHIPS.map(([n, c]) => `<option value="${c}">${n} (${c} m³)</option>`).join('')}</select></label><label class="chk"><input type="checkbox" data-round${state.settings.round ? ' checked' : ''}>Rückfahrt einrechnen</label>
    <label class="chk"><input type="checkbox" data-f="pos"${f.pos ? ' checked' : ''}>Nur Routen mit Gewinn</label>
  </div><div class="sub">${fmt(rows.length)} von ${fmt(all.length)} Routen. Gewinn/Ladung rechnet mit deinem Frachtraum und dem Preisabfall beim Verkauf.</div></div>` + (rows.length ? tbl(cols, rows, "trade") : tradeEmpty(all, f));
}
function tradeEmpty(all, f) {
  if (!all.length) return HINT;
  if (f.pos && !all.some(r => r.load > 0)) return `<div class="hint"><b>Noch keine Route mit Gewinn.</b> ${ownCount() ? 'Mit deinen Preisen' : 'Ohne eigene Preise rechnet der Rechner mit Schätzwerten (Kauf = Wiki-Grundpreis, Verkauf ≈ ' + fmt(sellPct().pct) + ' % davon); so'} lohnt sich keine Strecke. Trage echte Kauf- und Verkaufspreise von mindestens zwei Stationen ein.<div class="row"><button class="b" data-tab="prices">Zu den Preisen</button><button data-act="showAll">Trotzdem alle Routen zeigen</button></div></div>`;
  return `<div class="hint">Keine Treffer für diese Filter.</div>`;
}
