/* Herstellen › „Was lohnt sich abzubauen?“: jede Erzsorte der Abbaugebiete des Standorts mit einer vollen Ladung
   durch den Verarbeiten-Planer (planInv) rechnen: sofort verkauft, einfach verarbeitet, bis zum Endprodukt.
   Dazu der beste Mix der Erze (10-%-Raster), weil kleine Märkte für Endprodukte schnell satt sind. */
"use strict";
ui.mine = ui.mine || {};
/* m³ je Laserzyklus je Erz (Alex im Spiel, 12/2026: alle Erze gleich schnell, Silikatgestein 60 m³, Eisen-Nickel- und
   Kohlenstoff-Erz 40 m³ je Zyklus). Bezug 40 m³: Silikatgestein füllt den Frachtraum 1,5-mal so schnell. */
const ORE_CYC = {'Silikatgestein': 60, 'Eisen-Nickel-Erz': 40, 'Kohlenstoff-Erz': 40}, ORE_REF = 40;
const oreSpeed = g => (ORE_CYC[g] || ORE_REF) / ORE_REF;
/* Abbauzeit für einen Bestand in „Bezugs-m³“ (m³ geteilt durch Tempo) */
const mineTime = inv => Object.entries(inv).reduce((t, [g, q]) => t + q * (G(g)?.vol || 1) / oreSpeed(g), 0);
/* System des Standorts → Erze seiner Abbaugebiete (Standard tau Ceti) */
function mineOres() {
  const st = STATIONS.find(s => s.system === ui.loc) || STATIONS[0], belts = (SYSINFO[st.id] || {}).belts || [];
  return {sys: st.system, ores: [...new Set(belts.map(b => b.ore))].filter(G), belts};
}
/* Ladung in m³: eigener Wert, sonst Frachtraum des aktuellen Fittings */
function mineCargo() {
  const v = state.settings.mineCargo; if (v > 0) return v;
  try { const {h, f, env} = curFit(); return Math.round(fitStats(h, f, env).cargo) || 1000; } catch (e) { return 1000; }
}
function mineRate() {
  const v = state.settings.mineRate; if (v > 0) return v;
  try { const {h, f, env} = curFit(); return fitStats(h, f, env).mineAvg || 0; } catch (e) { return 0; }
}
/* Planer mit einem gedachten Bestand rechnen, der echte Bestand bleibt unberührt */
function planWith(inv, ...a) { const keep = state.inv; state.inv = inv; try { return planInv(...a); } finally { state.inv = keep; } }
function mineRank(C = mineCargo()) {
  const {ores} = mineOres(), u = g => Math.floor(C / (G(g).vol || 1));
  const rows = ores.map(g => {
    const inv = {[g]: u(g)}, raw = planWith(inv, Infinity), one = planWith(inv, 0, 1), max = planWith(inv, 0);
    return {g, inv, mt: mineTime(inv), raw: raw.total, one: one.total, oneT: one.time, max: max.total, maxT: max.time, steps: max.plan.length, P: max};
  });
  /* bester Mix: alle Aufteilungen in 10-%-Schritten (nur Gewinn, ohne Ablauf), bewertet nach Gewinn je Abbauzeit,
     weil schnell abbaubares Erz (Silikatgestein) den Frachtraum früher füllt. Sieger danach voll gerechnet */
  let mix = null;
  if (ores.length > 1) {
    const S = 10, splits = [], rec = (i, left, cur) => { if (i === ores.length - 1) { splits.push([...cur, left]); return; } for (let k = 0; k <= left; k++) rec(i + 1, left - k, [...cur, k]); };
    rec(0, S, []);
    for (const sp of splits) {
      if (sp.filter(k => k).length < 2) continue;
      const inv = {}; sp.forEach((k, i) => { if (k) inv[ores[i]] = Math.floor(C * k / S / (G(ores[i]).vol || 1)); });
      const t = planWith(inv, 0, Infinity, {quick: true}).total, e = t / mineTime(inv);
      if (!mix || e > mix.eff) mix = {sp, inv, total: t, eff: e};
    }
    if (mix) { const P = planWith(mix.inv, 0); const one = planWith(mix.inv, 0, 1); mix = {...mix, mt: mineTime(mix.inv), total: P.total, max: P.total, raw: planWith(mix.inv, Infinity).total, one: one.total, oneT: one.time, maxT: P.time, steps: P.plan.length, P}; }
  }
  rows.sort((a, b) => b.max / b.mt - a.max / a.mt);
  /* Mix nur zeigen, wenn er mehr je Abbauzeit bringt als das beste einzelne Erz (bei tiefen Märkten lohnt Mischen oft nicht) */
  if (mix && rows.length && mix.max / mix.mt <= rows[0].max / rows[0].mt) mix = null;
  return {C, rows, mix};
}
function mineCached() {
  const key = JSON.stringify([mineCargo(), ui.loc, ui.tier, ui.inv.wh, state.prices, state.settings, state.nstock, save.v]);
  if (mineCached.k !== key) { mineCached.k = key; mineCached.v = mineRank(); }
  return mineCached.v;
}
function mineCard() {
  const open = ui.open?.mine !== false;
  let h = `<details class="fold"${open ? ' open' : ''} data-fold="mine"><summary><h2>⛏️ Was lohnt sich abzubauen? <span class="rank">je Erz eine volle Ladung, roh oder verarbeitet</span></h2></summary>`;
  if (!open) return h + '</details>';
  const {sys, belts} = mineOres(), R = mineCached(), C = R.C, rate = mineRate();
  const eff = x => x.max / x.mt, best = Math.max(...R.rows.map(eff), R.mix ? eff(R.mix) : 0);
  const made = P => { const v = {}; P.sells.forEach(s => { if (!P.inv[s.g]) v[s.g] = s.rev || 0; }); return Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => esc(G(g)?.name || g)).join(', '); };
  const perH = (cr, x) => rate > 0 ? `<br><span class="rank">${money(Math.round(cr / x.mt * rate * 60))}/Std Abbau</span>` : '';
  const row = (name, x) => `<tr${eff(x) === best ? ' class="best"' : ''}><td><b>${name}</b>${eff(x) === best ? ' 🏆' : ''}${rate > 0 ? `<br><span class="rank">Abbau ${fmtT(x.mt / rate * 60)}</span>` : ''}</td><td>${money(Math.round(x.raw))}<br><span class="rank">${fmt(Math.round(x.raw / C))} Cr/m³</span>${perH(x.raw, x)}</td>`
    + `<td>${x.one != null ? money(Math.round(x.one)) + `<br><span class="rank">${fmt(Math.round(x.one / C))} Cr/m³ · ${fmtT(x.oneT)}</span>` : '<span class="u">–</span>'}</td>`
    + `<td><b>${money(Math.round(x.max))}</b><br><span class="rank">${fmt(Math.round(x.max / C))} Cr/m³ · ${x.maxT ? fmtT(x.maxT) + ' · ' + fmt(x.steps) + (x.steps === 1 ? ' Schritt' : ' Schritte') : 'nichts zu verarbeiten'}</span>${perH(x.max, x)}</td>`
    + `<td>${gain(Math.round((x.max / x.raw - 1) * 100), ' %')}</td><td class="rank">${x.steps ? made(x.P) : '–'}</td></tr>`;
  h += `<div class="card"><div class="row"><label>Ladung (m³)<input inputmode="numeric" data-mine="cargo" value="${state.settings.mineCargo || ''}" placeholder="${fmt(C)} (Fitting)" style="width:120px"></label>`
    + `<label title="Bei Eisen-Nickel- und Kohlenstoff-Erz (40 m³ je Zyklus). Silikatgestein (60 m³ je Zyklus) rechnet der Rechner 1,5-mal so schnell.">Abbau (m³/Min, Eisen)<input inputmode="decimal" data-mine="rate" value="${state.settings.mineRate || ''}" placeholder="${rate ? fmt(Math.round(rate * 10) / 10) + ' (Fitting, Ø dauerhaft)' : 'z. B. 60'}" style="width:120px"></label>`
    + `<span class="rank">Linse: ${esc(lensOf(state.ship?.lens))}${state.settings.mineRate > 0 ? ' (bei eigenem Abbau-Wert nicht eingerechnet)' : ', im Abbau-Wert eingerechnet'}, wählbar im Schiffe-Tab</span>`
    + `<span class="rank">Abbaugebiete ${esc(sys)}: ${belts.map(b => `${esc(b.name)} ${esc(b.ore)} (${fmt(b.min)}–${fmt(b.max)} AU)`).join(' · ')}</span></div>`
    + `<div class="tw"><table class="plan" style="min-width:900px"><thead><tr><th>Erz (${fmt(C)} m³)</th><th>Sofort verkaufen</th><th>Einfach verarbeitet</th><th>Bis zum Endprodukt</th><th>Plus</th><th>Was du am Ende verkaufst</th></tr></thead><tbody>`
    + R.rows.map(x => row(esc(G(x.g).name), x)).join('')
    + (R.mix ? row('Mix: ' + Object.entries(R.mix.inv).map(([g, q]) => `${fmt(Math.round(q * (G(g).vol || 1) / C * 100))} % ${esc(G(g).name)}`).join(' + '), R.mix) : '')
    + `</tbody></table></div><div class="sub">Gleiche Rechnung wie „Mein Inventar › Verarbeiten“: alles auf einmal in ${esc(sys)} verkauft (Marktformel, Preis fällt mit jedem Stück), Gebühren abgezogen, Zeit mit allen Plätzen gleichzeitig. `
    + `🏆 = höchster Gewinn je Abbauzeit: Alle Erze werden gleich schnell abgebaut, aber je Zyklus gibt es 60 m³ Silikatgestein und nur 40 m³ Eisen-Nickel- oder Kohlenstoff-Erz. Silikatgestein füllt den Frachtraum also 1,5-mal so schnell. Je größer die Ladung, desto weniger bringt jedes weitere m³, weil die kleinen Märkte der Endprodukte satt werden. Darum schlägt ein Mix oft das beste Einzelerz. `
    + `Übernehmen: Erz abbauen, Bestand in „Mein Inventar“ eintragen, dort steht der genaue Ablauf.</div></div></details>`;
  return h;
}
