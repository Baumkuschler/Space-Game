/* Tab Handel */
"use strict";
/* ---- Handel ---- */
function tradeRows() {
  const out = [], c = Number(state.settings.cargo) || 0;
  for (const g of state.goods) for (const a of state.stations) for (const b of state.stations) {
    if (a.id === b.id) continue;
    const bu = price(g.id, a.id, "buy"), se = price(g.id, b.id, "sell");
    if (bu == null || se == null) continue;
    const cap = g.vol > 0 ? Math.floor(c / g.vol) : 0, Q = tradeQty(g.id, bu, se, cap, b.id), t = travel(a.id, b.id), old = isOld(g.id, a.id) || isOld(g.id, b.id);
    /* Marge des ersten Stücks; Gewinn/Ladung mit der besten Menge (Kaufpreis steigt, Verkaufspreis fällt) */
    const m = se - bu, units = Q.best, load = Q.bestP;
    out.push({g, a, b, bu, se, m, cap, units, load, max: Q.max, why: Q.why, maxWhy: Q.maxWhy, avgB: units ? Q.cost / units : null, avgS: units ? Q.rev / units : null, t, pct: bu > 0 ? m / bu * 100 : null, perM3: g.vol > 0 ? m / g.vol : null, perMin: t ? load / (t * (state.settings.round ? 2 : 1)) : null, old});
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
    {k:"m", l:"Marge 1. Stück", v:r => r.m, f:r => gain(r.m, " Cr")},
    {k:"pct", l:"Marge %", v:r => r.pct, f:r => gain(r.pct, " %")},
    {k:"perM3", l:"Gewinn/m³", v:r => r.perM3, f:r => gain(r.perM3, " Cr")},
    {k:"units", l:"Beste Menge", v:r => r.units, f:r => r.units ? `<b>${fmt(r.units)} Stk.</b><br><span class="rank">${fmt(Math.round(r.units * r.g.vol * 10) / 10)} m³ · ${esc(r.why)}</span>` : '<span class="u">–</span>'},
    {k:"load", l:"Gewinn/Fahrt", v:r => r.load, f:r => r.units ? gain(Math.round(r.load), " Cr") + `<br><span class="rank">Ø Kauf ${fmt(Math.round(r.avgB))} · Ø Verk. ${fmt(Math.round(r.avgS))}</span>` : '<span class="u">kein Gewinn</span>'},
    {k:"max", l:"Höchstens laden", v:r => r.max, f:r => r.max ? `${fmt(r.max)} Stk.<br><span class="rank">${esc(r.maxWhy)}</span>` : '<span class="u">–</span>'},
    {k:"perMin", l:"Gewinn/Min", v:r => r.perMin, f:r => gain(r.perMin, " Cr", "keine Reisezeit")}
  ];
  return `<div class="card"><div class="row">
    <label>Sternsystem<select data-f="sys"><option value="">Alle</option>${opts(systems.map(x => ({n:x})), f.sys, x => x.n, x => x.n)}</select></label>
    <label>Station<select data-f="st"><option value="">Alle</option>${opts(state.stations, f.st)}</select></label>
    <label>Ware<input data-f="q" type="search" value="${esc(f.q || '')}" placeholder="z. B. Eisen"></label>
    <label>Mindestmarge (%)<input data-f="min" inputmode="decimal" value="${f.min ? String(f.min).replace(".", ",") : ""}" placeholder="0"></label>
    <label>Frachtraum (m³)<input data-set="cargo" inputmode="decimal" value="${state.settings.cargo}"></label><label>Schiff<select data-ship><option value="">Preset…</option>${fitCargoOpt()}${SHIPS.map(([n, c]) => `<option value="${c}">${n} (${c} m³)</option>`).join('')}</select></label><label class="chk"><input type="checkbox" data-round${state.settings.round ? ' checked' : ''}>Rückfahrt einrechnen</label>
    <label class="chk"><input type="checkbox" data-f="pos"${f.pos ? ' checked' : ''}>Nur Routen mit Gewinn</label>
  </div><div class="sub">${fmt(rows.length)} von ${fmt(all.length)} Routen. Beste Menge = so viel einladen bringt den meisten Gewinn: beim Kaufen steigt der Preis, beim Verkaufen fällt er (gemessene Marktformel). Höchstens laden = bis zu dieser Menge bleibt die Fahrt insgesamt im Plus. Ohne eigene Preise gelten die Aufschläge je System aus den Spieldaten (z. B. Eisen in epsilon Eridani +82,8 %); Waren, die eine Station nur ankauft, kann man dort nicht kaufen.</div>${travelFold()}</div>` + (rows.length ? tbl(cols, rows, "trade") : tradeEmpty(all, f));
}
function tradeEmpty(all, f) {
  if (!all.length) return HINT;
  if (f.pos && !all.some(r => r.load > 0)) return `<div class="hint"><b>Noch keine Route mit Gewinn.</b> ${ownCount() ? 'Mit deinen Preisen' : 'Ohne eigene Preise rechnet der Rechner mit Schätzwerten (Kauf ' + fmt(buyPct()) + ' %, Verkauf ' + fmt(sellPct().pct) + ' % vom Wiki-Grundpreis); so'} lohnt sich keine Strecke. Trage echte Kauf- und Verkaufspreise von mindestens zwei Stationen ein.<div class="row"><button class="b" data-tab="prices">Zu den Preisen</button><button data-act="showAll">Trotzdem alle Routen zeigen</button></div></div>`;
  return `<div class="hint">Keine Treffer für diese Filter.</div>`;
}
/* Reisezeiten (optional) für Gewinn/Min */
function travelFold() {
  const pairs = [];
  state.stations.forEach((a, i) => state.stations.slice(i + 1).forEach(b => pairs.push([a, b])));
  const n = pairs.filter(([a, b]) => travel(a.id, b.id)).length;
  return `<details class="fold sub-fold"${ui.open?.travel ? ' open' : ''} data-fold="travel"><summary><b>Reisezeiten</b> <span class="rank">${n ? fmt(n) + ' eingetragen' : 'optional, für Gewinn/Min'}</span></summary><div class="sub">Minuten je einfache Strecke. Sprünge laut Spieldaten: ${pairs.filter(([a, b]) => JUMPS[a.id] && JUMPS[a.id][b.id] != null).map(([a, b]) => `${esc(a.name)} ↔ ${esc(b.name)} ${JUMPS[a.id][b.id]}`).join(' · ') || '–'} (40 Eridani B ist die Drehscheibe).</div><div class="row">${pairs.map(([a, b]) => `<label>${esc(a.name)} ↔ ${esc(b.name)}<input inputmode="decimal" data-set="t:${a.id}|${b.id}" value="${state.settings.travel[a.id + "|" + b.id] ?? ""}"></label>`).join("") || `<span class="u">Mindestens zwei Stationen nötig.</span>`}</div></details>`;
}
