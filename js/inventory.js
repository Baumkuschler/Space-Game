/* Tab Mein Inventar: Bestand, Verarbeiten (Simplex, Produktionsplan), Inventar-OCR */
"use strict";
/* ---- Inventar-Planer: maximaler Gewinn aus dem Bestand (lineare Optimierung + ganzzahlige Durchgänge) ---- */
const ALIAS = {'Kohlenstoff-Chondrit': 'Kohlenstoff-Erz', 'Helium-3-Eis': 'Helium-3-Erz', 'Großes Schrottteil': 'Große Schrottteile'};
function ocrCands() { return [...state.goods, ...Object.entries(ALIAS).map(([a, t]) => G(t) && {...G(t), name: a}).filter(Boolean)]; }
ui.inv = {pb: 'sell', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}};
ui.invOcr = null; ui.invBusy = false;
const fmtT = s => s >= 3600 ? fmt(s / 3600) + ' Std' : s >= 60 ? fmt(s / 60) + ' Min' : fmt(s) + ' s';
/* Verkaufspreis (1. Stück): eigener Wert, sonst je nach Preisbasis der beste eingetragene Verkaufspreis
   oder der geschätzte Verkaufspreis (Anteil vom Wiki-Grundpreis), zuletzt der Durchschnitt deiner Einträge */
function invPrice(g) {
  state.base = state.base || {};
  if (state.base[g] > 0) return state.base[g];
  if (ui.inv.pb === 'market') {
    const v = state.stations.map(s => (state.prices[g + '|' + s.id] || {}).sell).filter(p => p > 0);
    if (v.length) return Math.max(...v);
  }
  if (REF[g]) return sellEst(g);
  const all = Object.entries(state.prices).filter(([k, p]) => k.startsWith(g + '|') && p.sell > 0).map(([, p]) => p.sell);
  return all.length ? all.reduce((a, b) => a + b, 0) / all.length : null;
}
/* Simplex (Bland-Regel): max c·x mit A·x ≤ b, x ≥ 0, b ≥ 0 */
function simplex(c, A, b) {
  const m = A.length, n = c.length, W = n + m + 1;
  const T = A.map((row, i) => { const r = new Float64Array(W); r.set(row); r[n + i] = 1; r[W - 1] = b[i]; return r; });
  const z = new Float64Array(W); for (let j = 0; j < n; j++) z[j] = -c[j];
  const basis = Array.from({length: m}, (_, i) => n + i);
  for (let it = 0; it < 20000; it++) {
    let p = -1; for (let j = 0; j < W - 1; j++) if (z[j] < -1e-9) { p = j; break; }
    if (p < 0) break;
    let q = -1, bestR = Infinity;
    for (let i = 0; i < m; i++) if (T[i][p] > 1e-9) { const r = T[i][W - 1] / T[i][p]; if (r < bestR - 1e-12 || (Math.abs(r - bestR) <= 1e-12 && q >= 0 && basis[i] < basis[q])) { bestR = r; q = i; } }
    if (q < 0) return null;
    const pv = T[q][p]; for (let j = 0; j < W; j++) T[q][j] /= pv;
    for (let i = 0; i < m; i++) if (i !== q && Math.abs(T[i][p]) > 1e-12) { const f = T[i][p]; for (let j = 0; j < W; j++) T[i][j] -= f * T[q][j]; }
    const f = z[p]; for (let j = 0; j < W; j++) z[j] -= f * T[q][j];
    basis[q] = p;
  }
  const x = new Float64Array(n); basis.forEach((bv, i) => { if (bv < n) x[bv] = T[i][W - 1]; });
  return x;
}
/* lam = Wert deiner Zeit in Cr je Sekunde Anlagenzeit: 0 = maximaler Gewinn, Infinity = nichts verarbeiten */
/* maxDepth = wie weit verarbeitet wird: 1 = nur Rezepte direkt aus dem Bestand, 2 = auch deren Produkte weiter usw. */
/* opt.skip = Rezepte, die nicht verwendet werden dürfen; opt.quick = ohne Ablauf-Simulation (nur Gewinn) */
function planInv(lam = 0, maxDepth = Infinity, opt = {}) {
  state.inv = state.inv || {}; state.base = state.base || {};
  const inv = {}, cache = {};
  for (const [g, q] of Object.entries(state.inv)) if (q > 0 && G(g)) inv[g] = q;
  const pr = g => (g in cache ? cache[g] : (cache[g] = invPrice(g)));
  const wh = ui.inv.wh, pool = new Set(RECS().filter(r => r.ing.length && recOk(r) && wh[r.where] !== false && outsOf(r).some(o => o.qty > 0) && !(opt.skip && opt.skip.has(r)) && (!opt.only || opt.only === r)));
  const avail = new Set(Object.keys(inv)), use = [];
  /* Stufe je Rezept: 1 + höchste Stufe seiner Zutaten (Bestand = Stufe 0) */
  const lay = new Map(Object.keys(inv).map(g => [g, 0])), rlay = new Map();
  for (let grew = true; grew;) { grew = false; for (const r of [...pool]) if (r.ing.every(i => avail.has(i.good))) {
    const d = 1 + Math.max(...r.ing.map(i => lay.get(i.good)));
    if (d > maxDepth) continue;
    pool.delete(r); use.push(r); rlay.set(r, d);
    outsOf(r).forEach(o => { if (o.qty > 0) { avail.add(o.good); if (!lay.has(o.good) || lay.get(o.good) > d) lay.set(o.good, d); } }); grew = true; } }
  const depthMax = Math.max(0, ...rlay.values());
  if (!(lam < Infinity)) use.length = 0;
  const goods = [...avail], gi = Object.fromEntries(goods.map((g, i) => [g, i]));
  const xr = new Map();
  if (use.length) {
    /* Verkauf in Stufen: je Ware bis zu SEG Abschnitte bis zur Markttiefe, jeder mit seinem Durchschnittspreis.
       Der Erlös ist konkav, daher füllt das LP die teuren Abschnitte zuerst (Mengenabschlag exakt an den Stufengrenzen). */
    const SEG = 6, tr = [];
    for (const g of goods) {
      const p0 = pr(g); if (p0 == null) continue;
      const D = qtyOn() ? depth(g, p0) : Infinity, lin = !isFinite(D) || !(MINP[g] && MINP[g] < p0);
      if (lin) { tr.push({g, p: p0, cap: Infinity}); continue; }
      for (let k = 0; k < SEG; k++) { const a = sellRev(g, p0, D * k / SEG).rev, b = sellRev(g, p0, D * (k + 1) / SEG).rev; tr.push({g, p: (b - a) / (D / SEG), cap: D / SEG}); }
    }
    const nv = use.length + tr.length, caps = tr.map((t, k) => [t, k]).filter(([t]) => isFinite(t.cap));
    const A = [...goods.map(() => new Float64Array(nv)), ...caps.map(() => new Float64Array(nv))];
    use.forEach((r, j) => { r.ing.forEach(i => { A[gi[i.good]][j] += i.qty; }); outsOf(r).forEach(o => { A[gi[o.good]][j] -= o.qty; }); });
    tr.forEach((t, k) => { A[gi[t.g]][use.length + k] = 1; });
    caps.forEach(([, k], i) => { A[goods.length + i][use.length + k] = 1; });
    const mph = opt.minPh ?? planInv.minPh ?? 0;
    const c = [...use.map(r => -(r.fee || 0) - lam * (r.secs || 0) / slotsOf(r.where) - mph / 3600 * (r.secs || 0)), ...tr.map(t => t.p)];
    const x = simplex(c, A, [...goods.map(g => inv[g] || 0), ...caps.map(([t]) => t.cap)]);
    if (!x) return {error: true};
    use.forEach((r, j) => xr.set(r, x[j]));
  }
  /* Reihenfolge: Erzeuger vor Verbrauchern */
  const indeg = new Map(use.map(r => [r, 0])), next = new Map(use.map(r => [r, []]));
  for (const a of use) for (const b of use) if (a !== b && outsOf(a).some(o => o.qty > 0 && b.ing.some(i => i.good === o.good))) { next.get(a).push(b); indeg.set(b, indeg.get(b) + 1); }
  const order = [], queue = use.filter(r => !indeg.get(r));
  while (queue.length) { const r = queue.shift(); order.push(r); for (const b of next.get(r)) { indeg.set(b, indeg.get(b) - 1); if (!indeg.get(b)) queue.push(b); } }
  use.forEach(r => { if (!order.includes(r)) order.push(r); });
  /* ganzzahlige Durchgänge anhand des tatsächlichen Bestands */
  const stock = {...inv}, passes = new Map(), cons = {}, prod = {};
  const maxK = r => Math.min(...r.ing.map(i => Math.floor((stock[i.good] || 0) / i.qty + 1e-9)));
  const run = (r, k) => { r.ing.forEach(i => { stock[i.good] -= i.qty * k; cons[i.good] = (cons[i.good] || 0) + i.qty * k; }); outsOf(r).forEach(o => { stock[o.good] = (stock[o.good] || 0) + o.qty * k; prod[o.good] = (prod[o.good] || 0) + o.qty * k; }); passes.set(r, (passes.get(r) || 0) + k); };
  for (const r of order) { const k = Math.min(Math.floor((xr.get(r) || 0) + 1e-6), maxK(r)); if (k > 0) run(r, k); }
  /* Rundungsreste: vom LP genutzte Rezepte bis zur aufgerundeten LP-Menge auffüllen */
  for (let n = 0; n < 3; n++) for (const r of order) { const k = Math.min(maxK(r), Math.ceil((xr.get(r) || 0) - 1e-6) - (passes.get(r) || 0)); if (k > 0) run(r, k); }
  const plan = order.filter(r => passes.get(r)).map(r => ({r, k: passes.get(r)}));
  const fees = plan.reduce((s, p) => s + p.k * (p.r.fee || 0), 0);
  const sells = Object.entries(stock).filter(([, q]) => q > 1e-9).map(([g, q]) => { const s = sellRev(g, pr(g), q); return {g, q, p: pr(g), rev: s.rev, avg: s.avg, last: s.last, left: q - s.sold}; }).sort((a, b) => (b.rev || 0) - (a.rev || 0));
  const secs = {}; plan.forEach(p => { secs[p.r.where] = (secs[p.r.where] || 0) + p.k * p.r.secs; });
  const gross = sells.reduce((s, x) => s + (x.rev || 0), 0);
  const seq = Object.values(secs).reduce((a, b) => a + b, 0), sim = opt.quick ? {time: 0, fac: {}, span: []} : simPlan(plan, inv);
  const planDepth = Math.max(0, ...plan.map(p => rlay.get(p.r) || 0));
  return {lam, depthMax, planDepth, rlay, span: sim.span, time: sim.time, seq, fac: sim.fac, inv, plan, fees, sells, secs, pr, cons, prod, base: Object.entries(inv).reduce((s, [g, q]) => s + (sellRev(g, pr(g), q).rev || 0), 0), gross, total: gross - fees, missing: [...new Set([...Object.keys(inv), ...sells.map(x => x.g)].filter(g => pr(g) == null))]};
}
/* Gleichzeitige Plätze je Anlage. Im Spiel (Alex, 12/2026): Fabrik und Raffinerie je 3, laufen parallel.
   Labor und Bordschmelze: Annahme, einstellbar. */
const SLOTS_DEF = {Fabrik: 3, Raffinerie: 3, Labor: 3, 'Schmelze an Bord': 1};
const slotsOf = w => { const v = (state.settings.slots || {})[w]; return v >= 1 ? Math.floor(v) : SLOTS_DEF[w] || 1; };
/* Ablauf simulieren: jeder Platz arbeitet einen Durchgang nach dem anderen ab; ein Durchgang startet, sobald seine
   Zutaten da sind (Vorprodukte zuerst). Ergebnis: Gesamtdauer, wenn alle Anlagen gleichzeitig laufen. */
function simPlan(plan, inv) {
  if (!plan.length) return {time: 0, fac: {}, span: []};
  const stock = {...inv}, left = plan.map(p => p.k), busy = {}, run = [], fac = {}, span = plan.map(() => [null, 0]);
  let t = 0, guard = 0;
  const can = p => p.r.ing.every(i => (stock[i.good] || 0) + 1e-9 >= i.qty);
  for (;;) {
    for (let i = 0; i < plan.length; i++) {
      const p = plan[i], w = p.r.where;
      while (left[i] > 0 && (busy[w] || 0) < slotsOf(w) && can(p)) {
        p.r.ing.forEach(x => { stock[x.good] -= x.qty; });
        left[i]--; busy[w] = (busy[w] || 0) + 1; run.push({end: t + (p.r.secs || 0), p, w, i});
        if (span[i][0] == null) span[i][0] = t;
      }
    }
    if (!run.length || ++guard > 200000) break;
    run.sort((a, b) => a.end - b.end);
    const nx = run[0].end;
    while (run.length && run[0].end <= nx + 1e-9) { const j = run.shift(); t = j.end; busy[j.w]--; fac[j.w] = t; span[j.i][1] = t; outsOf(j.p.r).forEach(o => { stock[o.good] = (stock[o.good] || 0) + o.qty; }); }
  }
  return {time: t, fac, span};
}
/* Kleinkram weglassen: Was bringt jeder Schritt wirklich? = Gewinn mit ihm − Gewinn, wenn das Rezept fehlt
   (das LP verteilt das Material dann neu). Schritte, die weniger als min % des Mehrgewinns bringen, fliegen raus;
   das Material geht an die besseren Rezepte oder wird verkauft. min 0 = nichts weglassen. */
function stepGain(P, maxDepth, skip) {
  return new Map(P.plan.map(p => [p.r, P.total - planInv(0, maxDepth, {skip: new Set([...skip, p.r]), quick: true}).total]));
}
function trimPlan(P, maxDepth, minPct) {
  const skip = new Set(), dropped = [], full = P.total;
  let g = stepGain(P, maxDepth, skip);
  for (let round = 0; minPct > 0 && round < 15 && P.plan.length; round++) {
    const thr = Math.max(0, P.total - P.base) * minPct / 100;
    const small = P.plan.filter(p => g.get(p.r) < thr).sort((a, b) => g.get(a.r) - g.get(b.r));
    if (!small.length) break;
    let cut = small, Q = planInv(0, maxDepth, {skip: new Set([...skip, ...cut.map(p => p.r)])});
    /* Rezepte, die sich gegenseitig ersetzen, haben einzeln kaum Wert: dann nur das kleinste weglassen */
    if (cut.length > 1 && P.total - Q.total > cut.reduce((s, p) => s + Math.max(0, g.get(p.r)), 0) + thr) { cut = [small[0]]; Q = planInv(0, maxDepth, {skip: new Set([...skip, small[0].r])}); }
    if (Q.error) break;
    cut.forEach(p => { skip.add(p.r); dropped.push({r: p.r, k: p.k, d: g.get(p.r)}); });
    P = Q; g = stepGain(P, maxDepth, skip);
  }
  return Object.assign(P, {gain: g, dropped, full});
}
/* Auswahl „mehr oder weniger verarbeiten“: Pläne für verschiedene Zeitwerte, nur solche, bei denen mehr Zeit auch mehr Gewinn bringt */
/* Top-Liste: jedes Produkt, das direkt aus dem Bestand geht, für sich allein gerechnet (beste Menge nach Marktformel,
   Material begrenzt). Sortiert nach Cr je Stunde Anlagenzeit auf einem Platz. */
function topProducts(n = 10) {
  const inv = state.inv || {}, wh = ui.inv.wh, out = [];
  for (const r of RECS()) {
    if (!r.ing.length || !recOk(r) || wh[r.where] === false || !r.ing.every(i => inv[i.good] > 0) || !outsOf(r).some(o => o.qty > 0)) continue;
    const P = planInv(0, 1, {only: r, quick: true, minPh: 0}); if (P.error || !P.plan.length) continue;
    const k = P.plan[0].k, g = P.total - P.base, t = k * (r.secs || 0);
    if (!(g > 0)) continue;
    const gone = r.ing.find(i => !((P.sells.find(x => x.g === i.good)?.q || 0) >= i.qty - 1e-9));
    out.push({r, k, gain: g, t, ph: t > 0 ? g / t * 3600 : Infinity, why: gone ? 'nicht genug ' + (G(gone.good)?.name || gone.good) + ' für mehr' : 'mehr drückt den Verkaufspreis zu stark'});
  }
  return out.sort((a, b) => b.ph - a.ph);
}
const invMinPct = () => { const v = ui.inv.min ?? state.settings.invMin; return v == null || v === '' || !isFinite(+v) ? 1 : +v; };
/* Mindest-Cr/Std: jede Sekunde Anlagenzeit kostet minPh/3600 Cr. Dann nimmt das LP nur Schritte, die mehr als das je
   Platz-Stunde bringen, und maximiert den Gewinn darüber hinaus. 0 = maximaler Gesamtgewinn. */
const invMinPh = () => { const v = +state.settings.minPh; return v > 0 ? v : 0; };
function invOptions() {
  planInv.minPh = invMinPh();
  try { return invOptions0(); } finally { planInv.minPh = 0; }
}
function invOptions0() {
  /* Stufen nach Verarbeitungstiefe: 0 = alles direkt verkaufen, 1 = nur erste Verarbeitung, … bis zum Endprodukt.
   Eine Stufe erscheint nur, wenn sie mehr Reinerlös bringt als die vorige. */
  const top = planInv(0);
  if (top.error) return {error: true};
  const out = [planInv(0, 0)], minPct = invMinPct();
  for (let d = 1; d <= top.depthMax; d++) {
    let p = d === top.depthMax ? top : planInv(0, d);
    if (p.error) return {error: true};
    p = trimPlan(p, d === top.depthMax ? Infinity : d, minPct);
    p.depth = d;
    if (p.total > out[out.length - 1].total + Math.max(1, Math.abs(out[out.length - 1].total) * 0.002)) out.push(p);
  }
  out[0].depth = 0;
  return out;
}
/* Inventar-Screenshot auslesen */
async function ocrText(blob) {
  const T = await loadTess();
  let img = blob;
  try { const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bmp.width * 2; c.height = bmp.height * 2; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); img = c; } catch (e) {}
  const logger = m => { const el = document.getElementById('inv-status'); if (el) el.textContent = 'Screenshot wird ausgelesen…' + (m.status === 'recognizing text' ? ' ' + Math.round(m.progress * 100) + ' %' : ''); };
  const res = await Promise.race([T.recognize(img, 'deu', {logger}), new Promise((_, no) => setTimeout(() => no(new Error('Zeitüberschreitung')), 120000))]);
  return res.data.text;
}
function invParse(text) {
  const acc = {};
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const m = matchGood(line);
    if (!m) continue;
    let nums = ocrNums(line.slice(m.end));
    if (!nums.length) nums = ocrNums(line.slice(0, m.start));
    const q = nums.length ? Math.round(nums[0]) : 0;
    if (q > 0) acc[m.g.id] = (acc[m.g.id] || 0) + q;
  }
  return Object.entries(acc).map(([good, qty]) => ({good, qty, on: true}));
}
/* ---- Raster-Inventar: Vorverarbeitung, Wort-Boxen, Zuordnung Name ↔ Menge darüber ---- */
ui.invLog = []; ui.invRaw = ''; ui.invWords = ''; ui.invNote = {}; ui.invMsg = '';
const invLog = m => { ui.invLog.push(new Date().toLocaleTimeString('de-DE') + '  ' + m); };
/* Skalieren (2–3×), Graustufen, invertieren, Kontrast erhöhen */
async function prepImage(blob) {
  const bmp = await createImageBitmap(blob), f = Math.max(1, Math.min(3, 5000 / Math.max(bmp.width, bmp.height)));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
  const ctx = c.getContext('2d', {willReadFrequently: true}); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const im = ctx.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const g = 255 - (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (g - 128) * 2.2 + 128)); }
  ctx.putImageData(im, 0, 0);
  return {c, f, w: bmp.width, h: bmp.height};
}
function ocrWords(d) {
  if (d.words && d.words.length) return d.words;
  const out = []; (d.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => (l.words || []).forEach(w => out.push(w)))));
  return out;
}
const wnorm = s => s.toLowerCase().replace(/[\u0131\u00ed\u00ec\u00ee\u00ef]/g, 'i').replace(/[^a-zäöüß0-9]/g, '').replace(/[1l]/g, 'i').replace(/0/g, 'o');
function numOf(t) {
  t = t.replace(/^[^\dOolI|]+|[^\dOolI|]+$/g, '');
  if (!t || !/\d/.test(t.replace(/[OolI|.,]/g, ''))) return null;
  const s = t.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1');
  if (!/^[\d.,]+$/.test(s)) return null;
  const q = parseInt(s.replace(/[.,]/g, ''), 10);
  return q > 0 ? q : null;
}
function gridParse(words) {
  const W = words.filter(w => w && w.text && w.text.trim() && w.bbox).map(w => { const b = w.bbox; return {t: w.text.trim(), conf: w.confidence || 0, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, h: b.y1 - b.y0}; });
  ui.invWords = W.slice(0, 200).map(w => w.t + ' · ' + Math.round(w.conf) + ' · ' + Math.round(w.cx) + ',' + Math.round(w.cy)).join('\n');
  if (!W.length) return [];
  const hs = W.map(w => w.h).sort((a, b) => a - b), mh = hs[Math.floor(hs.length / 2)] || 20, rows = [];
  [...W].sort((a, b) => a.cy - b.cy).forEach(w => { const r = rows.find(r => Math.abs(r.cy - w.cy) < mh * 0.6); if (r) { r.w.push(w); r.cy = r.w.reduce((s, x) => s + x.cy, 0) / r.w.length; } else rows.push({cy: w.cy, w: [w]}); });
  rows.forEach(r => r.w.sort((a, b) => a.x0 - b.x0));
  const cands = ocrCands().map(g => ({g, n: wnorm(g.name)})).filter(c => c.n.length >= 3), found = [];
  for (const r of rows) for (let i = 0; i < r.w.length; i++) {
    let txt = '';
    for (let j = i; j < Math.min(r.w.length, i + 4); j++) {
      if (j > i && r.w[j].x0 - r.w[j - 1].x1 > mh) break;
      txt += r.w[j].t;
      const n = wnorm(txt);
      if (n.length < 3) continue;
      for (const c of cands) {
        if (Math.abs(c.n.length - n.length) > 2) continue;
        const d = lev(c.n, n);
        if (d <= Math.floor(c.n.length * 0.25)) found.push({g: c.g, d, len: c.n.length, ws: r.w.slice(i, j + 1)});
      }
    }
  }
  found.sort((a, b) => b.len - a.len || a.d - b.d || b.ws.length - a.ws.length);
  const used = new Set(), names = [];
  for (const m of found) {
    if (m.ws.some(w => used.has(w))) continue;
    m.ws.forEach(w => used.add(w));
    m.raw = m.ws.map(w => w.t).join(' '); m.x0 = Math.min(...m.ws.map(w => w.x0)); m.x1 = Math.max(...m.ws.map(w => w.x1)); m.y0 = Math.min(...m.ws.map(w => w.y0)); m.y1 = Math.max(...m.ws.map(w => w.y1));
    m.cx = (m.x0 + m.x1) / 2; m.cy = (m.y0 + m.y1) / 2; names.push(m);
  }
  const nums = W.filter(w => !used.has(w)).map(w => ({w, q: numOf(w.t)})).filter(x => x.q);
  const dxs = [];
  for (const a of names) { let bd = Infinity; for (const b of names) if (b !== a && Math.abs(b.cy - a.cy) < mh && b.cx > a.cx) bd = Math.min(bd, b.cx - a.cx); if (bd < Infinity) dxs.push(bd); }
  dxs.sort((a, b) => a - b);
  const pitch = dxs.length ? dxs[Math.floor(dxs.length / 2)] : (names.length ? 1.5 * Math.max(...names.map(n => n.x1 - n.x0)) : 100);
  const pairs = [];
  for (const m of names) for (const n of nums) {
    const dy = m.y0 - n.w.y1, dx = Math.abs(n.w.cx - m.cx);
    if (n.w.cy < m.cy && dy > -mh * 0.5 && dy < pitch * 1.4 && dx < pitch * 0.65) pairs.push({m, n, s: dy / pitch + 0.8 * dx / pitch});
  }
  pairs.sort((a, b) => a.s - b.s);
  const um = new Set(), un = new Set();
  for (const p of pairs) if (!um.has(p.m) && !un.has(p.n)) { um.add(p.m); un.add(p.n); p.m.q = p.n.q; p.m.nraw = p.n.w.t; }
  invLog(W.length + ' Wörter, ' + rows.length + ' Zeilen, ' + names.length + ' Namen, ' + nums.length + ' Zahlen, Kachelabstand ≈ ' + Math.round(pitch) + ' px');
  const acc = {};
  for (const m of names) {
    const e = acc[m.g.id] || (acc[m.g.id] = {good: m.g.id, qty: 0, on: true, note: ''});
    if (m.q) e.qty += m.q; else { e.qty += 1; e.note = 'Menge nicht erkannt (1 angenommen)'; }
    invLog('✔ ' + m.g.name + ' ← „' + m.raw + '“, Menge ' + (m.q ? m.q + ' („' + m.nraw + '“)' : 'nicht gefunden'));
  }
  return Object.values(acc);
}
/* ---- Kachel-Inventar: Namen und Mengen ausschneiden, vergr\u00f6\u00dfern und einzeln lesen ---- */
function gGray(d, n) { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]; return g; }
/* Zeilenb\u00e4nder: Bereiche, in denen helle Pixel liegen (Icons = hohe B\u00e4nder, Namen = flache B\u00e4nder darunter) */
function gBands(g, W, H, T) {
  const out = []; let s = -1;
  for (let y = 0; y <= H; y++) {
    let c = 0; if (y < H) for (let x = 0; x < W; x++) if (g[y * W + x] > T) c++;
    if (c > 2 && s < 0) s = y;
    else if (c <= 2 && s >= 0) { if (out.length && s - 1 - out[out.length - 1][1] <= 2 && false) {} out.push([s, y - 1]); s = -1; }
  }
  const m = []; for (const b of out) { if (m.length && b[0] - m[m.length - 1][1] <= 3) m[m.length - 1][1] = b[1]; else m.push([...b]); }
  return m;
}
function gColRuns(g, W, y0, y1, T, gap) {
  const runs = []; let s = -1, p = -1;
  for (let x = 0; x < W; x++) {
    let on = false; for (let y = y0; y <= y1 && !on; y++) if (g[y * W + x] > T) on = true;
    if (!on) continue;
    if (s < 0) { s = p = x; } else if (x - p > gap) { runs.push([s, p]); s = p = x; } else p = x;
  }
  if (s >= 0) runs.push([s, p]);
  return runs.filter(r => r[1] - r[0] >= 5);
}
/* Ausschnitt: Kontrast strecken, invertieren (dunkle Schrift auf hell), bilinear vergr\u00f6\u00dfern, Rand; bin = schwarz/wei\u00df */
function gCrop(g, W, H, x0, y0, x1, y1, s, bin) {
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, v = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) v[y * w + x] = g[(y0 + y) * W + x0 + x];
  const so = Float32Array.from(v).sort(), lo = so[Math.floor(so.length * 0.02)], hi = so[Math.min(so.length - 1, Math.floor(so.length * 0.995))], rg = Math.max(1, hi - lo);
  const pad = Math.round(s * 3), ow = w * s + 2 * pad, oh = h * s + 2 * pad, out = new Uint8ClampedArray(ow * oh).fill(255);
  const at = (x, y) => Math.min(1, Math.max(0, (v[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))] - lo) / rg));
  const cw = t => { t = Math.abs(t); return t < 1 ? 1.5 * t * t * t - 2.5 * t * t + 1 : t < 2 ? -0.5 * t * t * t + 2.5 * t * t - 4 * t + 2 : 0; };
  for (let Y = 0; Y < h * s; Y++) for (let X = 0; X < w * s; X++) {
    const fx = (X + 0.5) / s - 0.5, fy = (Y + 0.5) / s - 0.5, ix = Math.floor(fx), iy = Math.floor(fy);
    let n = 0;
    for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) n += at(ix + i, iy + j) * cw(fx - (ix + i)) * cw(fy - (iy + j));
    n = Math.min(1, Math.max(0, n));
    let val = 255 - n * 255; if (bin) val = val >= 140 ? 255 : 0;
    out[(Y + pad) * ow + X + pad] = val;
  }
  return {data: out, w: ow, h: oh};
}
/* Name \u2192 Ware (auch abgeschnittene Namen wie \u201eKohlenstoff-Chond\u201c) */
function gMatch(txt) {
  const n = wnorm(txt || ''); if (n.length < 3) return null;
  let best = null;
  for (const c of ocrCands()) {
    const cn = wnorm(c.name); if (cn.length < 3) continue;
    let d = Math.abs(cn.length - n.length) <= 3 ? lev(cn, n) : 99;
    if (n.length >= 7 && n.length < cn.length) d = Math.min(d, lev(cn.slice(0, n.length), n) + 1);
    if (d <= Math.floor(Math.max(cn.length, n.length) * 0.25) && (!best || d < best.d || (d === best.d && cn.length > best.len))) best = {g: c, d, len: cn.length};
  }
  return best;
}
/* Mengen-Badge: einfarbig dunkles Rechteck unten rechts im Icon. Sucht die gleichf\u00f6rmige dunkle Fl\u00e4che oberhalb des Namens
   und liefert ihr Rechteck samt Farbe, damit nur die Ziffern (ohne Icon-Pixel daneben) gelesen werden. */
function gBadge(d, W, H, cx, top, h) {
  const rx0 = Math.max(0, Math.round(cx - 5.5 * h)), rx1 = Math.min(W - 1, Math.round(cx + 6.5 * h)), ry0 = Math.max(0, Math.round(top - 4.5 * h)), ry1 = Math.max(0, top - 1);
  const rw = rx1 - rx0 + 1, rh = ry1 - ry0 + 1; if (rw < 4 || rh < 4) return null;
  const N = rw * rh, P = i => 4 * ((ry0 + Math.floor(i / rw)) * W + rx0 + i % rw);
  const L = new Float32Array(N); for (let i = 0; i < N; i++) { const q = P(i); L[i] = 0.299 * d[q] + 0.587 * d[q + 1] + 0.114 * d[q + 2]; }
  const order = Array.from({length: N}, (_, i) => i).filter(i => L[i] <= 28).sort((a, b) => L[a] - L[b]);
  const done = new Uint8Array(N), gap = Math.max(1, Math.round(h * 0.2)), tol = 9;
  let best = null, tries = 0;
  for (const seed of order) {
    if (done[seed] || ++tries > 300) continue;
    const q0 = P(seed), col = [d[q0], d[q0 + 1], d[q0 + 2]], M = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const q = P(i); if (Math.abs(d[q] - col[0]) <= tol && Math.abs(d[q + 1] - col[1]) <= tol && Math.abs(d[q + 2] - col[2]) <= tol) M[i] = 1; }
    /* L\u00fccken bis gap px schlie\u00dfen (Unsch\u00e4rfe um die Ziffern trennt sonst das Badge) */
    const C = Uint8Array.from(M);
    for (let y = 0; y < rh; y++) { let last = -1; for (let x = 0; x < rw; x++) if (M[y * rw + x]) { if (last >= 0 && x - last > 1 && x - last <= gap + 1) for (let k = last + 1; k < x; k++) C[y * rw + k] = 1; last = x; } }
    for (let x = 0; x < rw; x++) { let last = -1; for (let y = 0; y < rh; y++) if (M[y * rw + x]) { if (last >= 0 && y - last > 1 && y - last <= gap + 1) for (let k = last + 1; k < y; k++) C[k * rw + x] = 1; last = y; } }
    const st = [seed], comp = []; const seen = new Uint8Array(N); seen[seed] = 1;
    let x0 = rw, x1 = -1, y0 = rh, y1 = -1;
    while (st.length) {
      const k = st.pop(), x = k % rw, y = (k - x) / rw; comp.push(k);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const nk of [x + 1 < rw ? k + 1 : -1, x > 0 ? k - 1 : -1, y + 1 < rh ? k + rw : -1, y > 0 ? k - rw : -1]) if (nk >= 0 && !seen[nk] && C[nk]) { seen[nk] = 1; st.push(nk); }
    }
    comp.forEach(k => { if (M[k]) done[k] = 1; });
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, fill = comp.length / (bw * bh);
    if (bw < 0.9 * h || bw > 9 * h || bh < 0.9 * h || bh > 3.2 * h || fill < 0.4 || bw < bh * 0.6) continue;
    /* Ziffern im Inneren: deutlich hellere Pixel im Rechteck. Ohne sie ist es Hintergrund. */
    let ink = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L[y * rw + x] > L[seed] + 45) ink++;
    if (ink < bw * bh * 0.04) continue;
    /* Badge = dunkelste solche Fl\u00e4che (Icon-Hintergr\u00fcnde sind heller) */
    const sc = -L[seed] * 1000 + comp.length;
    if (!best || sc > best.sc) { const ls = comp.filter(k => M[k]).map(k => L[k]).sort((a, b) => a - b); best = {sc, x0, x1, y0, y1, col, L: ls[Math.floor(ls.length * 0.7)]}; }
  }
  if (!best) return null;
  /* Links/rechts nachf\u00fchren: Badge-Spalten sind in den Randzeilen oben und unten dunkel (Ziffern liegen dazwischen).
     Erweitern nur bei fast gleicher Helligkeit, sonst l\u00e4uft es in den dunklen Hintergrund neben dem Icon. */
  const b = best, rows = [b.y0, b.y0 + 1, b.y1 - 1, b.y1], dkT = t => x => rows.filter(y => L[y * rw + x] <= b.L + t).length >= 2, dk = dkT(18), dx = x => L[b.y0 * rw + x] <= b.L + 8 && L[b.y1 * rw + x] <= b.L + 8, g2 = Math.max(gap, Math.round(0.8 * h));
  while (b.x0 < b.x1 && !dk(b.x0)) b.x0++;
  while (b.x1 > b.x0 && !dk(b.x1)) b.x1--;
  for (let x = b.x0 - 1, miss = 0; x >= 0 && miss <= g2; x--) if (dx(x)) { b.x0 = x; miss = 0; } else miss++;
  /* Rechts endet das Badge am Icon-Rahmen: eine helle senkrechte Linie oberhalb des Badges */
  const ya = Math.max(0, Math.round(b.y0 + ry0 - 6 * h)), yb = b.y0 + ry0 - 1, lumAt = (x, y) => { const q = 4 * (y * W + x); return 0.299 * d[q] + 0.587 * d[q + 1] + 0.114 * d[q + 2]; };
  if (yb - ya >= 3) for (let x = b.x1 + 1; x < rw && x - b.x0 < 9 * h; x++) {
    let n = 0; for (let y = ya; y <= yb; y++) if (lumAt(x + rx0, y) > 90) n++;
    if (n >= (yb - ya + 1) * 0.9) { b.x1 = Math.max(b.x1, x - 1); break; }
  }
  return {x0: b.x0 + rx0, x1: b.x1 + rx0, y0: b.y0 + ry0, y1: b.y1 + ry0, col: b.col};
}
/* Tinte im Badge = Farbabstand zur Badge-Farbe (Ziffern hell auf dunkel, auch mit farbigen Kantenpixeln) */
function gInk(d, W, H, bx) {
  const g = new Float32Array(W * H), [r, gg, b] = bx.col;
  for (let y = bx.y0; y <= bx.y1; y++) for (let x = bx.x0; x <= bx.x1; x++) { const q = 4 * (y * W + x); g[y * W + x] = Math.max(Math.abs(d[q] - r), Math.abs(d[q + 1] - gg), Math.abs(d[q + 2] - b)); }
  return g;
}
/* Gelesene Menge pr\u00fcfen: \u201e1.818\u201c oder \u201e1818\u201c, aber nicht \u201e1.18\u201c */
function qtyOf(txt) {
  txt = (txt || '').replace(/[^\d.,]/g, '').replace(/,/g, '.').replace(/^\.+|\.+$/g, '');
  if (!/^(\d{1,3}(\.\d{3})+|\d+)$/.test(txt)) return null;
  const q = parseInt(txt.replace(/\./g, ''), 10);
  return q > 0 ? q : null;
}
/* ocr(img, art) liest einen Ausschnitt: art 'name' oder 'zahl'. Gibt Zeilen mit Name, Menge und Roh-Lesungen zur\u00fcck. */
async function gridCropParse(rgba, W, H, ocr, log) {
  const g = gGray(rgba, W * H), srt = Float32Array.from(g.filter((_, i) => i % 7 === 0)).sort(), p99 = srt[Math.floor(srt.length * 0.99)] || 200;
  const T = Math.max(55, Math.min(110, p99 * 0.38)), bands = gBands(g, W, H, T);
  const maxH = Math.max(0, ...bands.map(b => b[1] - b[0] + 1));
  const tall = bands.filter(b => b[1] - b[0] + 1 >= maxH * 0.5), tiles = [];
  for (const nb of bands) {
    const h = nb[1] - nb[0] + 1;
    if (h < 4 || h > maxH * 0.3) continue;
    const up = tall.filter(t => t[1] < nb[0]).pop();
    if (!up || nb[0] - up[1] > (up[1] - up[0] + 1) * 0.6) continue;
    for (const r of gColRuns(g, W, nb[0] - 1, nb[1] + 1, T, Math.round(1.25 * h) + 1)) tiles.push({x0: r[0], x1: r[1], y0: nb[0], y1: nb[1], h});
  }
  log(bands.length + ' B\u00e4nder, ' + tiles.length + ' Kacheln gefunden (Schwelle ' + Math.round(T) + ')');
  const rows = [];
  for (const t of tiles) {
    const sc = Math.max(4, Math.min(10, Math.round(48 / t.h)));
    const reads = [];
    for (const bin of [false, true]) reads.push(await ocr(gCrop(g, W, H, t.x0 - 3, t.y0 - 2, t.x1 + 3, t.y1 + 3, sc, bin), 'name'));
    let m = null, raw = '';
    reads.forEach(r => { const x = gMatch(r); if (x && (!m || x.d < m.d)) { m = x; raw = r; } });
    if (!m) { log('? Kachel bei x=' + t.x0 + ': Name nicht erkannt (\u201e' + reads.join('\u201c / \u201e') + '\u201c)'); continue; }
    const cx = (t.x0 + t.x1) / 2, votes = {}, tried = [], bx = gBadge(rgba, W, H, cx, t.y0, t.h);
    const vote = (txt, w) => { tried.push(txt); const q = qtyOf(txt); if (q) votes[q] = (votes[q] || 0) + w; };
    if (bx) {
      /* Nur das Badge lesen: Farbabstand als Tinte, 1 px Rand nach innen (Rahmen\u00fcberlappung) */
      const ink = gInk(rgba, W, H, bx), bh = bx.y1 - bx.y0 + 1;
      for (const k of [3, 4, 5, 6]) for (const bin of [false, true]) {
        const s2 = Math.max(2, Math.round(k * 12 / bh));
        vote((await ocr(gCrop(ink, W, H, bx.x0, bx.y0, bx.x1, bx.y1, s2, bin), 'zahl')).replace(/\s+/g, ''), 1);
      }
    }
    if (!bx || !Object.keys(votes).length) for (const [da, db] of [[0, 0], [-1, 0], [0, -1]]) for (const s2b of [6, 8, 10, 12]) {
      const s2 = Math.max(2, Math.round(s2b * 7 / t.h));
      vote((await ocr(gCrop(g, W, H, Math.round(cx - 1.2 * t.h), Math.round(t.y0 - 2.9 * t.h) + da, Math.round(cx + 4.6 * t.h), Math.round(t.y0 - 1.75 * t.h) + db, s2, false), 'zahl')).replace(/\s+/g, ''), 1);
    }
    const top = Object.entries(votes).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0];
    log('\u2714 ' + m.g.name + ' \u2190 \u201e' + raw + '\u201c' + (bx ? ' [Badge ' + (bx.x1 - bx.x0 + 1) + '\u00d7' + (bx.y1 - bx.y0 + 1) + ' px]' : ' [kein Badge]') + ', Menge ' + (top ? top[0] + ' (' + top[1] + '/' + tried.length + ' Lesungen: ' + tried.join(' | ') + ')' : 'nicht lesbar (' + tried.join(' | ') + ')'));
    const total = Object.values(votes).reduce((a, b) => a + b, 0);
    rows.push({good: m.g.id, qty: top ? +top[0] : 0, tries: tried, note: top && top[1] >= 4 && top[1] >= total * 0.6 && top[1] >= tried.length * 0.6 ? '' : 'Menge unsicher, bitte pr\u00fcfen'});
  }
  return rows;
}

/* Inventar-Screenshot lesen: liefert {rows: [{good, qty, note}], text}. Wird von Mein Inventar genutzt. */
async function invOcrRead(blob, statusId) {
  invLog('Strg+V erkannt: Bild ' + (blob.type || '?') + ', ' + Math.round(blob.size / 1024) + ' KB');
  const {c, f, w, h} = await prepImage(blob);
  invLog('Vorverarbeitung: ' + w + '×' + h + ' px → ' + c.width + '×' + c.height + ' px (Faktor ' + fmt(f) + ', Graustufen, invertiert, Kontrast)');
  const T = await loadTess();
  invLog('Tesseract.js geladen');
  const logger = m => { const el = document.getElementById(statusId); if (el) el.textContent = 'Screenshot wird ausgelesen…' + (m.status === 'recognizing text' ? ' ' + Math.round(m.progress * 100) + ' %' : ''); };
  const worker = await T.createWorker('deu', 1, {logger});
  let rows = [], text = '';
  try {
    const PSM = T.PSM || {};
    /* 1. Versuch: jede Kachel einzeln ausschneiden (Name unter dem Icon, Menge im Icon) */
    try {
      const bmp = await createImageBitmap(blob), cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      const cx = cv.getContext('2d', {willReadFrequently: true}); cx.drawImage(bmp, 0, 0);
      const id = cx.getImageData(0, 0, cv.width, cv.height); let cur = '';
      const ocrCrop = async (img, art) => {
        if (cur !== art) { await worker.setParameters({tessedit_pageseg_mode: PSM.SINGLE_LINE ?? '7', tessedit_char_whitelist: art === 'zahl' ? '0123456789.' : ''}); cur = art; }
        const c2 = document.createElement('canvas'); c2.width = img.w; c2.height = img.h;
        const x2 = c2.getContext('2d'), im2 = x2.createImageData(img.w, img.h);
        for (let i = 0; i < img.w * img.h; i++) { im2.data[4 * i] = im2.data[4 * i + 1] = im2.data[4 * i + 2] = img.data[i]; im2.data[4 * i + 3] = 255; }
        x2.putImageData(im2, 0, 0);
        return (await worker.recognize(c2)).data.text.trim();
      };
      rows = (await gridCropParse(id.data, cv.width, cv.height, ocrCrop, invLog)).map(r => ({good: r.good, qty: r.qty, on: true, note: r.qty ? r.note : 'Menge nicht lesbar'}));
      text = '(Kachel-Erkennung, Einzelausschnitte)\n';
      invLog('Kachel-Erkennung: ' + rows.length + ' Items');
    } catch (e) { invLog('Kachel-Erkennung fehlgeschlagen: ' + (e && e.message || e)); rows = []; }
    await worker.setParameters({tessedit_char_whitelist: ''});
    for (const [name, mode] of rows.length ? [] : [['SPARSE_TEXT', PSM.SPARSE_TEXT ?? '11'], ['AUTO', PSM.AUTO ?? '3']]) {
      await worker.setParameters({tessedit_pageseg_mode: mode, preserve_interword_spaces: '1'});
      const t0 = Date.now();
      const d = (await Promise.race([worker.recognize(c), new Promise((_, no) => setTimeout(() => no(new Error('Zeitüberschreitung')), 120000))])).data, ws = ocrWords(d);
      invLog('Modus ' + name + ': ' + ws.length + ' Wörter in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
      text += '--- ' + name + ' ---\n' + d.text + '\n';
      rows = gridParse(ws);
      if (!rows.length) { rows = invParse(d.text); if (rows.length) invLog('Zeilenbasierte Erkennung: ' + rows.length + ' Items'); }
      if (rows.length) break;
      invLog('Keine Items in Modus ' + name);
    }
  } finally { await worker.terminate(); }
  return {rows, text};
}
async function runInvOcr(blob) {
  ui.invLog = []; ui.invRaw = ''; ui.invWords = ''; ui.invBusy = true; ui.invOcr = null;
  render();
  try {
    const {rows, text} = await invOcrRead(blob, 'inv-status');
    ui.invRaw = text; ui.invBusy = false;
    const ok = rows.filter(r => r.qty > 0), bad = rows.filter(r => !(r.qty > 0));
    if (ok.length) {
      state.inv = {}; ui.invNote = {}; (ui.open ||= {}).bestand = false;
      ok.forEach(r => { state.inv[r.good] = (state.inv[r.good] || 0) + r.qty; if (r.note) ui.invNote[r.good] = r.note; });
      ui.invMsg = bad.length ? 'Menge nicht lesbar bei: ' + bad.map(r => G(r.good)?.name || r.good).join(', ') + ' \u2013 bitte unten eintragen.' : '';
      save(); render();
      toast(ok.length + ' Positionen erkannt und berechnet' + (bad.length ? ' \u2013 ' + bad.length + ' ohne lesbare Menge' : ''));
    } else { ui.invMsg = 'Keine Items automatisch erkannt \u2013 bitte unten manuell eintragen.'; render(); toast(ui.invMsg); }
  } catch (e) {
    invLog('FEHLER: ' + (e && e.message || e));
    ui.invBusy = false; render();
    toast('Texterkennung nicht möglich (' + (e && e.message || e) + '). Datei lokal im Browser öffnen.');
  }
}
function invAdd() {
  const t = document.getElementById('inv-add-good').value.trim().toLowerCase(), m = state.goods.find(x => x.name.toLowerCase() === t || x.id.toLowerCase() === t), g = m ? m.id : '', q = Math.round(parseNum(document.getElementById('inv-add-qty').value) || 0);
  if (!g || q <= 0) return toast(t && !m ? 'Diese Ware kenne ich nicht. Bitte aus der Liste w\u00e4hlen.' : 'Bitte Ware und Menge angeben.');
  state.inv[g] = (state.inv[g] || 0) + q; save(); render();
}
function invEdit(t) {
  const d = t.dataset;
  if (d.inv !== undefined) { const q = Math.max(0, Math.round(parseNum(t.value) || 0)); if (q) state.inv[d.inv] = q; else delete state.inv[d.inv]; delete ui.invNote[d.inv]; }
  else if (d.base !== undefined) { const v = parseNum(t.value); if (v > 0) state.base[d.base] = v; else delete state.base[d.base]; }
  else if (d.invset !== undefined) { ui.inv[d.invset] = t.value; if (d.invset === 'min') state.settings.invMin = +t.value; }
  else if (d.invwh !== undefined) ui.inv.wh[d.invwh] = t.checked;
  save(); render();
}
const invPriceIn = (g, p) => `<input inputmode="decimal" style="width:110px" data-base="${esc(g)}" value="${state.base[g] ? String(state.base[g]).replace('.', ',') : ''}" placeholder="${p == null ? '\u2013' : fmt(p)}">`;
const FAC = [['Fabrik', '\ud83c\udfed Fabrik'], ['Raffinerie', '\ud83d\udd25 Raffinerie'], ['Schmelze an Bord', '\ud83d\ude80 Schmelze an Bord'], ['Labor', '\ud83d\udd2c Labor']];
const cnt = x => x > 1e-9 ? fmt(x) : '<span class="u">\u2013</span>';
ui.invView = (() => { try { return localStorage.getItem('sg_invview') || 'sell'; } catch (e) { return 'sell'; } })();
function renderInv() {
  if (ui.tab !== 'inv') return '';
  state.inv = state.inv || {}; state.base = state.base || {};
  const gs = [...state.goods].sort((a, b) => a.name.localeCompare(b.name, 'de')), view = ui.invView === 'make' ? 'make' : 'sell';
  let h = `<div class="card" id="inv-zone" tabindex="0" style="border-style:dashed;text-align:center;cursor:pointer">📋 Inventar-Screenshot hier mit Strg + V einfügen<br><span class="rank">Erst hier klicken, dann Strg + V. Der Bestand wird ersetzt und gilt für Verkaufen und Verarbeiten. Die Texterkennung braucht beim ersten Mal Internet.</span></div>`;
  if (ui.invBusy) h += `<div class="card" id="inv-status">Screenshot wird ausgelesen…</div>`;
  if (ui.invMsg) h += `<div class="hint">${esc(ui.invMsg)}</div>`;
  const ids = Object.keys(state.inv).filter(g => G(g)).sort((a, b) => G(a).name.localeCompare(G(b).name, 'de'));
  /* Bestand: eingeklappt, sobald etwas drin ist (Abgleich nur bei Bedarf) */
  const tot = ids.reduce((t, g) => t + state.inv[g], 0), open = !ids.length || ui.open?.bestand;
  h += `<details class="fold" data-fold="bestand"${open ? ' open' : ''}><summary><h2>Bestand <span class="rank">${ids.length ? fmt(ids.length) + ' Waren, ' + fmt(tot) + ' Stück · aufklappen zum Prüfen oder Ändern' : ''}</span></h2></summary>`
    + (ids.length ? `<div class="tw"><table style="min-width:520px"><thead><tr><th>Ware</th><th>Menge</th><th title="Leer = Verkaufspreis aus Markt &amp; Preise (eingetragen oder geschätzt)">Eigener Verkaufspreis (Cr)</th><th></th></tr></thead><tbody>${ids.map(g => `<tr><td>${esc(G(g).name)}${ui.invNote[g] ? ` <span class="u">(${esc(ui.invNote[g])})</span>` : ''}</td><td><input inputmode="numeric" style="width:110px" data-inv="${esc(g)}" value="${state.inv[g]}"></td><td>${invPriceIn(g, invPrice(g))}</td><td><button class="d" data-act="invDel" data-id="${esc(g)}">×</button></td></tr>`).join('')}</tbody></table></div><div class="row"><button class="d" data-act="invClear">Bestand leeren</button></div>` : `<div class="hint">Noch kein Bestand. Füge einen Screenshot ein oder trage Waren unten von Hand ein.</div>`)
    + `<div class="card"><div class="row"><label>Ware hinzufügen<input id="inv-add-good" list="goodsl" placeholder="Name tippen…" autocomplete="off"></label><label>Menge<input id="inv-add-qty" inputmode="numeric" style="width:110px"></label><button class="b" data-act="invAdd">Hinzufügen</button></div><datalist id="goodsl">${gs.map(g => `<option value="${esc(g.name)}">`).join('')}</datalist></div></details>`;
  if (!ids.length) return h;
  h += `<div class="seg" role="tablist"><button class="tab${view === 'sell' ? ' on' : ''}" data-act="invView" data-v="sell">💰 Verkaufen<br><span class="rank">wo und wie viel auf einmal</span></button><button class="tab${view === 'make' ? ' on' : ''}" data-act="invView" data-v="make">🏭 Verarbeiten<br><span class="rank">was mehr bringt als verkaufen</span></button></div>`;
  if (view === 'sell') return h + `<div id="val-results">${valResults()}</div>`;
  const nOpt = [ui.tier, ui.loc !== LOC_DEF, ui.inv.pb === 'market' ? 1 : 0].filter(Boolean).length + Object.values(ui.inv.wh).filter(v => !v).length;
  h += `<div class="card"><div class="row">${ySel()}</div><details class="fold sub-fold"${ui.open?.invopt ? ' open' : ''} data-fold="invopt"><summary><b>Mehr Optionen</b> <span class="rank">${nOpt ? fmt(nOpt) + ' aktiv' : 'Stufe, Standort, Anlagen, Preisbasis'}</span></summary><div class="row">${tierBar()}<label>Preisbasis<select data-invset="pb"><option value="sell"${ui.inv.pb !== 'market' ? ' selected' : ''}>Verkaufspreis geschätzt (Standard)</option><option value="market"${ui.inv.pb === 'market' ? ' selected' : ''}>Eingetragene Verkaufspreise (beste Station)</option></select></label></div><div class="row"><span class="rank">Anlagen, die du nutzt:</span>${Object.keys(ui.inv.wh).map(k => `<label class="chk"><input type="checkbox" data-invwh="${esc(k)}"${ui.inv.wh[k] ? ' checked' : ''}>${esc(k)}</label>`).join('')}</div><div class="sub">${sellNote()}</div></details></div>`;
  return h + `<div id="inv-results">${invResults()}</div>`;
}
/* Ergebnis: wird bei jeder Änderung des Bestands neu berechnet (Optionen zwischengespeichert) */
ui.invDone = {};
function invOptCached() {
  const key = JSON.stringify([state.inv, state.base, state.prices, state.settings, state.nstock, ui.inv, ui.tier, ui.loc, save.v]);
  if (invOptCached.k !== key) { invOptCached.k = key; invOptCached.v = invOptions(); }
  return invOptCached.v;
}
function invTopCached() { if (invTopCached.k !== invOptCached.k) { invTopCached.k = invOptCached.k; invTopCached.v = topProducts(); } return invTopCached.v; }
function optName(o, i, n) {
  if (!o.plan.length) return '💰 Sofort verkaufen';
  if (i === n - 1) return n > 2 ? '🏁 Bis zum Endprodukt' : '🏭 Verarbeiten';
  return ['', '1️⃣ Einfach verarbeitet', '2️⃣ Eine Stufe weiter', '3️⃣ Zwei Stufen weiter', '4️⃣ Drei Stufen weiter', '5️⃣ Vier Stufen weiter'][i] || 'Stufe ' + i;
}
/* was bei dieser Stufe am Ende herauskommt: die wertvollsten Waren der tiefsten Verarbeitung */
function optMade(o) {
  const deep = o.plan.filter(p => (o.rlay.get(p.r) || 0) === o.planDepth), v = {};
  deep.forEach(p => outsOf(p.r).forEach(x => { v[x.good] = (v[x.good] || 0) + x.qty * p.k * (o.pr(x.good) || 0); }));
  const gs = Object.entries(v).sort((a, b) => b[1] - a[1]).map(([g]) => G(g)?.name || g);
  return gs.slice(0, 3).join(', ') + (gs.length > 3 ? ` +${gs.length - 3}` : '');
}
function invResults() {
  if (!Object.keys(state.inv).some(g => state.inv[g] > 0 && G(g))) return '';
  const os = invOptCached();
  if (os.error || !os.length) return `<div class="hint">Die Berechnung war nicht möglich (zyklische Rezepte?). Bitte Anlagen oder Stufe einschränken.</div>`;
  let sel = os.findIndex(o => o.depth === ui.inv.dep);
  if (sel < 0) sel = ui.inv.dep === undefined ? os.length - 1 : os.reduce((b, o, i) => o.depth <= ui.inv.dep ? i : b, 0);
  const P = os[sel], base = P.base;
  const nm = g => esc(G(g)?.name || g), extra = o => o.total - base;
  /* 1. Auswahl */
  let h = `<h2>Wie weit willst du verarbeiten?</h2><div class="card"><div class="sub" style="margin-top:0">Von „sofort verkaufen“ über „einfach verarbeitet“ (nur Rezepte direkt aus deinem Bestand) bis „bis zum Endprodukt“ (alles so weit weiterverarbeiten, wie es sich lohnt). Jede Stufe zeigt, was sie mehr bringt als die vorige und wie lange es dauert (alle Anlagen gleichzeitig). Verkauft wird hier alles auf einmal in einem Markt. Mit Warten in Portionen bringt der Verkauf mehr, siehe „Verkaufen“.</div>
    <div class="row"><label>Ziel<select data-invgoal>${[[0, 'Maximaler Gewinn (alles, was sich lohnt)'], [20000, 'Ausgewogen: nur Schritte ab 20.000 Cr/Std'], [50000, 'Schneller: nur Schritte ab 50.000 Cr/Std'], [100000, 'Nur Top-Schritte ab 100.000 Cr/Std']].concat(invMinPh() && ![20000, 50000, 100000].includes(invMinPh()) ? [[invMinPh(), 'ab ' + fmt(invMinPh()) + ' Cr/Std']] : []).map(([v, l]) => `<option value="${v}"${v === invMinPh() ? ' selected' : ''}>${l}</option>`).join('')}</select></label><span class="rank">Cr/Std je Platz-Stunde Anlagenzeit. „Maximaler Gewinn“ holt alles raus, auch langsame Schritte. Mit einer Schwelle fallen Schritte weg, die weniger pro Stunde bringen; das Material wird dann verkauft oder schneller verarbeitet.</span></div>
    <div class="row slots"><span class="rank">Gleichzeitige Plätze:</span>${FAC.map(([w, l]) => `<label class="chk">${l}<input inputmode="numeric" data-slots="${esc(w)}" value="${slotsOf(w)}" aria-label="Plätze ${esc(w)}"></label>`).join('')}</div>`
    + (os.length > 1 ? `<input type="range" class="islider" min="0" max="${os.length - 1}" step="1" value="${sel}" data-invopt aria-label="Wie weit verarbeiten"><div class="islabels"><span>💰 sofort verkaufen</span><span>bis zum Endprodukt 🏁</span></div>` : '')
    + `<div class="iopts">${os.map((o, i) => `<button class="iopt${i === sel ? ' on' : ''}" data-act="invOpt" data-i="${i}"><b>${optName(o, i, os.length)}</b><span class="big">${money(Math.round(o.total))}</span><span>${o.time ? '⏱ ' + fmtT(o.time) : 'sofort'}${o.plan.length ? ' · ' + fmt(o.plan.length) + ' Schritte' : ''}</span>${o.time ? `<span class="rank">Ø ${fmt(Math.round((o.total - base) / o.time * 3600))} Cr/Std mehr</span>` : ''}${i ? `<span class="g">+${fmt(Math.round(o.total - os[i - 1].total))} Cr mehr als ${i === 1 ? 'sofort verkaufen' : 'die Stufe davor'}</span><span class="rank">Ergebnis: ${esc(optMade(o))}</span>` : '<span class="rank">alles direkt verkaufen, nichts herstellen</span>'}</button>`).join('')}</div></div>`;
  /* 2. Bilanz der gewählten Stufe */
  const kpi = (l, v, cls = '') => `<div class="kpi ${cls}"><span>${l}</span><b>${v}</b></div>`;
  h += `<h2>Ergebnis: ${optName(P, sel, os.length)}</h2><div class="kgrid">${kpi('Reinerlös', money(Math.round(P.total)), 'main')}${kpi('Mehr als direkt verkaufen', gain(Math.round(extra(P)), ' Cr'))}${kpi('Zeit (parallel)', P.time ? fmtT(P.time) + `<small>${FAC.filter(([w]) => P.fac[w]).map(([w, l]) => l + ' ' + fmtT(P.fac[w])).join(' · ')} · nacheinander wären es ${fmtT(P.seq)}</small>` : 'sofort')}${kpi('Gebühren vorab', money(P.fees))}${kpi('Verkaufserlös', money(Math.round(P.gross)))}</div>`
    + `<div class="sub">Gebühren = Nutzungsgebühr der Anlage je Durchgang (Wiki), im Reinerlös schon abgezogen. Du brauchst sie als Bargeld vorab. Dein Bestand gilt als vorhanden, es zählen keine Einkaufskosten.${P.missing.length ? ` <span class="u">Ohne Preis, nicht bewertet: ${esc(P.missing.map(g => G(g)?.name || g).join(', '))}</span>` : ''}</div>`;
  /* Top 10 Produkte direkt aus dem Bestand */
  const topAll = invTopCached();
  if (topAll.length) {
    const TC = [['n', 'Produkt', x => recName(x.r), 1], ['w', 'Anlage', x => x.r.where, 1], ['k', 'Menge', x => x.k * (outsOf(x.r)[0].qty || 1), -1], ['gain', 'Gewinn', x => x.gain, -1], ['t', 'Zeit (1 Platz)', x => x.t, 1], ['ph', 'Cr/Std', x => x.ph, -1], ['why', 'Grenze', x => x.why, 1]];
    const so = ui.topSort || {k: 'ph', d: -1}, col = TC.find(c => c[0] === so.k) || TC[5];
    const sorted = [...topAll].sort((a, b) => { const va = col[2](a), vb = col[2](b); return (typeof va === 'string' ? va.localeCompare(vb, 'de') : va - vb) * so.d || b.ph - a.ph; });
    const top = ui.topAll ? sorted : sorted.slice(0, 10), inPlan = x => P.plan.some(p => p.r === x.r);
    const th = c => `<th><button class="lnk" data-act="topSort" data-k="${c[0]}" data-d="${c[3]}" title="sortieren">${c[1]}${c[0] === so.k ? (so.d < 0 ? ' ▼' : ' ▲') : ''}</button></th>`;
    h += `<details class="fold"${ui.open?.top === false ? '' : ' open'} data-fold="top"><summary><h2>Top-Produkte aus deinem Bestand <span class="rank">jedes für sich gerechnet · Spaltenkopf klicken zum Sortieren</span></h2></summary><div class="tw"><table class="plan"><thead><tr><th>#</th>${th(TC[0])}${th(TC[1])}${th(TC[2])}<th>Zutaten</th>${th(TC[3])}${th(TC[4])}${th(TC[5])}${th(TC[6])}</tr></thead><tbody>`
      + top.map((x, i) => `<tr><td class="rank">${i + 1}</td><td><b>${esc(recName(x.r))}</b>${sysTag(x.r)}${inPlan(x) ? ' <span class="rank">✓ im Plan</span>' : ''}</td><td>${(FAC.find(f => f[0] === x.r.where) || [0, esc(x.r.where)])[1]}</td><td>${fmt(x.k * (outsOf(x.r)[0].qty || 1))}× <span class="rank">(${fmt(x.k)} Durchg.)</span></td><td class="rank">${x.r.ing.map(i => fmt(i.qty * x.k) + '× ' + nm(i.good)).join(', ')}</td><td>${gain(Math.round(x.gain), ' Cr')}</td><td>${fmtT(x.t)}</td><td><b>${isFinite(x.ph) ? fmt(Math.round(x.ph)) : '–'}</b></td><td class="rank">${esc(x.why)}</td></tr>`).join('')
      + `</tbody></table></div>${topAll.length > 10 ? `<div class="row"><button class="lnk" data-act="topAll">${ui.topAll ? 'nur die besten 10 zeigen' : 'alle ' + fmt(topAll.length) + ' zeigen'}</button></div>` : ''}<div class="sub">Gewinn = Mehrerlös gegenüber dem direkten Verkauf der Zutaten, wenn du nur dieses Produkt herstellst (so viele, wie sich nach Marktformel lohnen). Produkte teilen sich Material, deshalb kombiniert der Plan unten die besten so, dass der Gesamtgewinn am größten ist.</div></details>`;
  }
  /* 3. Produktionsplan: Phasen in der richtigen Reihenfolge, je Schritt woher die Zutaten kommen und wohin das Ergebnis geht */
  if (P.plan.length) h += planHtml(P, nm);
  else h += `<div class="hint">Bei dieser Stufe wird nichts verarbeitet: alles direkt verkaufen.</div>`;
  if (sel > 0) h += trimHtml(P);
  /* Material-Bilanz */
  const mats = [...new Set([...Object.keys(P.inv), ...Object.keys(P.prod), ...Object.keys(P.cons)])].sort((a, b) => (P.inv[b] ? 1 : 0) - (P.inv[a] ? 1 : 0) || nm(a).localeCompare(nm(b), 'de'));
  h += `<details class="fold"${ui.open?.mat ? ' open' : ''} data-fold="mat"><summary><h2>Material-Bilanz</h2></summary><div class="tw"><table style="min-width:560px"><thead><tr><th>Material</th><th>Startbestand</th><th>Erzeugt</th><th>Verbraucht</th><th>\u00dcbrig (Verkauf)</th></tr></thead><tbody>${mats.map(g => `<tr><td>${nm(g)}${P.inv[g] ? '' : ' <span class="rank">(erzeugt)</span>'}</td><td>${cnt(P.inv[g] || 0)}</td><td>${cnt(P.prod[g] || 0)}</td><td>${cnt(P.cons[g] || 0)}</td><td><b>${cnt((P.inv[g] || 0) + (P.prod[g] || 0) - (P.cons[g] || 0))}</b></td></tr>`).join('')}</tbody></table></div></details>`;
  /* Verkaufsliste */
  h += `<h2>Verkaufsliste</h2><div class="card"><div class="tw" style="box-shadow:none"><table style="min-width:520px"><thead><tr><th>Ware</th><th>Menge</th><th>Verkaufspreis 1. St\u00fcck (Cr)</th><th>\u00d8 Preis</th><th>Erl\u00f6s</th></tr></thead><tbody>${P.sells.map(x => `<tr><td>${nm(x.g)}${P.inv[x.g] ? '' : ' <span class="rank">(hergestellt)</span>'}</td><td>${fmt(x.q)}${x.left > 0.5 ? `<br><span class="u">${fmt(x.left)} unverkauft (Lager voll)</span>` : ''}</td><td>${invPriceIn(x.g, x.p)}</td><td>${x.avg == null ? '\u2013' : money(x.avg)}${x.avg != null && x.p > 0 && x.avg < x.p * 0.995 ? ` <span class="rank">\u2212${fmt(Math.round((1 - x.avg / x.p) * 100))} %</span>` : ''}</td><td>${x.rev == null ? '<span class="u">kein Preis</span>' : money(x.rev)}</td></tr>`).join('')}</tbody></table></div><div class="sub">\u00d8 Preis = Durchschnitt \u00fcber die verkaufte Menge mit Mengenabschlag (Annahme, siehe \u201ePreise\u201c). Summe ${money(P.gross)} abz\u00fcglich Geb\u00fchren ${money(P.fees)} = <b>${money(P.total)}</b> Reinerl\u00f6s</div></div>`;
  return h;
}

/* Ablauf: Zutaten zuerst aus dem Bestand, dann aus den Schritten davor (in Plan-Reihenfolge).
   Phase = 1 + höchste Phase der Schritte, die Zutaten liefern; Bestand = Phase 0. */
/* Rezepte, die es nur in einem bestimmten System gibt, kennzeichnen (Standort unter „Mehr Optionen“ einschränkbar) */
const sysTag = r => r.sys ? ` <span class="u" title="Dieses Rezept gibt es nur in ${esc(r.sys)}. Unter „Mehr Optionen“ → Standort einschränken, wenn du woanders verarbeitest.">nur in ${esc(r.sys)}</span>` : '';
function planFlow(P) {
  const lots = {}, steps = P.plan.map((p, i) => ({...p, i, from: [], to: [], ph: 1, span: (P.span || [])[i]}));
  for (const [g, q] of Object.entries(P.inv)) lots[g] = [{src: null, q}];
  for (const s of steps) {
    for (const ing of s.r.ing) {
      let need = ing.qty * s.k;
      for (const lot of lots[ing.good] || []) {
        if (need <= 1e-9) break;
        const t = Math.min(lot.q, need); if (t <= 1e-9) continue;
        lot.q -= t; need -= t;
        const f = s.from.find(x => x.good === ing.good && x.src === lot.src);
        if (f) f.q += t; else s.from.push({good: ing.good, q: t, src: lot.src});
        if (lot.src) { const o = lot.src.to.find(x => x.good === ing.good && x.dst === s); if (o) o.q += t; else lot.src.to.push({good: ing.good, q: t, dst: s}); s.ph = Math.max(s.ph, lot.src.ph + 1); }
      }
    }
    outsOf(s.r).forEach(o => { if (o.qty > 0) (lots[o.good] = lots[o.good] || []).push({src: s, q: o.qty * s.k}); });
  }
  const g = r => (P.gain && P.gain.get(r)) ?? -Infinity;
  const out = [...steps].sort((a, b) => a.ph - b.ph || g(b.r) - g(a.r) || a.i - b.i);
  out.forEach((s, n) => { s.n = n + 1; });
  return out;
}
/* Stationsbesuche: Alex verarbeitet mit dem Frachter, der im Belt gebraucht wird. Bei jedem Besuch werden alle freien Plätze
   belegt (Vorprodukte zuerst, große Aufträge auf mehrere Plätze verteilt), dann geht es mindestens awayMin Minuten raus.
   queue = Aufträge je Platz und Besuch (Annahme 1: ein Auftrag mit beliebig vielen Durchgängen je Platz). */
const awayMin = () => { const v = +state.settings.awayMin; return v >= 0 && v <= 600 ? v : 45; };
const queueOf = () => { const v = +state.settings.queue; return v >= 1 && v <= 50 ? Math.floor(v) : 1; };
function visitPlan(P, steps, away = awayMin() * 60, Q = queueOf()) {
  const stock = {...P.inv}, left = new Map(steps.map(s => [s, s.k])), slots = {}, visits = [], running = [];
  const users = new Set(steps.filter(s => s.to.length));
  const maxK = s => Math.min(left.get(s), ...s.r.ing.map(i => Math.floor((stock[i.good] || 0) / i.qty + 1e-9)));
  let t = 0;
  for (let guard = 0; guard < 200; guard++) {
    /* fertige Aufträge abholen */
    const got = {};
    for (let i = running.length - 1; i >= 0; i--) if (running[i].end <= t + 1e-6) { const o = running.splice(i, 1)[0]; outsOf(o.s.r).forEach(x => { stock[x.good] = (stock[x.good] || 0) + x.qty * o.k; got[x.good] = (got[x.good] || 0) + x.qty * o.k; }); }
    const starts = [];
    for (const w of [...new Set(steps.map(s => s.r.where))]) {
      const sl = slots[w] = slots[w] || Array.from({length: slotsOf(w)}, () => 0);
      const free = sl.map((e, i) => i).filter(i => sl[i] <= t + 1e-6);
      if (!free.length) continue;
      /* Kandidaten: Vorprodukte zuerst, dann nach Arbeitszeit */
      const cand = steps.filter(s => s.r.where === w && maxK(s) > 0).sort((a, b) => (users.has(b) - users.has(a)) || a.ph - b.ph || b.k * b.r.secs - a.k * a.r.secs);
      const jobs = [];
      for (const s of cand.slice(0, free.length * Q)) { const k = maxK(s); if (k <= 0) continue; s.r.ing.forEach(i => { stock[i.good] -= i.qty * k; }); left.set(s, left.get(s) - k); jobs.push({s, k}); }
      if (!jobs.length) continue;
      /* weniger Aufträge als Plätze: große Aufträge (ab 20 Min) teilen, damit alle Plätze arbeiten */
      while (jobs.length < free.length) { jobs.sort((a, b) => b.k * b.s.r.secs - a.k * a.s.r.secs); const j = jobs[0]; if (j.k < 2 || j.k * j.s.r.secs < 1200) break; const h = Math.floor(j.k / 2); j.k -= h; jobs.push({s: j.s, k: h}); }
      /* längste zuerst auf den Platz mit der geringsten Last */
      jobs.sort((a, b) => b.k * b.s.r.secs - a.k * a.s.r.secs);
      const load = free.map(i => ({i, end: t, n: 0}));
      for (const j of jobs) {
        const x = load.filter(l => l.n < Q).sort((a, b) => a.end - b.end)[0] || load.sort((a, b) => a.end - b.end)[0];
        x.n++; x.end += j.k * j.s.r.secs;
        starts.push({w, slot: x.i + 1, s: j.s, k: j.k, end: x.end}); running.push({s: j.s, k: j.k, end: x.end});
      }
      load.forEach(l => { sl[l.i] = l.end; });
    }
    visits.push({t, starts, got});
    if (!running.length) break;
    /* nächster Besuch: frühestens nach der Zeit draußen, sonst wenn der erste Auftrag fertig ist; ist dann noch nichts
       Neues möglich, gleich bis zum Ende aller laufenden Aufträge warten */
    const ends = running.map(r => r.end).sort((a, b) => a - b), more = [...left.values()].some(k => k > 0);
    t = Math.max(t + away, more ? ends[0] : ends[ends.length - 1]);
  }
  return visits.filter((v, i) => v.starts.length || i === visits.length - 1);
}
function planHtml(P, nm) {
  const steps = planFlow(P), nPh = Math.max(...steps.map(s => s.ph)), soldQ = Object.fromEntries(P.sells.map(x => [x.g, x.q]));
  const fac = w => (FAC.find(f => f[0] === w) || [0, esc(w)])[1];
  const id = s => s.r.id || recName(s.r), done = steps.filter(s => ui.invDone[id(s)]).length;
  /* Grenze je Schritt: Zutat aufgebraucht, sonst würde mehr davon den Verkaufspreis zu weit drücken */
  const why = s => {
    const out = outsOf(s.r).filter(o => o.qty > 0), sold = out.some(o => !s.to.some(t => t.good === o.good) || soldQ[o.good] > 0.5);
    const gone = s.r.ing.find(i => !((soldQ[i.good] || 0) >= i.qty - 1e-9));
    if (gone) return `nicht genug ${nm(gone.good)} für mehr`;
    return sold ? `mehr ${nm(out[0].good)} würde den Verkaufspreis zu weit drücken` : 'genau so viel, wie die nächsten Schritte brauchen';
  };
  /* Kurzfassung: Stationsbesuche */
  const vs = visitPlan(P, steps), visitOf = new Map();
  vs.forEach((v, n) => v.starts.forEach(x => { if (!visitOf.has(x.s)) visitOf.set(x.s, n + 1); }));
  const made = P.sells.filter(x => !P.inv[x.g] && x.rev > 0).slice(0, 8);
  let h = `<h2>So gehst du vor <span class="rank">${fmt(vs.length)} Besuche an der Station · ${fmt(done)} von ${fmt(steps.length)} Schritten erledigt</span></h2><div class="card guide">
    <div class="row slots"><label class="chk">Mindestens draußen (Min)<input inputmode="numeric" data-invvisit="awayMin" value="${awayMin()}" aria-label="Minuten draußen"></label><label class="chk">Aufträge je Platz<input inputmode="numeric" data-invvisit="queue" value="${queueOf()}" aria-label="Aufträge je Platz"></label><span class="rank">Annahme: ein Auftrag je Platz (beliebig viele Durchgänge). Wenn das Spiel mehrere Aufträge hintereinander pro Platz annimmt, hier erhöhen.</span></div><ol>`;
  vs.forEach((v, n) => {
    const last = n === vs.length - 1, gotL = Object.entries(v.got).filter(([, q]) => q > 0);
    const by = {}; v.starts.forEach(x => { (by[x.w] = by[x.w] || []).push(x); });
    h += `<li><b>${n ? 'Besuch ' + (n + 1) + ' · nach ' + fmtT(v.t) : 'Besuch 1 · jetzt'}</b>`
      + (gotL.length ? `<br><span class="rank">Abholen: ${gotL.map(([g, q]) => fmt(q) + '× ' + nm(g)).join(', ')}</span>` : '')
      + Object.entries(by).map(([w, list]) => `<br>${fac(w)}: ${list.sort((a, b) => a.slot - b.slot).map(x => `<span class="${ui.invDone[id(x.s)] ? 'gdone' : ''}">Platz ${x.slot}: #${x.s.n} ${fmt(x.k)}× ${esc(recName(x.s.r))} <span class="rank">(${fmtT(x.k * x.s.r.secs)})</span></span>`).join(' · ')}`).join('')
      + (last ? `<br><b>Alles fertig: verkaufen</b> ${made.map(x => `${fmt(x.q)}× ${nm(x.g)}`).join(', ')}${P.sells.length > made.length ? ' <span class="rank">und die Reste (siehe Verkaufsliste)</span>' : ''}`
        : `<br><span class="rank">→ raus in den Belt, zurück in ${fmtT(vs[n + 1].t - v.t)}</span>`) + '</li>';
  });
  h += `</ol></div>`;
  /* Tabelle nach Phasen */
  h += `<div class="tw"><table class="plan"><thead><tr><th></th><th>#</th><th>Anlage</th><th>Herstellen</th><th>Zutaten (woher)</th><th>Ergebnis (wohin)</th><th>Zeit</th><th>Gebühr</th><th title="So viel weniger Gewinn hättest du ohne diesen Schritt (Material neu verteilt)">Bringt</th></tr></thead><tbody>`;
  for (let ph = 1; ph <= nPh; ph++) {
    if (nPh > 1) h += `<tr class="phase"><td colspan="9"><b>Phase ${ph}</b> · ${ph === 1 ? 'sofort starten, Zutaten aus deinem Bestand' : 'startet, sobald die Vorprodukte aus Phase ' + (ph - 1) + ' fertig sind'}</td></tr>`;
    h += steps.filter(s => s.ph === ph).map(s => {
      const t = s.k * s.r.secs, gn = P.gain ? P.gain.get(s.r) : null, ph_ = gn != null && t > 0 ? gn / t * 3600 : null;
      const from = s.from.map(f => `${fmt(f.q)}× ${nm(f.good)} <span class="rank">${f.src ? '(aus #' + f.src.n + ')' : '(Bestand)'}</span>`).join(', ');
      const to = outsOf(s.r).filter(o => o.qty > 0).map(o => {
        const tot = o.qty * s.k, use = s.to.filter(x => x.good === o.good), used = use.reduce((a, x) => a + x.q, 0), rest = tot - used;
        return `<b>${fmt(tot)}× ${nm(o.good)}</b>` + (use.length ? `<br><span class="rank">${use.map(x => `${fmt(x.q)} → #${x.dst.n} ${esc(recName(x.dst.r))}`).join('<br>')}${rest > 0.5 ? '<br>' + fmt(rest) + ' verkaufen' : ''}</span>` : ' <span class="rank">verkaufen</span>');
      }).join('<br>');
      const sp = visitOf.has(s) ? `<br><span class="rank">Start bei Besuch ${visitOf.get(s)}</span>` : '';
      return `<tr class="${ui.invDone[id(s)] ? 'done' : ''}"><td><input type="checkbox" data-invdone="${esc(id(s))}"${ui.invDone[id(s)] ? ' checked' : ''} aria-label="erledigt"></td><td class="rank">#${s.n}</td><td>${fac(s.r.where)}</td><td><b>${fmt(s.k)}× ${esc(recName(s.r))}</b>${sysTag(s.r)}<br><span class="rank">${esc(why(s))}</span></td><td>${from}</td><td>${to}</td><td>${fmtT(t)} <span class="rank">· ${fmt(s.k)} Durchg.</span>${sp}</td><td>${s.r.fee ? money(s.k * s.r.fee) : '–'}</td><td>${gn == null ? '–' : gain(Math.round(gn), ' Cr')}${ph_ != null && gn > 0 ? `<br><span class="rank">${fmt(Math.round(ph_))} Cr/Std</span>` : ''}</td></tr>`;
    }).join('');
  }
  return h + `</tbody></table></div><div class="sub">Reihenfolge: Phase für Phase, innerhalb einer Phase das Profitabelste zuerst. „#3“ verweist auf den Schritt, der das Vorprodukt liefert oder braucht. Zeit = alle Durchgänge auf einem Platz (bei den Besuchen auf mehrere Plätze verteilt). Bringt = so viel weniger Reinerlös hättest du ohne diesen Schritt (das Material würde dann anders verwendet oder verkauft), bei Vorprodukten samt allem, was daraus entsteht. Häkchen merken sich, was du schon erledigt hast.</div>`;
}
/* Weggelassene Kleinschritte und Einstellung */
function trimHtml(P) {
  const cur = invMinPct(), opts = [[0, 'nichts weglassen (rechnerisches Maximum)'], [0.5, 'unter 0,5 % des Mehrgewinns'], [1, 'unter 1 % des Mehrgewinns (Standard)'], [2, 'unter 2 %'], [5, 'unter 5 %']];
  const sel = `<label>Kleine Schritte weglassen<select data-invset="min">${opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const d = P.dropped || [], lost = (P.full || P.total) - P.total;
  return `<div class="card"><div class="row">${sel}</div>` + (d.length ? `<div class="sub">Weggelassen, weil sie kaum etwas bringen: ${d.map(x => `${esc(recName(x.r))} <span class="rank">(${fmt(Math.round(x.d))} Cr)</span>`).join(', ')}. Das Material geht stattdessen in die profitableren Schritte oder wird verkauft. Zusammen ${money(Math.round(Math.max(0, lost)))} weniger als das rechnerische Maximum, dafür ${fmt(d.length)} Schritte weniger.</div>` : `<div class="sub">Kein Schritt weggelassen.</div>`) + `</div>`;
}
/* Echtzeit: Ergebnis w\u00e4hrend des Tippens im Bestand neu berechnen (ohne den Fokus zu verlieren) */
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (!d || (d.inv === undefined && d.base === undefined) || t.closest('#inv-results')) return;
  if (d.inv !== undefined) { const q = Math.max(0, Math.round(parseNum(t.value) || 0)); if (q) state.inv[d.inv] = q; else delete state.inv[d.inv]; delete ui.invNote[d.inv]; }
  else { const v = parseNum(t.value); if (v > 0) state.base[d.base] = v; else delete state.base[d.base]; }
  save(); clearTimeout(invT); invT = setTimeout(invRefresh, 300);
});
let invT = 0;
function invRefresh() { const el = document.getElementById('inv-results'); if (el) el.innerHTML = invResults(); const v = document.getElementById('val-results'); if (v) v.innerHTML = valResults(); }
/* Regler und Optionen: Stufe wählen, Häkchen im Plan */
function invPick(i) { const os = invOptCached(); if (os[i]) { ui.inv.dep = os[i].depth; invRefresh(); const r = document.querySelector('[data-invopt]'); if (r) r.focus(); } }
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.invopt !== undefined) invPick(+e.target.value); });
document.addEventListener('change', e => {
  const d = e.target.dataset; if (!d) return;
  if (d.invdone !== undefined) { ui.invDone[d.invdone] = e.target.checked; invRefresh(); }
  if (d.invgoal !== undefined) { const v = +e.target.value; if (v > 0) state.settings.minPh = v; else delete state.settings.minPh; save(); invRefresh(); }
  if (d.invvisit !== undefined) { const v = parseNum(e.target.value); if (v >= 0) state.settings[d.invvisit] = v; else delete state.settings[d.invvisit]; save(); invRefresh(); }
  if (d.slots !== undefined) { const v = Math.round(parseNum(e.target.value) || 0); state.settings.slots = state.settings.slots || {}; if (v >= 1 && v <= 20) state.settings.slots[d.slots] = v; else delete state.settings.slots[d.slots]; save(); invRefresh(); }
});
