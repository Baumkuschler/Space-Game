/* Tab Herstellen: Kettenanalyse, Ausbeute, Rezeptkosten, Schmelzrezepte */
"use strict";
/* ---- Profit- und Entscheidungsanalyse je Zielprodukt (alles je 1 Stück, Mengen anteilig) ---- */
const targets = () => [...new Set(RECS().filter(r => !r.outs && recOk(r)).map(r => r.out))].map(G).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'de'));
const newAcc = () => ({raw:{}, made:{}, fee:0, secs:0});
/* Rezeptwahl: günstigstes Rezept nach aktuellen Zutaten-Einstellungen, sonst das erste */
function pickRecipe(g, seen) {
  const rs = RECS().filter(r => r.out === g && !r.outs && outPerPass(r) >= 1);
  if (!rs.length || seen.includes(g)) return null;
  let b = rs[0], bc = Infinity;
  for (const r of rs) { const c = recCost(r, ui.hst, [...seen, g]); if (c != null && c < bc) { bc = c; b = r; } }
  return b;
}
/* Kette bis zu den Rohstoffen auflösen: Rohstoffmengen, hergestellte Mengen je Ware, Gebühren, Zeit */
function expand(g, q, seen, a) {
  const r = pickRecipe(g, seen);
  if (!r) { a.raw[g] = (a.raw[g] || 0) + q; return a; }
  const p = q / outPerPass(r);
  a.made[g] = (a.made[g] || 0) + q; a.fee += p * (r.fee || 0); a.secs += p * r.secs;
  for (const i of r.ing) expand(i.good, p * i.qty, [...seen, g], a);
  return a;
}
function valueOf(raw, f) {
  let s = 0; const miss = [];
  for (const [g, q] of Object.entries(raw)) { const p = best(g, ui.hst, f); if (p == null) miss.push(G(g)?.name || g); else s += q * p; }
  return {s, miss};
}
/* Günstigste Beschaffung je Stück: pro Zutat entweder kaufen oder herstellen (rekursiv) */
function cheapest(g, seen, top) {
  const buy = top ? null : best(g, ui.hst, 'buy');
  let m = null;
  if (!seen.includes(g)) for (const r of RECS()) {
    const n = r.out === g && !r.outs ? outPerPass(r) : 0;
    if (n < 1) continue;
    let c = r.fee || 0, t = r.secs, ok = true; const buys = {};
    for (const i of r.ing) {
      const x = cheapest(i.good, [...seen, g], false);
      if (!x) { ok = false; break; }
      c += i.qty * x.cost; t += i.qty * x.secs;
      for (const [k, v] of Object.entries(x.buys)) buys[k] = (buys[k] || 0) + v * i.qty / n;
    }
    if (ok && (!m || c / n < m.cost)) m = {cost:c / n, secs:t / n, buys};
  }
  return buy != null && (!m || buy <= m.cost) ? {cost:buy, secs:0, buys:{[g]:1}} : m;
}
function analysisRows(T) {
  const st = ui.hst, a = expand(T, 1, [], newAcc()), rows = [];
  const sellT = best(T, st, 'sell'), nameT = G(T).name, missT = sellT == null ? [nameT] : [];
  const add = (name, rev, cost, secs, miss, note) => {
    const ok = !miss.length && rev != null && cost != null, net = ok ? rev - cost : null;
    rows.push({name, rev:ok ? rev : null, cost:ok ? cost : null, net, miss, note, perMin: ok && secs > 0 ? net / (secs / 60) : null});
  };
  const rs = valueOf(a.raw, 'sell');
  add('1. Rohmaterial verkaufen', rs.s, 0, 0, rs.miss, 'ohne Weiterverarbeitung');
  for (const X of Object.keys(a.made)) {
    if (X === T) continue;
    const sub = expand(X, a.made[X], [], newAcc()), miss = [], sx = best(X, st, 'sell'), rem = {};
    if (sx == null) miss.push(G(X)?.name || X);
    for (const [g, q] of Object.entries(a.raw)) { const d = q - (sub.raw[g] || 0); if (d > 1e-9) rem[g] = d; }
    const rr = valueOf(rem, 'sell'); miss.push(...rr.miss);
    add('2. Teil: bis ' + (G(X)?.name || X), a.made[X] * (sx || 0) + rr.s, sub.fee, sub.secs, miss, 'Rest als Rohmaterial verkauft');
  }
  add('3. Komplett selbst herstellen', sellT, a.fee, a.secs, missT, 'Rohstoffe selbst abgebaut');
  const rb = valueOf(a.raw, 'buy');
  add('4a. Zukauf: nur Rohstoffe', sellT, rb.s + a.fee, a.secs, [...rb.miss, ...missT], 'alle Rohstoffe zugekauft');
  const c = cheapest(T, [], true);
  add('4b. Zukauf: optimiert', sellT, c ? c.cost : null, c ? c.secs : 0, c ? missT : [...rb.miss, ...missT], c ? 'Kaufe ' + Object.entries(c.buys).map(([g, q]) => fmt(q) + '× ' + (G(g)?.name || g)).join(', ') : 'Rohstoffe oder Zwischenprodukte zukaufen');
  return {rows, a};
}
function analysis() {
  const ts = targets();
  if (!ts.length) return '';
  if (!ts.some(g => g.id === ui.target)) ui.target = (ts.find(g => g.name === 'Solarzelle I') || ts[0]).id;
  const {rows, a} = analysisRows(ui.target), ok = rows.filter(r => r.net != null).sort((x, y) => y.net - x.net);
  const rawRow = rows[0], top = ok[0], sec = ok[1];
  const per = ok.filter(r => r.perMin != null).sort((x, y) => y.perMin - x.perMin)[0];
  const msg = !top
    ? `<div class="hint">Für diese Kette fehlen noch Preise (Details in der Tabelle). Trage sie im Tab „Preise“ ein, dann erscheint hier die Empfehlung.</div>`
    : `<div style="font-size:1.1rem"><b>Beste Strategie:</b> ${esc(top.name.replace(/^\w+\.\s*/, ''))} – Reingewinn ${gain(top.net, ' Cr')} je Stück</div><div class="sub">${top === rawRow ? 'Weiterverarbeiten lohnt sich mit den aktuellen Preisen nicht.' : rawRow.net != null ? `Das sind ${money(top.net - rawRow.net)} mehr als der reine Rohstoffverkauf.` : 'Für den Rohstoffverkauf fehlen Preise.'}${sec ? ` Vorsprung vor „${esc(sec.name.replace(/^\w+\.\s*/, ''))}“: ${money(top.net - sec.net)}.` : ''}${per && per !== top ? ` Pro Minute am besten: ${esc(per.name.replace(/^\w+\.\s*/, ''))} (${money(per.perMin)}/Min).` : ''}</div>`;
  const cell = v => v == null ? '<span class="u">–</span>' : money(v);
  const body = rows.map(r => `<tr><td>${esc(r.name)}<br><span class="rank">${r.miss.length ? '<span class="u">Preis fehlt: ' + esc(r.miss.join(', ')) + '</span>' : esc(r.note)}</span></td><td>${cell(r.rev)}</td><td>${cell(r.cost)}</td><td>${gain(r.net, ' Cr', '–')}</td><td>${gain(r.perMin, ' Cr', '–')}</td></tr>`).join('');
  const rawList = Object.entries(a.raw).map(([g, q]) => `${fmt(q)}× ${esc(G(g)?.name || g)}`).join(', ');
  return `<div class="card"${top ? ' style="border:2px solid var(--ac)"' : ''}><div class="row"><label>Zielprodukt (Produktionskette)<select data-target>${opts(ts, ui.target)}</select></label><label>Preisbasis<select data-hst><option value="*">Beste Preise (alle Stationen)</option>${opts(state.stations, ui.hst)}</select></label></div>${msg}<div class="sub">Rohmaterial je Stück: ${rawList || '–'}. Gebühren ${money(a.fee)}, Herstellzeit ${fmt(a.secs / 60)} Min. (Abbau und Reise nicht eingerechnet.)</div></div><div class="tw"><table style="min-width:620px"><thead><tr><th>Strategie (je Stück)</th><th>Erlös</th><th>Kosten/Gebühren</th><th>Reingewinn</th><th>Gewinn/Min</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

/* ---- Herstellen ---- */
/* Ausbeute: Raffinerie 90 %, Schmelze an Bord 70 %, abgerundet je Durchgang (laut Wiki/Bordbuch).
   Umschalter (Herstellen, Cr/s, Inventar): raff = Raffinerie 90 %, bord = Schmelze an Bord 70 %, voll = volle Menge 100 % */
const YF = {'Raffinerie':0.9, 'Schmelze an Bord':0.7};
const YMODES = [['raff', '🔥 Raffinerie (90 %)'], ['bord', '🚀 Schmelze an Bord (70 %)'], ['voll', '💯 Volle Menge (100 %)']];
const ymode = () => { const m = state.settings.yieldMode; return m === 'bord' || m === 'voll' ? m : 'raff'; };
function outPerPass(r) {
  const m = ymode(), w = r.where === 'Raffinerie/Bordschmelze' ? (m === 'bord' ? 'Schmelze an Bord' : 'Raffinerie') : r.where;
  return r.exact ? r.yield : Math.floor(r.yield * (m === 'voll' ? 1 : YF[w] ?? 1));
}
/* Aktive Rezepte je Ausbeute-Modus. Schmelzrezepte mit mehreren Produkten gibt es als Raffinerie- und als Bord-Variante (exakte Spielwerte):
   - Raffinerie: nur die Raffinerie-Varianten.
   - Schmelze an Bord: nur die Bord-Varianten; fehlt für ein Erz die Bord-Variante, wird sie aus der Raffinerie-Variante berechnet
     (Menge ÷ 0,9 × 0,7 abgerundet, 3-fache Dauer, keine Gebühr – so verhalten sich alle Paare mit Spielwerten).
   - Volle Menge: Raffinerie-Varianten mit Menge ÷ 0,9 abgerundet (Gebühr und Dauer der Raffinerie). */
let recCache = null;
function RECS() {
  const k = state.recipes, m = ymode();
  if (recCache && recCache.k === k && recCache.m === m && recCache.n === k.length) return recCache.v;
  const smelt = r => r.outs && (r.where === 'Raffinerie' || r.where === 'Schmelze an Bord');
  const bordIn = new Set(k.filter(r => smelt(r) && r.where === 'Schmelze an Bord').map(r => r.ing.map(i => i.good).join('+')));
  const v = [];
  for (const r of k) {
    if (!smelt(r)) { v.push(r); continue; }
    if (r.where === 'Schmelze an Bord') { if (m === 'bord') v.push(r); continue; }
    if (m === 'raff') v.push(r);
    else if (m === 'voll') v.push({...r, outs: r.outs.map(o => ({...o, qty: Math.floor(o.qty / 0.9 + 1e-9)})), label: r.label + ' (volle Menge)', derived: true});
    else if (!bordIn.has(r.ing.map(i => i.good).join('+'))) v.push({...r, where: 'Schmelze an Bord', fee: 0, secs: r.secs * 3, outs: r.outs.map(o => ({...o, qty: Math.floor(o.qty / 0.9 * 0.7 + 1e-9)})), label: r.label + ' (Bord, berechnet)', derived: true});
  }
  recCache = {k, m, n: k.length, v};
  return v;
}
/* Umschalter für die Ausbeute (gleiche Einstellung in Herstellen, Cr/s und Inventar-Planer) */
const ySel = () => `<label>Ausbeute im Spiel<select data-set="ymode">${YMODES.map(([v, l]) => `<option value="${v}"${ymode() === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
function unitCost(g, st, seen) {
  const m = state.mode[g] || 'buy';
  if (m === 'mine') return 0;
  if (m === 'make' && !seen.includes(g)) {
    const cs = RECS().filter(r => outsOf(r).some(o => o.good === g)).map(r => recCost(r, st, [...seen, g], g)).filter(num);
    if (cs.length) return Math.min(...cs);
  }
  return best(g, st, 'buy');
}
/* Outputs eines Rezepts je Durchgang (auch Mehrfach-Outputs) */
function outsOf(r) { return r.outs || [{good: r.out, qty: outPerPass(r)}]; }
/* Gesamtkosten je Durchgang: Gebühr + Zutaten (Kaufpreis bzw. 0 bei „selbst abbauen“) */
function recTotal(r, st, seen) {
  let s = r.fee || 0;
  for (const i of r.ing) { const c = unitCost(i.good, st, seen); if (c == null) return null; s += c * i.qty; }
  return s;
}
/* Kosten je Stück der Ware g (Standard: Hauptprodukt). Bei Mehrfach-Outputs nach Marktwert verteilt, sonst nach Menge */
function recCost(r, st, seen, g = r.out) {
  const os = outsOf(r), o = os.find(x => x.good === g);
  if (!o || o.qty < 1) return null;
  const tot = recTotal(r, st, seen);
  if (tot == null) return null;
  if (os.length === 1) return tot / o.qty;
  const pr = os.map(x => best(x.good, st, 'sell')), byVal = pr.every(num);
  const w = os.map((x, i) => x.qty * (byVal ? pr[i] : 1)), sw = w.reduce((a, b) => a + b, 0);
  return sw > 0 ? tot * w[os.indexOf(o)] / sw / o.qty : null;
}
/* Rechenart der Rezepttabelle: 'step' = nur dieser Schritt (Zutaten zum Kaufpreis bzw. nach Zutaten-Quelle),
   'chain' = ganze Kette: alle Vorprodukte selbst hergestellt, nur die Grundstoffe gekauft; Zeit und Gebühren aller Schritte */
ui.mk = {calc: 'step', maxIng: 0};
function chainOf(r) {
  const a = newAcc();
  for (const i of r.ing) expand(i.good, i.qty, [r.out], a);
  const n = outPerPass(r), rv = valueOf(a.raw, 'buy');
  return {a, n, cost: rv.miss.length ? null : (rv.s + a.fee + (r.fee || 0)) / n, secs: (a.secs + r.secs) / n, steps: Object.keys(a.made).length + 1, miss: rv.miss};
}
function recRows(calc = 'step') {
  return RECS().filter(r => !r.outs && recOk(r) && (!ui.mk.maxIng || r.ing.length <= ui.mk.maxIng)).map(r => {
    const ch = calc === 'chain' ? chainOf(r) : null, n = outPerPass(r);
    const cost = ch ? ch.cost : recCost(r, ui.hst, [r.out]), sell = best(r.out, ui.hst, "sell"), secs = ch ? ch.secs : n > 0 ? r.secs / n : null;
    const profit = cost != null && sell != null ? sell - cost : null;
    return {r, g:G(r.out), ch, cost, sell, profit, secs, pct: profit != null && cost > 0 ? profit / cost * 100 : null,
      perHour: profit != null && secs > 0 ? profit * 3600 / secs : null};
  }).filter(x => x.g);
}
/* ---- Schmelzrezepte mit mehreren Outputs: Gesamtwert aller Produkte vs. Erz direkt verkaufen ---- */
function smeltRows() {
  const st = ui.hst;
  return RECS().filter(r => r.outs && recOk(r)).map(r => {
    const miss = [];
    const os = r.outs.map(o => { const p = best(o.good, st, 'sell'); if (p == null) miss.push(G(o.good)?.name || o.good); return {...o, val: p == null ? null : p * o.qty}; });
    const imiss = r.ing.filter(i => unitCost(i.good, st, []) == null).map(i => G(i.good)?.name || i.good);
    const inCost = recTotal(r, st, []), full = !miss.length;
    const outVal = full ? os.reduce((a, o) => a + o.val, 0) : null;
    const net = full && inCost != null ? outVal - inCost : null;
    const sales = r.ing.map(i => { const p = best(i.good, st, 'sell'); return p == null ? null : p * i.qty; });
    const oreSale = sales.every(num) ? sales.reduce((a, b) => a + b, 0) : null;
    return {r, os, imiss, outVal, oreSale, net, gainVsSale: full && oreSale != null ? outVal - (r.fee || 0) - oreSale : null, perHour: net != null && r.secs > 0 ? net * 3600 / r.secs : null};
  });
}
function smeltTable() {
  const rows = smeltRows();
  if (!rows.length) return '';
  const cell = v => v == null ? '<span class="u">–</span>' : money(v);
  const body = rows.map(x => `<tr><td>${esc(x.r.label)}<br><span class="rank">${x.r.ing.map(i => fmt(i.qty) + '× ' + esc(G(i.good)?.name || i.good)).join(', ')} · ${x.r.secs} s · Gebühr ${money(x.r.fee || 0)}</span>${x.imiss.length ? '<br><span class="u">Zutat ohne Preis: ' + esc(x.imiss.join(', ')) + ' (oder auf „selbst abbauen“ stellen)</span>' : ''}</td><td>${x.os.map(o => `${fmt(o.qty)}× ${esc(G(o.good)?.name || o.good)} <span class="rank">${o.val == null ? 'Preis fehlt' : money(o.val)}</span>`).join('<br>')}</td><td>${cell(x.outVal)}</td><td>${cell(x.oreSale)}</td><td>${gain(x.gainVsSale, ' Cr', '–')}</td><td>${gain(x.net, ' Cr', '–')}</td><td>${gain(x.perHour, ' Cr', '–')}</td></tr>`).join('');
  return `<h2>Schmelzrezepte (mehrere Produkte)</h2><div class="sub">Je Durchgang. Mehrwert = Wert aller Produkte minus Gebühr minus Erlös, den du beim direkten Erzverkauf hättest. Netto = Produktwert minus Gebühr und Zutatenkosten (Erz: Marktpreis oder 0 bei „selbst abbauen“).</div><div class="tw"><table style="min-width:900px"><thead><tr><th>Rezept</th><th>Ergebnisse (Wert)</th><th>Wert Produkte</th><th>Erz direkt verkaufen</th><th>Mehrwert Einschmelzen</th><th>Netto/Durchgang</th><th>Netto/Std</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function renderMake() {
  const chain = ui.mk.calc === 'chain', rows = recRows(ui.mk.calc), nm = g => esc(G(g)?.name || g);
  const ings = [...new Set(RECS().flatMap(r => r.ing.map(i => i.good)))].map(G).filter(Boolean);
  const cols = [
    {k:"n", l:"Rezept", v:x => x.g.name, f:x => esc(x.r.label || x.g.name) + ` <span class="rank">${esc(x.r.where)}, ${x.r.secs} s, ${outPerPass(x.r)} Stk./Durchg.${x.r.fee ? ', Gebühr ' + money(x.r.fee) : ''}</span>`
      + (x.ch ? `<br><span class="rank">${x.ch.steps === 1 ? 'nur dieser Schritt' : `Kette ${fmt(x.ch.steps)} Schritte: ${Object.keys(x.ch.a.made).map(nm).join(' → ')} → ${esc(x.g.name)}`} · kaufen je Stück: ${Object.entries(x.ch.a.raw).map(([g, q]) => fmt(Math.round(q / x.ch.n * 100) / 100) + '× ' + nm(g)).join(', ')}</span>`
        : `<br><span class="rank">${x.r.ing.map(i => fmt(i.qty) + '× ' + nm(i.good)).join(', ')}</span>`)},
    {k:"ing", l:"Zutaten", v:x => x.r.ing.length, f:x => fmt(x.r.ing.length) + (x.ch ? `<br><span class="rank">${fmt(x.ch.steps)} Schritt${x.ch.steps > 1 ? 'e' : ''}</span>` : '')},
    {k:"secs", l:chain ? "Zeit/Stück (Kette)" : "Zeit/Stück", v:x => x.secs, f:x => x.secs == null ? '–' : fmtT(x.secs)},
    {k:"cost", l:"Herstellungskosten", v:x => x.cost, f:x => x.cost == null ? `<span class="u">unbekannt</span>` : money(x.cost)},
    {k:"sell", l:"Verkaufspreis", v:x => x.sell, f:x => x.sell == null ? `<span class="u">unbekannt</span>` : money(x.sell)},
    {k:"profit", l:"Gewinn/Stück", v:x => x.profit, f:x => gain(x.profit, " Cr")},
    {k:"pct", l:"Marge %", v:x => x.pct, f:x => gain(x.pct, " %")},
    {k:"perHour", l:"Gewinn/Std", v:x => x.perHour, f:x => gain(x.perHour, " Cr")},
    {k:"be", l:"Break-even", v:x => x.cost, f:x => x.cost == null ? `<span class="u">unbekannt</span>` : money(x.cost)}
  ];
  return analysis() + `<div class="card"><div class="row">${tierBar()}<label>Preisbasis<select data-hst><option value="*">Beste Preise (alle Stationen)</option>${opts(state.stations, ui.hst)}</select></label>${ySel()}
  <label>Rechnung<select data-mk="calc"><option value="step"${chain ? '' : ' selected'}>Nur dieser Schritt (Zutaten kaufen)</option><option value="chain"${chain ? ' selected' : ''}>Ganze Kette (Vorprodukte selbst herstellen)</option></select></label>
  <label>Rezepte<select data-mk="maxIng"><option value="0">Alle</option>${[1, 2, 3].map(n => `<option value="${n}"${ui.mk.maxIng === n ? ' selected' : ''}>Einfach: höchstens ${n} Zutat${n > 1 ? 'en' : ''}</option>`).join('')}</select></label></div>
  <div class="sub">${chain ? '<b>Ganze Kette:</b> Alle Vorprodukte stellst du selbst her, gekauft werden nur die Grundstoffe (Metalle, Gase usw. aus der Schmelze). Kosten = Grundstoffe + alle Gebühren, Zeit = alle Schritte nacheinander auf einem Platz. Das Erzschmelzen selbst ist nicht enthalten, weil es mehrere Produkte gleichzeitig liefert (siehe Schmelzrezepte unten).' : '<b>Nur dieser Schritt:</b> Zutaten werden gekauft (oder nach „Zutaten-Quelle“), Zeit = nur dieser Schritt. Vorprodukte und deren Herstellzeit sind <i>nicht</i> enthalten. Für die volle Kette oben „Rechnung: Ganze Kette“ wählen.'} Gewinn/Std = Gewinn je Stück ÷ Zeit je Stück, ein Platz durchgehend belegt.</div>
  <div class="sub">Gerechnet wird überall gleich: Zutaten zum <b>Kaufpreis</b> (eingetragen, sonst ${fmt(buyPct())} % vom Grundpreis), Ergebnisse zum <b>Verkaufspreis</b> (eingetragen, sonst ${fmt(sellPct().pct)} %).</div>
  <details class="fold sub-fold"${ui.open?.src ? ' open' : ''} data-fold="src"><summary><b>Zutaten-Quelle je Ware</b> <span class="rank">${(() => { const n = ings.filter(g => (state.mode[g.id] || 'buy') !== 'buy').length; return n ? fmt(n) + ' abweichend von „Kaufen“' : 'alle: Kaufen zum Kaufpreis'; })()} · aufklappen zum Ändern</span></summary><div class="sub">„Selbst abbauen“ = 0 Cr, „Herstellen“ = über das günstigste Rezept.</div>
  <div class="row srcgrid">${ings.map(g => `<label>${esc(g.name)}<select data-mode="${g.id}">
    <option value="buy"${(state.mode[g.id] || "buy") === "buy" ? " selected" : ""}>Kaufen (Kaufpreis)</option>
    <option value="mine"${state.mode[g.id] === "mine" ? " selected" : ""}>Selbst abbauen (0 Cr)</option>
    ${RECS().some(r => outsOf(r).some(o => o.good === g.id)) ? `<option value="make"${state.mode[g.id] === "make" ? " selected" : ""}>Herstellen (Rezept)</option>` : ""}
  </select></label>`).join("")}</div></details></div>` + (rows.length ? tbl(cols, rows, "make") : HINT) + smeltTable();
}
