/* Tab Herstellen: Kettenanalyse, Ausbeute, Rezeptkosten, Schmelzrezepte */
"use strict";
/* ---- Stufe (I/II) und Standort-Filter ---- */
/* Stufe = römische Ziffer „II“ im Namen des Ergebnisses, sonst Stufe I; pro Rezept überschreibbar (Markt & Preise → Verwalten) */
function tierOf(r) { return r.tier || (outsOf(r).some(o => / II$/.test(G(o.good)?.name || o.good)) ? 2 : 1); }
/* Standort = System, in dem du verarbeitest: überall verfügbare Rezepte plus die Rezepte dieses Systems. '' = alle Systeme.
   Standard tau Ceti (Alex, 12/2026: dort wird gehandelt, die anderen Systeme liegen zu weit weg). */
/* r.sys: ein System oder mehrere, durch Komma getrennt (z. B. „40 Eridani B, Sirius“) */
const sysList = r => r.sys ? String(r.sys).split(',').map(x => x.trim()).filter(Boolean) : [];
function recOk(r) { return (!ui.tier || tierOf(r) === +ui.tier) && (!ui.loc || !r.sys || sysList(r).includes(ui.loc)); }
const LOC_DEF = 'tau Ceti';
ui.tier = (() => { try { return localStorage.getItem('sg_tier') || ''; } catch (e) { return ''; } })();
ui.loc = (() => { try { const v = localStorage.getItem('sg_loc'); return v == null ? LOC_DEF : v === '-' ? LOC_DEF : v; } catch (e) { return LOC_DEF; } })();
function tierBar() {
  const locs = [...new Set([LOC_DEF, ...STATIONS.map(x => x.system), ...state.recipes.flatMap(sysList)])];
  return `<label>Stufe<select data-tier><option value="">Alle</option><option value="1"${ui.tier === '1' ? ' selected' : ''}>Stufe I</option><option value="2"${ui.tier === '2' ? ' selected' : ''}>Stufe II</option></select></label><label title="Überall verfügbare Rezepte plus die Rezepte dieses Systems">Standort (System)<select data-loc>${locs.map(l => `<option value="${esc(l)}"${ui.loc === l ? ' selected' : ''}>${esc(l)}${l === LOC_DEF ? ' (Standard)' : ''}</option>`).join('')}<option value=""${!ui.loc ? ' selected' : ''}>Alle Systeme</option></select></label>`;
}
const recName = r => r.label || G(r.out)?.name || '?';
/* ---- Profit- und Entscheidungsanalyse je Zielprodukt (alles je 1 Stück, Mengen anteilig) ---- */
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
/* Günstigste Beschaffung je Stück: pro Zutat entweder kaufen oder herstellen (rekursiv).
   Ergebnis je Stück: cost, secs, buys (Waren, die du kaufst: Rohstoffe UND fertige Zwischenprodukte),
   made (Waren, die du selbst herstellst, inkl. der Ware selbst) und fee (Gebühren aller Herstellschritte).
   pol (optional): g → 'buy' | 'make' | null; erzwingt je Ware fertig kaufen bzw. selbst herstellen, sofern möglich, sonst günstigste Wahl */
function cheapest(g, seen, top, pol) {
  const buy = top ? null : best(g, ui.hst, 'buy');
  let m = null;
  if (!seen.includes(g)) for (const r of RECS()) {
    const n = r.out === g && !r.outs ? outPerPass(r) : 0;
    if (n < 1) continue;
    let c = r.fee || 0, t = r.secs, f = r.fee || 0, ok = true; const buys = {}, made = {};
    for (const i of r.ing) {
      const x = cheapest(i.good, [...seen, g], false, pol);
      if (!x) { ok = false; break; }
      c += i.qty * x.cost; t += i.qty * x.secs; f += i.qty * x.fee;
      for (const [k, v] of Object.entries(x.buys)) buys[k] = (buys[k] || 0) + v * i.qty / n;
      for (const [k, v] of Object.entries(x.made)) made[k] = (made[k] || 0) + v * i.qty / n;
    }
    if (ok && (!m || c / n < m.cost)) { made[g] = 1; m = {cost:c / n, secs:t / n, buys, made, fee:f / n, rec:r}; }
  }
  const B = buy != null ? {cost:buy, secs:0, buys:{[g]:1}, made:{}, fee:0} : null, w = pol ? pol(g) : null;
  if (w === 'buy' && B) return B;
  if (w === 'make' && m) return m;
  return B && (!m || buy <= m.cost) ? B : m;
}
/* Regel für die Einkaufsliste: je Ware deine Wahl (ov), sonst bei mode 'buy' alles fertig kaufen, was es zu kaufen gibt */
const shopPol = (mode, ov) => g => (ov && ov[g]) || (mode === 'buy' ? 'buy' : null);
/* Einkaufs- und Bauplan für eine Liste von Modulen {n, q, buy, build} (siehe fitCost): je Modul fertig kaufen oder bauen,
   beim Bauen je Zutat kaufen (auch fertige Zwischenprodukte) oder selbst herstellen, was günstiger ist (oder was pol vorgibt).
   Alles wird zusammen gerechnet, in ganzen Durchgängen: braucht die Liste 6 Leiterkabel und ein Durchgang liefert 4, sind es
   2 Durchgänge, 8 Stück und 2 übrig. Ergebnis: buys (einkaufen), made (gebraucht), runs (Durchgänge), extra (übrig), use (wofür: Ware → {Produkt: Menge}), fee, secs */
function shopPlan(rows, pol) {
  const p = {buyL:[], makeL:[], buys:{}, made:{}, runs:{}, extra:{}, use:{}, fee:0, secs:0}, need = {}, rec = {};
  for (const x of rows) {
    const w = pol ? pol(x.n) : null, cb = x.build != null ? cheapest(x.n, [], true, pol) : null;
    const mk = cb && (w === 'make' || x.buy == null || (w !== 'buy' && x.build < x.buy));
    if (!mk) { p.buyL.push(x); continue; }
    p.makeL.push({...x, build:cb.cost}); rec[x.n] = cb.rec; need[x.n] = (need[x.n] || 0) + x.q;
  }
  /* Entscheidung je Zutat wie in cheapest(): selbst herstellen (mit welchem Rezept) oder kaufen */
  const how = g => { if (!(g in rec)) { const c = cheapest(g, [], false, pol); rec[g] = c && c.made[g] ? c.rec : null; } return rec[g]; };
  /* Reihenfolge: jede Ware erst, wenn alle Waren, die sie brauchen, fertig gezählt sind */
  const order = [], seen = new Set();
  const visit = (g, path) => { if (seen.has(g) || path.includes(g)) return; const r = how(g); if (r) for (const i of r.ing) visit(i.good, [...path, g]); seen.add(g); order.push(g); };
  for (const g of Object.keys(need)) visit(g, []);
  for (const g of order.reverse()) {
    const q = need[g] || 0, r = rec[g];
    if (q <= 1e-9) continue;
    if (!r) { p.buys[g] = (p.buys[g] || 0) + q; continue; }
    const n = outPerPass(r), runs = Math.ceil(q / n - 1e-9);
    if (!p.makeL.some(x => x.n === g)) p.made[g] = q;
    p.runs[g] = runs; if (runs * n - q > 1e-9) p.extra[g] = runs * n - q;
    p.fee += runs * (r.fee || 0); p.secs += runs * r.secs;
    for (const i of r.ing) { need[i.good] = (need[i.good] || 0) + runs * i.qty; (p.use[i.good] = p.use[i.good] || {})[g] = (p.use[i.good][g] || 0) + runs * i.qty; }
  }
  p.made = Object.fromEntries(Object.entries(p.made).reverse()); /* in Herstellreihenfolge: Vorprodukte zuerst */
  return p;
}
/* Station mit dem niedrigsten Kaufpreis für g (bei ui.hst ≠ '*' die gewählte) */
function buyStation(g) {
  let b = null;
  for (const s of state.stations) { if (ui.hst !== '*' && s.id !== ui.hst) continue; const v = price(g, s.id, 'buy'); if (num(v) && (!b || v < b.p)) b = {p:v, s}; }
  return b && b.s;
}
/* Ware hat ein einfaches Rezept, lässt sich also selbst herstellen (Zwischenprodukt), sonst Rohstoff */
const hasRecipe = g => RECS().some(r => r.out === g && !r.outs && outPerPass(r) >= 1);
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
/* ---- Detail zu einem Rezept (Klick auf den Namen): Produktionsverlauf und Strategien je Stück ---- */
ui.mkSel = null;
function chainNode(g, q, seen, depth) {
  const own = ui.mk.calc === 'own', name = esc(G(g)?.name || g), r = pickRecipe(g, seen), mp = best(g, ui.hst, 'buy');
  const pad = `style="margin-left:${depth * 18}px;padding:4px 0 4px 8px;border-left:2px solid var(--bd)"`;
  if (!r) {
    const p = own ? 0 : mp;
    return `<div ${pad}>${fmt(q)}× ${name} <span class="rank">${own ? 'aus deinem Bestand' : 'Rohstoff'}</span> ${p == null ? '<span class="u">Preis fehlt</span>' : '<span class="rank">' + money(q * p) + '</span>'}</div>`;
  }
  const passes = q / outPerPass(r);
  return `<div ${pad}><b>${fmt(q)}× ${name}</b> <span class="rank">← ${fmt(passes)} Durchg. ${esc(recName(r))} (${esc(r.where || '')}, ${fmtT(passes * r.secs)}${r.fee ? ', Gebühr ' + money(passes * r.fee) : ''})${mp == null ? '' : ' · Marktpreis ' + money(q * mp)}</span></div>` + r.ing.map(i => chainNode(i.good, passes * i.qty, [...seen, g], depth + 1)).join('');
}
function mkDetail(r) {
  if (!r) return '';
  const os = outsOf(r), outs = os.map(o => o.good);
  let h = `<div class="card" id="mk-detail" style="border:2px solid var(--ac);scroll-margin-top:70px"><div class="row"><b style="font-size:1.1rem">${esc(recName(r))}</b><button class="d" data-act="mkSel" data-id="${esc(r.id)}" style="margin-left:auto">Schließen</button></div>`;
  h += `<h3 style="margin:8px 0 4px">Produktionsverlauf je Durchgang</h3><div style="padding:4px 0"><b>${os.map(o => fmt(o.qty) + '× ' + esc(G(o.good)?.name || o.good)).join(', ')}</b> <span class="rank">← 1 Durchg. ${esc(r.where || '')}, ${fmtT(r.secs)}${r.fee ? ', Gebühr ' + money(r.fee) : ''}</span></div>${r.ing.map(i => chainNode(i.good, i.qty, outs, 1)).join('')}`;
  if (!r.outs) {
    const {rows, a} = analysisRows(r.out), ok = rows.filter(x => x.net != null).sort((x, y) => y.net - x.net), top = ok[0], rawRow = rows[0];
    const cell = v => v == null ? '<span class="u">–</span>' : money(v);
    h += `<h3 style="margin:14px 0 4px">Was bringt am meisten? (je Stück, ohne Mengenabschlag)</h3>`
      + (top ? `<div><b>Am besten:</b> ${esc(top.name.replace(/^\w+\.\s*/, ''))}, Reingewinn ${gain(Math.round(top.net), ' Cr')} je Stück${top !== rawRow && rawRow.net != null ? ` (${money(top.net - rawRow.net)} mehr als die Rohstoffe zu verkaufen)` : top === rawRow ? '. Weiterverarbeiten lohnt sich hier nicht.' : ''}</div>` : '<div class="hint">Für diese Kette fehlen Preise.</div>')
      + `<div class="tw"><table style="min-width:620px"><thead><tr><th>Strategie</th><th>Erlös</th><th>Kosten</th><th>Reingewinn</th><th>Gewinn/Min</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.name)}<br><span class="rank">${x.miss.length ? '<span class="u">Preis fehlt: ' + esc(x.miss.join(', ')) + '</span>' : esc(x.note)}</span></td><td>${cell(x.rev)}</td><td>${cell(x.cost)}</td><td>${gain(x.net == null ? null : Math.round(x.net), ' Cr', '–')}</td><td>${gain(x.perMin == null ? null : Math.round(x.perMin), ' Cr', '–')}</td></tr>`).join('')}</tbody></table></div>`
      + `<div class="sub">Rohmaterial je Stück: ${Object.entries(a.raw).map(([g, q]) => `${fmt(q)}× ${esc(G(g)?.name || g)}`).join(', ') || '–'}. Gebühren ${money(a.fee)}, Herstellzeit ${fmtT(a.secs)} auf einem Platz. Abbau und Reise sind nicht eingerechnet. Für deinen echten Bestand mit Mengenabschlag: Tab „Mein Inventar“, Bereich „Verarbeiten“.</div>`;
  }
  return h + '</div>';
}

/* ---- Herstellen ---- */
/* Ausbeute: Raffinerie 90 %, Schmelze an Bord 70 %, abgerundet je Durchgang (laut Wiki/Bordbuch).
   Umschalter (Herstellen, Mein Inventar): raff = Raffinerie 90 %, bord = Schmelze an Bord 70 %, voll = volle Menge 100 % */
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
/* Umschalter für die Ausbeute (gleiche Einstellung in Herstellen und Mein Inventar) */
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
/* Rechenart der Rezepttabelle:
   'step'  = nur dieser Schritt, Zutaten werden gekauft (oder nach „Zutaten-Quelle“)
   'own'   = Zutaten aus deinem Bestand (0 Cr), es zählen nur Gebühren und Zeit
   'chain' = ganze Kette: alle Vorprodukte selbst hergestellt, nur die Grundstoffe gekauft; Zeit und Gebühren aller Schritte */
ui.mk = {calc: 'step', maxIng: 0, q: '', where: ''};
function chainOf(r) {
  const a = newAcc();
  for (const i of r.ing) expand(i.good, i.qty, [r.out], a);
  const n = outPerPass(r), rv = valueOf(a.raw, 'buy');
  return {a, n, cost: rv.miss.length ? null : (rv.s + a.fee + (r.fee || 0)) / n, secs: (a.secs + r.secs) / n, steps: Object.keys(a.made).length + 1, miss: rv.miss};
}
/* Anlage, auf der ein Rezept läuft (Raffinerie/Bordschmelze je nach Ausbeute-Umschalter) */
const effWhere = r => r.where === 'Raffinerie/Bordschmelze' ? (ymode() === 'bord' ? 'Schmelze an Bord' : 'Raffinerie') : r.where;
/* Einkauf von q Stück an einer Station ab Startpreis b0: jedes gekaufte Stück senkt das Lager, der Preis steigt mit
   √(a ÷ (a − k)), a = Normalbestand + 3 (gemessen, docs/marktmessung.md). null = mehr, als der Markt auf Lager hat. */
function buyCost(g, b0, q, s) {
  if (!(q > 0)) return 0;
  if (!qtyOn() || FIXED.has(g)) return b0 * q;
  const N = nstock(g, s); if (q > N + 1e-9) return null;
  const a = N + A_OFF;
  return b0 * 2 * Math.sqrt(a) * (Math.sqrt(a + 0.5) - Math.sqrt(a - q + 0.5));
}
/* Lohnende Menge je Marktbesuch: verkaufen senkt den Preis (Mengenabschlag), Zutaten kaufen hebt ihn.
   Sucht die Stückzahl mit dem höchsten Gesamtgewinn, höchstens bis der Markt satt ist oder eine Zutat ausverkauft ist.
   buy = {Ware: Stück je Endprodukt} (gekauft, Preis steigt), lin = feste Kosten je Stück (Gebühren, selbst hergestellt) */
function bestQty(g, p0, buy, lin) {
  const res = {n: 0, tot: 0, why: 'kein Gewinn', rev: 0, cost: 0};
  if (!(p0 > 0)) return res;
  const bs = Object.entries(buy).map(([x, k]) => ({x, k, b0: best(x, ui.hst, 'buy'), lim: qtyOn() ? nstock(x) / k : Infinity}));
  if (bs.some(b => b.b0 == null)) return res;
  const D = qtyOn() ? depth(g, p0) : Infinity, bl = bs.reduce((m, b) => b.lim < m.lim ? b : m, {lim: Infinity});
  const cap = Math.max(0, Math.floor(Math.min(D, bl.lim, 1000) + 1e-9));
  for (let n = 1; n <= cap; n++) {
    const rev = sellRev(g, p0, n).rev; let cost = lin * n;
    for (const b of bs) cost += buyCost(b.x, b.b0, b.k * n);
    if (rev - cost > res.tot + 1e-9) Object.assign(res, {n, tot: rev - cost, rev, cost});
  }
  if (!res.n) return res;
  res.why = res.n < cap ? 'mehr senkt den Gewinn' : cap >= 1000 ? 'ohne Grenze' : bl.lim <= D ? `dann ist ${G(bl.x)?.name || bl.x} im Markt aus (${fmt(nstock(bl.x))} auf Lager${NSTOCK[bl.x] || (state.nstock && state.nstock[bl.x] > 0) ? '' : ', angenommen'})` : 'dann ist der Markt satt';
  return res;
}
function recRows(calc = 'step') {
  const q = (ui.mk.q || '').toLowerCase();
  return RECS().filter(r => !r.outs && recOk(r) && (!ui.mk.maxIng || r.ing.length <= ui.mk.maxIng) && (!ui.mk.where || effWhere(r) === ui.mk.where)
    && (!q || recName(r).toLowerCase().includes(q) || r.ing.some(i => (G(i.good)?.name || '').toLowerCase().includes(q)))).map(r => {
    const n = outPerPass(r), sell = best(r.out, ui.hst, 'sell'), ch = calc === 'chain' ? chainOf(r) : null;
    let cost = null, secs = n > 0 ? r.secs / n : null, buy = {}, lin = 0;
    if (ch) { cost = ch.cost; secs = ch.secs; Object.entries(ch.a.raw).forEach(([g, k]) => { buy[g] = k / n; }); lin = (ch.a.fee + (r.fee || 0)) / n; }
    else if (n > 0) {
      lin = (r.fee || 0) / n; let ok = true;
      for (const i of r.ing) {
        const m = calc === 'own' ? 'mine' : state.mode[i.good] || 'buy';
        if (m === 'buy') buy[i.good] = (buy[i.good] || 0) + i.qty / n;
        else { const c = unitCost(i.good, ui.hst, [r.out]); if (c == null) ok = false; else lin += c * i.qty / n; }
      }
      const bc = Object.entries(buy).map(([g, k]) => { const p = best(g, ui.hst, 'buy'); return p == null ? null : p * k; });
      cost = ok && bc.every(num) ? lin + bc.reduce((s, v) => s + v, 0) : null;
    }
    const profit = cost != null && sell != null ? sell - cost : null;
    const Q = cost != null && sell != null ? bestQty(r.out, sell, buy, lin) : {n: 0, tot: 0, why: 'Preise fehlen'};
    const slots = slotsOf(effWhere(r)), time = Q.n ? (ch ? ch.secs * Q.n / slots : Math.ceil(Q.n / n / slots) * r.secs) : null;
    return {r, g: G(r.out), ch, cost, sell, profit, secs, qty: Q.n, tot: Q.n ? Q.tot : null, why: Q.why, time, slots,
      perHour: Q.n && time > 0 ? Q.tot * 3600 / time : null};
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
  const calc = ui.mk.calc, chain = calc === 'chain', rows = recRows(calc), nm = g => esc(G(g)?.name || g);
  const ings = [...new Set(RECS().flatMap(r => r.ing.map(i => i.good)))].map(G).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const sel = ui.mkSel ? RECS().find(r => r.id === ui.mkSel) : null;
  const cols = [
    {k:"n", l:"Rezept", v:x => x.g.name, f:x => `<button class="lnk" data-act="mkSel" data-id="${esc(x.r.id)}" title="Produktionsverlauf und Strategien">${esc(recName(x.r))}</button> <span class="rank">${esc(effWhere(x.r))}, ${fmtT(x.r.secs)}, ${outPerPass(x.r)} Stk./Durchg.${x.r.fee ? ', Gebühr ' + money(x.r.fee) : ''}</span>`
      + (x.ch ? `<br><span class="rank">${x.ch.steps === 1 ? 'nur dieser Schritt' : `Kette ${fmt(x.ch.steps)} Schritte: ${Object.keys(x.ch.a.made).map(nm).join(' → ')} → ${esc(x.g.name)}`} · kaufen je Stück: ${Object.entries(x.ch.a.raw).map(([g, q]) => fmt(Math.round(q / x.ch.n * 100) / 100) + '× ' + nm(g)).join(', ')}</span>`
        : `<br><span class="rank">${x.r.ing.map(i => fmt(i.qty) + '× ' + nm(i.good)).join(', ')}</span>`)},
    {k:"profit", l:"1. Stück", v:x => x.profit, f:x => x.profit == null ? `<span class="u">Preise fehlen</span>` : gain(Math.round(x.profit), " Cr") + `<br><span class="rank">${money(x.cost)} → ${money(x.sell)}</span>`},
    {k:"qty", l:"Lohnende Menge", v:x => x.qty, f:x => x.qty ? `<b>${fmt(x.qty)} Stück</b><br><span class="rank">${esc(x.why)}</span>` : `<span class="u">${esc(x.why)}</span>`},
    {k:"tot", l:"Gewinn je Marktbesuch", v:x => x.tot, f:x => x.tot == null ? '<span class="u">–</span>' : gain(Math.round(x.tot), " Cr")},
    {k:"time", l:"Zeit dafür", v:x => x.time, f:x => x.time == null ? '–' : fmtT(x.time) + `<br><span class="rank">${x.slots} Plätze</span>`},
    {k:"perHour", l:"Gewinn/Std", v:x => x.perHour, f:x => gain(x.perHour == null ? null : Math.round(x.perHour), " Cr")}
  ];
  const calcs = [['step', 'Zutaten kaufen (nur dieser Schritt)'], ['own', 'Zutaten aus meinem Bestand (0 Cr)'], ['chain', 'Ganze Kette (Vorprodukte selbst herstellen)']];
  const wh = [['', 'Alle'], ['Fabrik', 'Fabrik'], ['Raffinerie', 'Raffinerie'], ['Schmelze an Bord', 'Schmelze an Bord'], ['Labor', 'Labor']];
  const nOpt = [ui.tier, ui.loc !== LOC_DEF, ui.mk.where, ui.mk.maxIng].filter(Boolean).length + ings.filter(g => (state.mode[g.id] || 'buy') !== 'buy').length;
  const expl = {step: 'Zutaten werden zum Kaufpreis gekauft (eingetragen, sonst ' + fmt(buyPct()) + ' % vom Grundpreis). Jedes gekaufte Stück macht die nächste Zutat teurer.',
    own: 'Die Zutaten hast du schon (zum Beispiel selbst abgebaut). Es zählen nur Gebühren und Zeit.',
    chain: 'Alle Vorprodukte stellst du selbst her, gekauft werden nur die Grundstoffe. Zeit und Gebühren aller Schritte zählen mit. Das Erzschmelzen ist nicht enthalten (siehe Schmelzrezepte unten).'}[calc] || '';
  return mineCard() + `<div class="card"><div class="row">
  <label>Suche<input data-mk="q" type="search" value="${esc(ui.mk.q || '')}" placeholder="Produkt oder Zutat…"></label>
  <label>Rechnung<select data-mk="calc">${calcs.map(([v, l]) => `<option value="${v}"${calc === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
  ${ySel()}<label>Preisbasis<select data-hst><option value="*">Beste Preise (alle Stationen)</option>${opts(state.stations, ui.hst)}</select></label></div>
  <div class="sub">${expl} <b>Lohnende Menge</b> = so viele Stück bringen auf einem Markt den meisten Gewinn: Mit jedem verkauften Stück fällt der Preis (gemessene Marktformel), bis der Markt satt ist. Danach musst du warten, bis sich das Lager erholt. Gewinn/Std gilt für diese Menge, mit allen Plätzen der Anlage gleichzeitig. <b>1. Stück</b> = Gewinn, Kosten → Verkaufspreis für das erste Stück. Namen anklicken für den Produktionsverlauf.</div>
  <details class="fold sub-fold"${ui.open?.mkopt ? ' open' : ''} data-fold="mkopt"><summary><b>Mehr Optionen</b> <span class="rank">${nOpt ? fmt(nOpt) + ' aktiv' : 'Stufe, Standort, Anlage, Zutaten-Quelle'}</span></summary>
  <div class="row">${tierBar()}<label>Anlage<select data-mk="where">${wh.map(([v, l]) => `<option value="${v}"${ui.mk.where === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Rezepte<select data-mk="maxIng"><option value="0">Alle</option>${[1, 2, 3].map(n => `<option value="${n}"${ui.mk.maxIng === n ? ' selected' : ''}>Einfach: höchstens ${n} Zutat${n > 1 ? 'en' : ''}</option>`).join('')}</select></label></div>
  <div class="sub"><b>Zutaten-Quelle je Ware</b> (gilt bei „Zutaten kaufen“): „Selbst abbauen“ = 0 Cr, „Herstellen“ = über das günstigste Rezept.</div>
  <div class="row srcgrid">${ings.map(g => `<label>${esc(g.name)}<select data-mode="${g.id}">
    <option value="buy"${(state.mode[g.id] || "buy") === "buy" ? " selected" : ""}>Kaufen</option>
    <option value="mine"${state.mode[g.id] === "mine" ? " selected" : ""}>Selbst abbauen (0 Cr)</option>
    ${RECS().some(r => outsOf(r).some(o => o.good === g.id)) ? `<option value="make"${state.mode[g.id] === "make" ? " selected" : ""}>Herstellen</option>` : ""}
  </select></label>`).join("")}</div></details></div>` + mkDetail(sel) + (rows.length ? tbl(cols, rows, "make") : `<div class="hint">Kein Rezept passt zu Suche und Optionen.</div>`) + smeltTable();
}
