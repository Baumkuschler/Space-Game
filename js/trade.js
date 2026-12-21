/* Tab Handel */
"use strict";
/* ---- Sprungkosten ----
   Jeder Sprung verbraucht einen gefüllten Sprungtank (Festpreis) und verschleißt den Sprung-Socket (Sprungantrieb I: 10 % je
   Sprung, Reparatur an der Werft mit Aluminium und Schaltkreisen je %). Eigener Wert in den Einstellungen geht vor. */
/* Masse von n Stück in Tonnen (Spieldaten CAT_MASS, kg je Stück), null = unbekannt */
const massT = (g, n) => typeof CAT_MASS !== 'undefined' && CAT_MASS[g] != null ? CAT_MASS[g] * n / 1000 : null;
const massTxt = (g, n) => { const t = massT(g, n); return t == null ? '' : ` · ${fmt(t >= 100 ? Math.round(t) : Math.round(t * 10) / 10)} t`; };
const homeSt = () => S('tau') ? 'tau' : state.stations[0]?.id;
const jumps = (a, b) => a === b ? 0 : typeof JUMPS === 'undefined' || !JUMPS[a] || JUMPS[a][b] == null ? null : noPvp() ? safeJumps(a, b) : JUMPS[a][b];
/* kürzester Weg über die Tore, ohne durch ein PvP-System zu fliegen (null = nur über PvP erreichbar) */
function safeJumps(a, b) {
  if (isPvp(a) || isPvp(b)) return null;
  const d = {[a]: 0}, q = [a];
  while (q.length) {
    const u = q.shift();
    if (u === b) return d[u];
    for (const [v, j] of Object.entries(JUMPS[u] || {})) if (j === 1 && d[v] == null && !isPvp(v)) { d[v] = d[u] + 1; q.push(v); }
  }
  return null;
}
function jumpCostAuto() {
  const st = homeSt(), bp = g => price(g, st, 'buy') ?? (REF[g] ? REF[g] * buyPct() / 100 : 0);
  const tank = bp('Sprungtank, gefüllt'), jw = (typeof MOD !== 'undefined' && MOD['Sprungantrieb I']?.jw) || 10;
  const rep = (SYSINFO[st] || SYSINFO.tau).jumpRep || {Aluminium: 1, Schaltkreise: 0.5};
  const parts = Object.entries(rep).map(([g, k]) => ({g, n: k * jw, c: k * jw * bp(g)}));
  return {v: tank + parts.reduce((x, p) => x + p.c, 0), tank, jw, parts};
}
const jumpCost = () => num(state.settings.jumpCost) && state.settings.jumpCost >= 0 ? state.settings.jumpCost : jumpCostAuto().v;
/* Sprungkosten einer Fahrt a → b (mit Rückfahrt doppelt) */
const tripCost = (a, b, round = state.settings.round) => (jumps(a, b) || 0) * jumpCost() * (round ? 2 : 1);

/* ---- Handel ---- */
function tradeRows() {
  const out = [], c = Number(state.settings.cargo) || 0;
  const sts = useSt();
  for (const g of state.goods) for (const a of sts) for (const b of sts) {
    if (a.id === b.id || (noPvp() && jumps(a.id, b.id) == null && JUMPS[a.id] && JUMPS[a.id][b.id] != null)) continue;
    const bu = price(g.id, a.id, "buy"), se = price(g.id, b.id, "sell");
    if (bu == null || se == null) continue;
    const cap = g.vol > 0 ? Math.floor(c / g.vol) : 0, Q = tradeQty(g.id, bu, se, cap, b.id, a.id), t = travel(a.id, b.id), old = isOld(g.id, a.id) || isOld(g.id, b.id);
    /* Marge des ersten Stücks; Gewinn/Ladung mit der besten Menge (Kaufpreis steigt, Verkaufspreis fällt), abzüglich Sprungkosten */
    const m = se - bu, units = Q.best, gross = Q.bestP, j = jumps(a.id, b.id), jc = units ? tripCost(a.id, b.id) : 0, load = gross - jc;
    out.push({g, a, b, bu, se, m, cap, units, gross, j, jc, load, max: Q.max, why: Q.why, maxWhy: Q.maxWhy, avgB: units ? Q.cost / units : null, avgS: units ? Q.rev / units : null, t, pct: bu > 0 ? m / bu * 100 : null, perM3: g.vol > 0 ? m / g.vol : null, perMin: t ? load / (t * (state.settings.round ? 2 : 1)) : null, old, own: mst(g.id, b.id), cons: consDay(g.id, b.id)});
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
    {k:"j", l:"Sprünge", v:r => r.j, f:r => r.j == null ? '<span class="u">?</span>' : r.j ? `${fmt(r.j)}${state.settings.round ? ' ×2' : ''}` : '–'},
    {k:"units", l:"Beste Menge", v:r => r.units, f:r => r.units ? `<b>${fmt(r.units)} Stk.</b><br><span class="rank">${fmt(Math.round(r.units * r.g.vol * 10) / 10)} m³${massTxt(r.g.id, r.units)} · ${esc(r.why)}</span>` : '<span class="u">–</span>'},
    {k:"load", l:"Gewinn/Fahrt", v:r => r.load, f:r => r.units ? gain(Math.round(r.load), " Cr") + `<br><span class="rank">${r.jc ? `Ware ${fmt(Math.round(r.gross))} − Sprünge ${fmt(Math.round(r.jc))} · ` : ''}Ø Kauf ${fmt(Math.round(r.avgB))} · Ø Verk. ${fmt(Math.round(r.avgS))}${r.own && !r.own[3] && r.own[2] < r.own[0] ? ' · <span title="Verbrauchsmarkt: das Lager steht oft weit unter dem Normalbestand, dann zahlt der Markt mehr. Bestand im Spiel prüfen.">Lager oft leer ⓘ</span>' : ''}${r.cons ? ` · <span class="r" title="Handelsmarkt: Über dem Normalbestand sinkt das Lager nur um ${fmt(Math.round(r.cons))} Stück je Tag (${fmt(Math.round(r.cons / 24 * 10) / 10)} je Stunde), nicht mit der normalen Erholung. Haben andere Spieler schon verkauft, nimmt der Händler oft fast nichts mehr an. Bestand im Spiel prüfen.">nimmt nur ${fmt(Math.round(r.cons))}/Tag ab ⓘ</span>` : ''}</span>` : '<span class="u">kein Gewinn</span>'},
    {k:"max", l:"Höchstens laden", v:r => r.max, f:r => r.max ? `${fmt(r.max)} Stk.<br><span class="rank">${esc(r.maxWhy)}${r.cons ? ` · nur bei Normalbestand, danach ${fmt(Math.round(r.cons / 24 * 10) / 10)}/h` : ''}</span>` : '<span class="u">–</span>'},
    {k:"perMin", l:"Gewinn/Min", v:r => r.perMin, f:r => gain(r.perMin, " Cr", "keine Reisezeit")}
  ];
  return `<div class="card"><div class="row">
    <label>Sternsystem<select data-f="sys"><option value="">Alle</option>${opts(systems.map(x => ({n:x})), f.sys, x => x.n, x => x.n)}</select></label>
    <label>Station<select data-f="st"><option value="">Alle</option>${opts(state.stations, f.st)}</select></label>
    <label>Ware<input data-f="q" type="search" value="${esc(f.q || '')}" placeholder="z. B. Eisen"></label>
    <label>Mindestmarge (%)<input data-f="min" inputmode="decimal" value="${f.min ? String(f.min).replace(".", ",") : ""}" placeholder="0"></label>
    <label>Frachtraum (m³)<input data-set="cargo" inputmode="decimal" value="${state.settings.cargo}"></label><label>Schiff<select data-ship><option value="">Preset…</option>${fitCargoOpt()}${SHIPS.map(([n, c]) => `<option value="${c}">${n} (${c} m³)</option>`).join('')}</select></label><label class="chk"><input type="checkbox" data-round${state.settings.round ? ' checked' : ''}>Rückfahrt einrechnen</label><label title="Ein gefüllter Sprungtank plus Reparatur des Sprung-Sockets. Leer lassen = aus den Preisen gerechnet.">Kosten je Sprung (Cr)<input data-set="jumpCost" inputmode="decimal" value="${num(state.settings.jumpCost) ? state.settings.jumpCost : ''}" placeholder="${fmt(Math.round(jumpCostAuto().v))}"></label>
    <label class="chk"><input type="checkbox" data-f="pos"${f.pos ? ' checked' : ''}>Nur Routen mit Gewinn</label>
    <label class="chk" title="PvP-Systeme: ${STATIONS.filter(s => isPvp(s.id)).map(s => esc(s.name)).join(', ')}. Gilt im ganzen Rechner (Handel, Rundreisen, Marktaufträge, Verkaufen, beste Preise).">${pvpBox()}PvP-Gebiete meiden</label>
  </div><div class="sub">${fmt(rows.length)} von ${fmt(all.length)} Routen. Beste Menge = so viel einladen bringt den meisten Gewinn: beim Kaufen steigt der Preis, beim Verkaufen fällt er (gemessene Marktformel). Höchstens laden = bis zu dieser Menge bleibt die Ware im Plus (ohne Sprungkosten). Handelsmärkte (rot „nimmt nur …/Tag ab“, z. B. Helium-3 in tau Ceti) erholen sich nur um ihren Tagesverbrauch: ist das Lager voll, nimmt der Händler kaum etwas an. Gewinn/Fahrt zieht die Sprünge ab: ${jumpNote()}. Ohne eigene Preise gelten die Aufschläge je System aus den Spieldaten (z. B. Eisen in epsilon Eridani +82,8 %); Waren, die eine Station nur ankauft, kann man dort nicht kaufen. Verpackte Schiffe kosten in jedem System gleich viel (kein Aufschlag), beim Händler lohnt ihr Transport also nie; dafür den Marktauftrag prüfen.</div>${travelFold()}</div>` + roundCard(all, f) + ordCard() + (rows.length ? tbl(cols, rows, "trade") : tradeEmpty(all, f));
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
  return `<details class="fold sub-fold"${ui.open?.travel ? ' open' : ''} data-fold="travel"><summary><b>Reisezeiten</b> <span class="rank">${n ? fmt(n) + ' eingetragen' : 'optional, für Gewinn/Min'}</span></summary><div class="sub">Minuten je einfache Strecke. Sprünge laut Spieldaten: ${pairs.filter(([a, b]) => JUMPS[a.id] && JUMPS[a.id][b.id] != null).map(([a, b]) => `${esc(a.name)} ↔ ${esc(b.name)} ${JUMPS[a.id][b.id]}`).join(' · ') || '–'}.</div><div class="row">${pairs.map(([a, b]) => `<label>${esc(a.name)} ↔ ${esc(b.name)}<input inputmode="decimal" data-set="t:${a.id}|${b.id}" value="${state.settings.travel[a.id + "|" + b.id] ?? ""}"></label>`).join("") || `<span class="u">Mindestens zwei Stationen nötig.</span>`}</div></details>`;
}

function jumpNote() {
  const J = jumpCostAuto(), own = num(state.settings.jumpCost) && state.settings.jumpCost >= 0;
  return own ? `${money(jumpCost())} je Sprung (eigener Wert)` : `${money(J.v)} je Sprung = Sprungtank ${money(J.tank)} + Sprung-Socket ${fmt(J.jw)} % (${J.parts.map(p => `${fmt(p.n)} ${esc(p.g)}`).join(' + ')} = ${money(J.parts.reduce((x, p) => x + p.c, 0))})`;
}

/* ---- Rundreisen: hin mit Ware, zurück mit Ware ----
   Je Richtung die lohnendsten Waren, bis der Frachtraum voll ist (beste Menge je Ware, nach Gewinn je m³ gepackt).
   Sprungkosten für Hin- und Rückweg werden einmal abgezogen. */
function legFill(rows) {
  const cap = Number(state.settings.cargo) || 0, cash = num(state.settings.capital) && state.settings.capital > 0 ? state.settings.capital : Infinity;
  /* Reihenfolge: Gewinn je Anteil der knapperen Grenze (Frachtraum oder Kasse) */
  const per = r => r.gross / Math.max(1e-12, r.units * r.g.vol / Math.max(cap, 1e-9), isFinite(cash) ? r.units * r.avgB / cash : 0);
  let left = cap, money_ = cash, sum = 0, cost = 0, t = 0;
  const pick = [];
  for (const r of rows.filter(r => r.units > 0 && r.gross > 0).sort((x, y) => per(y) - per(x))) {
    /* passt nicht mehr ganz in Frachtraum oder Kasse: nur so viele Stück wie gehen (Gewinn anteilig, eher zu niedrig) */
    const n = Math.min(r.units, Math.floor(left / Math.max(1e-9, r.g.vol) + 1e-9), Math.floor(money_ / r.avgB + 1e-9));
    if (n < 1) continue;
    const f = n / r.units, v = n * r.g.vol, c = n * r.avgB;
    left -= v; money_ -= c; sum += r.gross * f; cost += c; t += massT(r.g.id, n) || 0; pick.push(f < 1 ? {...r, units: n, gross: r.gross * f} : r);
  }
  return {sum, cost, pick, used: cap - left, t};
}
function roundTrips(all) {
  const by = {};
  for (const r of all) (by[r.a.id + '|' + r.b.id] ||= []).push(r);
  const out = [], sts = useSt();
  sts.forEach((a, i) => sts.slice(i + 1).forEach(b => {
    const j = jumps(a.id, b.id); if (!j) return;
    const hin = legFill(by[a.id + '|' + b.id] || []), back = legFill(by[b.id + '|' + a.id] || []);
    if (!hin.pick.length && !back.pick.length) return;
    const jc = 2 * j * jumpCost();
    out.push({a, b, j, hin, back, jc, net: hin.sum + back.sum - jc});
  }));
  return out.sort((x, y) => y.net - x.net);
}
function roundCard(all, f) {
  const list = roundTrips(all).filter(r => (!f.st || r.a.id === f.st || r.b.id === f.st) && (!f.sys || r.a.system === f.sys || r.b.system === f.sys));
  const leg = L => L.pick.length ? L.pick.map(r => `${esc(r.g.name)} ${fmt(r.units)} Stk. <span class="rank">(${gain(Math.round(r.gross), ' Cr')})</span>`).join('<br>') + `<div class="rank">${fmt(Math.round(L.used))} m³${L.t ? ` · ${fmt(Math.round(L.t))} t` : ''} · Einkauf ${money(L.cost)} · Gewinn ${money(L.sum)}</div>` : '<span class="u">leer</span>';
  const top = list.slice(0, ui.more.round ? 40 : 6);
  return `<details class="fold card"${(ui.open?.round ?? true) ? ' open' : ''} data-fold="round"><summary><b>Rundreisen</b> <span class="rank">hin und zurück mit Ware, Sprungkosten abgezogen</span></summary>`
    + (top.length ? `<div class="tw"><table><thead><tr><th>Strecke</th><th>Sprünge</th><th>Hinweg</th><th>Rückweg</th><th>Sprungkosten</th><th>Gewinn je Runde</th></tr></thead><tbody>${top.map(r => `<tr><td>${esc(r.a.name)} → ${esc(r.b.name)} → ${esc(r.a.name)}</td><td>${fmt(r.j)} + ${fmt(r.j)}</td><td>${leg(r.hin)}</td><td>${leg(r.back)}</td><td>${money(r.jc)}</td><td><b>${gain(Math.round(r.net), ' Cr')}</b></td></tr>`).join('')}</tbody></table></div>`
      + (list.length > top.length && !ui.more.round ? `<div class="more"><button data-act="more" data-key="round">Alle ${fmt(list.length)} Strecken</button></div>` : '')
      : '<div class="u">Keine Strecke mit Ware in mindestens eine Richtung.</div>')
    + `<div class="sub">Annahme: alle Märkte stehen auf Normalbestand. Je Richtung zählt die beste Menge jeder Ware, bis der Frachtraum (${fmt(Number(state.settings.cargo) || 0)} m³) voll ist. Einkauf = nötiges Startkapital für diese Richtung.</div>
    <div class="row"><label title="Höchstens so viel Geld für den Einkauf je Richtung. Leer = unbegrenzt.">Startkapital (Cr)<input data-set="capital" inputmode="decimal" value="${num(state.settings.capital) ? state.settings.capital : ''}" placeholder="unbegrenzt"></label></div></details>`;
}

/* ---- Marktaufträge der Spieler ----
   Kaufauftrag: jemand sucht Ware zum Stückpreis, wer liefert, bekommt ihn (minus Umsatzsteuer).
   Verkaufsauftrag: jemand bietet Ware an, wer kauft, zahlt den Stückpreis (ohne Gebühr).
   Gebühren laut Spieldaten (ORDERS): zusammen 3 % vom Auftragswert; 1 % Maklergebühr zahlt, wer einstellt (mind. 10 Cr,
   nicht erstattet, auch wenn niemand liefert), 2 % Umsatzsteuer zahlt, wer die Ware gibt. Laufzeit 7 Tage. */
const ORD = typeof ORDERS !== 'undefined' ? ORDERS : {fee: 0.03, place: 1 / 3, minFee: 10, hours: 168, maxOpen: 20};
const ordTax = () => ORD.fee * (1 - ORD.place), ordPlace = V => Math.max(ORD.minFee, ORD.fee * ORD.place * V);
const ORD_KINDS = [['sucht', 'Ein Spieler sucht Ware (ich liefere)'], ['bietet', 'Ein Spieler bietet Ware an (ich kaufe)'], ['kauf', 'Ich stelle einen Kaufauftrag ein'], ['verk', 'Ich stelle einen Verkaufsauftrag ein']];
function ordEdit(t) {
  const o = ui.ord ||= {}, k = t.dataset.ord;
  o[k] = k === 'p' || k === 'q' ? parseNum(t.value) : t.value;
  render();
}
/* Handel mit Spielern: der Verkaufspreis steht im Auftrag, zu rechnen sind nur die Kosten der Ware.
   Möglichkeiten: hier kaufen, woanders kaufen + Hin- und Rückflug, selbst herstellen. net = was du je Stück bekommst (nach Gebühren). */
function ordSource(res, g, st, q, net, others) {
  const b0 = res.b0, unit = [];
  if (b0 != null) {
    const n = Math.min(q, buyMax(g, st)), c = n >= 1 ? buyCost(g, b0, n, st) : null;
    if (c != null) { res.opts.push({l: `Beim Händler hier kaufen${n < q ? ` (nur ${fmt(n)} Stk. auf Lager)` : ''}`, v: n * net - c, note: `Einkauf ${money(c)} für ${fmt(n)} Stk. (Ø ${money(c / n)}), Auftrag zahlt ${money(n * net)}`}); unit.push(b0); }
  }
  let bo = null;
  for (const x of others) {
    const bx = price(g, x.id, 'buy'); if (bx == null) continue;
    const N = Math.min(q, buyMax(g, x.id)); if (!(N >= 1)) continue;
    /* nur so viel, wie sich lohnt (der Kaufpreis steigt mit jedem Stück); lohnt kein Stück, zählt die ganze Menge */
    let n = 0; while (n < N && buyPrice(g, bx, n, x.id) < net) n++;
    if (!n) n = N;
    const c = buyCost(g, bx, n, x.id); if (c == null) continue;
    const tc = tripCost(x.id, st, true), v = n * net - c - tc;
    unit.push(bx + tc / q);
    if (!bo || v > bo.v) bo = {l: `In ${x.name} kaufen und herbringen${n < q ? ` (${fmt(n)} Stk.${n === N && N < q ? ', mehr hat die Station nicht' : ''})` : ''}`, v, note: `Einkauf ${money(c)} für ${fmt(n)} Stk. (Ø ${money(c / n)}) + ${fmt(jumps(x.id, st))}×2 Sprünge ${money(tc)}, Auftrag zahlt ${money(n * net)}${bx >= net ? ` · schon das erste Stück kostet ${money(bx)}, der Auftrag zahlt nach Gebühren ${money(net)}` : ''}`};
  }
  if (bo) res.opts.push(bo);
  /* Herstellen, einfache Rezepte: cheapest (Zwischenprodukte günstigst gekauft oder gebaut) */
  if (typeof cheapest === 'function') {
    const m = cheapest(g, [], true);
    if (m && m.rec) { res.opts.push({l: `Selbst herstellen (${m.rec.label || G(g)?.name || g})`, v: q * (net - m.cost), note: `Herstellkosten ${money(m.cost)} je Stück (Zutaten zum besten Kaufpreis, ohne Sprünge)${m.secs ? `, ${fmtT(m.secs * q)} Herstellzeit` : ''}`}); unit.push(m.cost); }
  }
  /* Raffinieren (Rezepte mit Nebenprodukten): Zutaten dort kaufen, wo sie am billigsten sind, oder selbst abbauen;
     dazu ein Hin- und Rückflug je fremdem System. Die ganzen Kosten zählen für die Auftragsware, Nebenprodukte bleiben dir. */
  const refBest = [null, null];
  for (const r of RECS()) {
    const o = r.outs && r.outs.find(x => x.good === g); if (!o || !(o.qty >= 1)) continue;
    const passes = Math.ceil(q / o.qty), by = r.outs.filter(x => x.good !== g).map(x => `${fmt(x.qty * passes)} ${G(x.good)?.name || x.good}`).join(', ');
    for (const mine of [false, true]) {
      let c = (r.fee || 0) * passes, ok = true, mined = false; const trips = new Set(), src = [];
      for (const i of r.ing) {
        const n = i.qty * passes;
        /* abbauen im eigenen System, sonst im nächstgelegenen */
        const ms = mine ? Object.entries(SYSINFO).filter(([id, v]) => (v.belts || []).some(b2 => b2.ore === i.good) && (id === st || jumps(id, st) != null))
          .sort((u, w) => (u[0] === st ? -1 : jumps(u[0], st)) - (w[0] === st ? -1 : jumps(w[0], st)))[0] : null;
        if (ms) { mined = true; if (ms[0] !== st) trips.add(ms[0]); src.push(`${fmt(n)} ${G(i.good)?.name || i.good} selbst abbauen (${S(ms[0])?.name || ms[0]})`); continue; }
        const bs = useSt().map(x => ({x, p: price(i.good, x.id, 'buy')})).filter(y => y.p != null).sort((u, w) => u.p - w.p)[0];
        if (!bs) { ok = false; break; }
        const bc = buyCost(i.good, bs.p, n, bs.x.id);
        c += bc ?? bs.p * n; if (bs.x.id !== st) trips.add(bs.x.id);
        src.push(`${fmt(n)} ${G(i.good)?.name || i.good} in ${bs.x.name} kaufen (ab ${money(bs.p)}${bc == null ? `, Lager hat nur ${fmt(buyMax(i.good, bs.x.id))} Stk., über mehrere Tage` : `, Ø ${money(bc / n)}`})`);
      }
      if (!ok || (mine && !mined)) continue;
      /* Erz kommt mit so vielen Fahrten, wie der Frachtraum (Handel-Tab) verlangt */
      const vol = r.ing.reduce((t, i) => t + i.qty * passes * (G(i.good)?.vol || CAT_VOL[i.good] || 1), 0), cargo = Number(state.settings.cargo) || 0;
      const nTrips = cargo > 0 ? Math.max(1, Math.ceil(vol / cargo)) : 1, tc = nTrips * [...trips].reduce((t, x) => t + tripCost(x, st, true), 0);
      const opt = ({l: `${mine ? 'Selbst abbauen und raffinieren' : 'Rohstoff kaufen und raffinieren'} (${r.label})`, v: q * net - c - tc, note: `${src.join(', ')}; Gebühren ${money((r.fee || 0) * passes)}${tc ? `, ${fmt(nTrips)}× Hin- und Rückflug ${money(tc)} (${fmt(vol)} m³ bei ${fmt(cargo)} m³ Frachtraum)` : ''}${mine ? ', Abbauzeit nicht eingerechnet' : ''}, ${fmtT(r.secs * passes / slotsOf(effWhere(r)))} Raffinerie${by ? `. Dazu bleiben dir ${by}` : ''}`});
      if (!refBest[+mine] || opt.v > refBest[+mine].v) refBest[+mine] = opt;
      if (!mine) unit.push((c + tc) / q);
    }
  }
  for (const x of refBest) if (x) res.opts.push(x);
  if (unit.length) { const lo = Math.min(...unit) / (net / (res.V / q)); res.band = {lo, txt: `Lohnt sich ab etwa ${money(lo)} je Stück (günstigste Beschaffung ${money(Math.min(...unit))} je Stück plus Gebühren).`}; }
}
/* Alle Möglichkeiten für einen Auftrag: opts = [{l: was du tust, v: Gewinn bzw. Vorteil in Cr, note: Rechnung}] */
function ordCalc(o) {
  const {k, st, g} = o, P = o.p, q = Math.max(1, Math.round(o.q || 1)), V = P * q;
  const b0 = price(g, st, 'buy'), s0 = price(g, st, 'sell');
  const buyHere = b0 != null ? buyCost(g, b0, q, st) : null, sellHere = s0 != null ? sellRev(g, s0, q, st) : null;
  const res = {q, V, b0, s0, opts: [], band: null};
  const others = useSt().filter(x => x.id !== st && jumps(x.id, st) != null);
  if (k === 'sucht') {
    const get = V * (1 - ordTax());
    res.get = get; res.cost = V * ordTax();
    ordSource(res, g, st, q, get / q, others);
  } else if (k === 'bietet') {
    res.cost = 0; res.pay = V;
    if (buyHere != null) res.opts.push({l: 'Statt beim Händler hier kaufen (wenn du die Ware sowieso brauchst)', v: buyHere - V, save: true, note: `Ersparnis: Händler verlangt für ${fmt(q)} Stk. ${money(buyHere)}`});
    if (sellHere) res.opts.push({l: 'Kaufen und gleich hier an den Händler verkaufen', v: sellHere.rev - V, note: `Händler zahlt ${money(sellHere.rev)}`});
    let bo = null;
    for (const x of others) {
      const sx = price(g, x.id, 'sell'); if (sx == null) continue;
      const R = sellRev(g, sx, q, x.id); if (!R || R.sold < q) continue;
      const tc = tripCost(st, x.id, true), v = R.rev - V - tc;
      if (!bo || v > bo.v) bo = {l: `Kaufen und in ${x.name} verkaufen`, v, note: `Erlös ${money(R.rev)} − ${fmt(jumps(st, x.id))}×2 Sprünge ${money(tc)}`};
    }
    if (bo) res.opts.push(bo);
    const pr = ordProcess(g, q, st, P);
    if (pr) res.opts.push({l: `Zu ${pr.name} verarbeiten und hier verkaufen`, v: pr.val - V, note: pr.note});
    if (b0 != null) res.band = {hi: b0, txt: `Unter ${money(b0)} je Stück ist das Angebot billiger als der Händler hier.`};
  } else if (k === 'kauf') {
    const fee = ordPlace(V); res.cost = fee; res.pay = V + fee;
    if (buyHere != null) res.opts.push({l: 'Statt beim Händler hier kaufen', v: buyHere - V - fee, note: `Händler verlangt ${money(buyHere)}, Auftrag kostet ${money(V)} + Maklergebühr ${money(fee)}`});
    if (s0 != null) {
      const lo = s0 / (1 - ordTax()), hi = b0 != null ? b0 / (1 + ORD.fee * ORD.place) : null;
      res.band = {lo, hi, txt: `Sinnvoller Stückpreis: ab ${money(lo)} (darunter verkaufen die Spieler lieber an den Händler)${hi ? ` bis ${money(hi)} (darüber ist der Händler billiger)` : ''}.`};
    }
  } else if (k === 'verk') {
    const fee = ordPlace(V), get = V - fee - V * ordTax(); res.cost = fee + V * ordTax(); res.get = get;
    ordSource(res, g, st, q, get / q, others);
  }
  res.opts.forEach(x => x.v = Math.round(x.v));
  return res;
}
/* Beste Weiterverarbeitung von q Stück g an Station st (ein Schritt): Rezepte mit g als Zutat, übrige Zutaten hier gekauft,
   Produkt hier verkauft (Preis fällt mit der Menge). Ergebnis = Wert der q Stück als Zutat (Erlös − Gebühren − übrige Zutaten). o_p = Stückpreis des Angebots. */
function ordProcess(g, q, st, o_p) {
  if (typeof RECS !== 'function') return null;
  let best_ = null;
  for (const r of RECS()) {
    if (r.outs) continue;
    const ing = r.ing.find(i => i.good === g), n = outPerPass(r);
    if (!ing || !(n >= 1)) continue;
    const passes = Math.floor(q / ing.qty); if (passes < 1) continue;
    const s0 = price(r.out, st, 'sell'); if (s0 == null) continue;
    let other = 0, ok = true;
    for (const i of r.ing) {
      if (i.good === g) continue;
      const b = price(i.good, st, 'buy'), c = b == null ? null : buyCost(i.good, b, i.qty * passes, st);
      if (c == null) { ok = false; break; }
      other += c;
    }
    /* nur echte Weiterverarbeitung: die angebotene Ware ist mindestens die Hälfte des Einsatzes (sonst zählt der Gewinn
       eines teuren Rezepts, z. B. Module der Stufe II, als Vorteil des Angebots) */
    if (!ok || ing.qty * passes * (o_p ?? 0) < other) continue;
    const R = sellRev(r.out, s0, passes * n, st);
    if (!R || R.sold < passes * n * 0.999) continue;
    const val = R.rev - (r.fee || 0) * passes - other, secs = passes * r.secs / slotsOf(effWhere(r));
    if (!best_ || val > best_.val) best_ = {val, name: G(r.out)?.name || r.out, note: `${fmt(passes * n)} Stk. für ${money(R.rev)} − Gebühren ${money((r.fee || 0) * passes)} − übrige Zutaten ${money(other)} · Dauer ${fmtT(secs)}${q % ing.qty ? ` · ${fmt(q % ing.qty)} Stk. bleiben übrig` : ''}`};
  }
  return best_;
}
/* Mehrere Aufträge auf einmal: je Zeile „Ware; Stückpreis; Menge“ (Art und Station wie oben) */
function ordParse(txt) {
  return String(txt || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(.+?)\s*[;:|\t]\s*([\d.,]+)\s*(?:cr)?\s*(?:[;:|\t×x]\s*([\d.,]+))?\s*(?:stk\.?|stück)?$/i);
    if (!m) return {line: l, err: 'nicht erkannt'};
    const nm = m[1].trim(), G1 = state.goods.find(x => x.name.toLowerCase() === nm.toLowerCase()) || (Object.keys(CAT_REF).find(x => x.toLowerCase() === nm.toLowerCase()));
    if (!G1) return {line: l, err: 'Ware unbekannt'};
    return {line: l, g: typeof G1 === 'string' ? G1 : G1.id, name: typeof G1 === 'string' ? G1 : G1.name, p: parseNum(m[2]), q: m[3] ? Math.max(1, Math.round(parseNum(m[3]))) : 1};
  });
}
function ordList(o) {
  const L = ordParse(o.list);
  if (!L.length) return '';
  const rows = L.map(x => {
    if (x.err) return {x};
    const R = ordCalc({k: o.k, st: o.st, g: x.g, p: x.p, q: x.q}), b = ordBest(R.opts), sv = R.opts.find(y => y.save);
    return {x, R, b, sv};
  }).sort((a, b) => (b.b?.v ?? -Infinity) - (a.b?.v ?? -Infinity));
  const tot = rows.reduce((t, r) => t + (r.b && r.b.v > 0 ? r.b.v : 0), 0);
  return `<div class="tw"><table><thead><tr><th>Ware</th><th>Stückpreis</th><th>Menge</th><th>Händler hier</th><th>Beste Möglichkeit</th><th>Gewinn bzw. Vorteil</th></tr></thead><tbody>${rows.map(({x, R, b, sv}) => x.err
    ? `<tr><td colspan="6" class="u">${esc(x.line)}: ${x.err}</td></tr>`
    : `<tr><td>${esc(x.name)}</td><td>${money(x.p)}</td><td>${fmt(x.q)}</td><td class="rank">kauft ${R.s0 != null ? money(R.s0) : '–'} · verkauft ${R.b0 != null ? money(R.b0) : '–'}</td><td>${b ? esc(b.l) + `<div class="rank">${b.note}</div>` : '<span class="u">keine Preise</span>'}${sv && sv !== b ? `<div class="rank">Ersparnis statt Händler: ${gain(sv.v, ' Cr')}</div>` : ''}</td><td><b>${b ? gain(b.v, ' Cr') : ''}</b></td></tr>`).join('')}</tbody></table></div>`
    + `<div class="sub">Zusammen ${gain(Math.round(tot), ' Cr')} aus den lohnenden Zeilen (jede Zeile einzeln gerechnet; „woanders“ zählt je Zeile einen eigenen Hin- und Rückflug).</div>`;
}
function ordCard() {
  const o = ui.ord ||= {k: 'sucht', st: homeSt(), g: 'Eisen', p: null, q: null};
  if (!S(o.st)) o.st = homeSt();
  /* auch Waren außerhalb der Warenliste, z. B. verpackte Schiffe (GX3, Armadillo …) */
  const gs = [...new Set([...state.goods.map(g => g.name), ...Object.keys(CAT_REF)])].sort((a, b) => a.localeCompare(b, 'de'));
  const G0 = state.goods.find(g => g.name === o.g || g.id === o.g) || (CAT_REF[o.g] ? {id: o.g, name: o.g, vol: CAT_VOL[o.g] || 1} : null), ok = !!G0 && num(o.p) && o.p > 0;
  let body = G0 ? '' : '<div class="u">Ware nicht gefunden.</div>';
  if (G0) {
    const R = ordCalc({...o, g: G0.id, p: ok ? o.p : (price(G0.id, o.st, 'sell') || 1)});
    const sold = state.stations.filter(x => price(G0.id, x.id, 'buy') != null && !noBuy(G0.id, x.id)).map(x => x.name);
    const shipNote = typeof HULLS !== 'undefined' && HULLS.some(h => h.id === G0.id) ? ` Verpacktes Schiff: ${fmt(G0.vol)} m³${massTxt(G0.id, 1)}; zu kaufen in ${sold.length === state.stations.length ? 'allen Systemen' : sold.join(', ') || 'keinem System'}.` : '';
    const head = `<div class="sub">${shipNote ? shipNote + '<br>' : ''}Händler hier: ${o.k === 'sucht' || o.k === 'verk' ? '' : `kauft an für ${R.s0 != null ? money(R.s0) : '–'}, `}verkauft für ${R.b0 != null ? money(R.b0) : '– (verkauft die Ware nicht)'} je Stück. ${R.band ? R.band.txt : ''}</div>`;
    if (!ok) body = head + '<div class="u">Stückpreis und Menge aus dem Auftrag eintragen, dann siehst du, ob er sich lohnt.</div>';
    else {
      const best = ordBest(R.opts);
      const verdict = !best ? '<span class="u">Kein Vergleich möglich: die Ware ist nirgends zu kaufen oder herzustellen.</span>' : best.v > 0 ? `<b class="g">Lohnt sich: +${money(best.v)}</b>&nbsp;mit „${esc(best.l)}“.` : `<b class="r">Lohnt sich nicht</b>&nbsp;(beste Möglichkeit ${money(best.v)}).`;
      const sum = `Auftragswert ${money(R.V)} (${fmt(R.q)} × ${money(o.p)})${R.cost ? `, Gebühren für dich ${money(R.cost)}` : ', keine Gebühr für dich'}${R.get != null ? `, du bekommst ${money(R.get)}` : ''}${R.pay != null ? `, du zahlst ${money(R.pay)}` : ''}.`;
      body = head + `<div class="ordv">${verdict}</div><div class="sub">${sum}</div>`
        + (R.opts.length ? `<div class="tw"><table><thead><tr><th>Möglichkeit</th><th>Gewinn bzw. Vorteil</th><th>Rechnung</th></tr></thead><tbody>${R.opts.map(x => `<tr><td>${esc(x.l)}</td><td>${gain(x.v, ' Cr')}</td><td class="rank">${x.note}</td></tr>`).join('')}</tbody></table></div>` : '');
    }
  }
  return `<details class="fold card"${(ui.open?.ord ?? true) ? ' open' : ''} data-fold="ord"><summary><b>Marktauftrag prüfen</b> <span class="rank">Aufträge anderer Spieler bedienen oder selbst einstellen</span></summary>
    <div class="row"><label>Art<select data-ord="k">${ORD_KINDS.map(([v, l]) => `<option value="${v}"${o.k === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Station<select data-ord="st">${opts(state.stations, o.st)}</select></label>
    <label>Ware<input data-ord="g" list="ordgl" value="${esc(o.g || '')}" autocomplete="off"></label><datalist id="ordgl">${gs.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <label>Stückpreis (Cr)<input data-ord="p" inputmode="decimal" value="${num(o.p) ? String(o.p).replace('.', ',') : ''}" placeholder="z. B. 156"></label>
    <label>Menge<input data-ord="q" inputmode="numeric" value="${num(o.q) ? o.q : ''}" placeholder="1"></label></div>
    ${body}
    <details class="fold sub-fold"${ui.open?.ordl ? ' open' : ''} data-fold="ordl"><summary><b>Mehrere Aufträge auf einmal</b> <span class="rank">Art und Station wie oben</span></summary>
    <div class="row"><label style="flex:1 1 420px">Je Zeile: Ware; Stückpreis; Menge<textarea data-ord="list" rows="4" placeholder="Eisen; 120; 5000&#10;Läufe; 1300; 40">${esc(o.list || '')}</textarea></label></div>${ordList(o)}</details>
    <div class="sub">Gebühren laut Spieldaten: ${fmt(ORD.fee * 100)} % vom Auftragswert. ${fmt(Math.round(ORD.fee * ORD.place * 1000) / 10)} % Maklergebühr zahlt, wer einstellt (mind. ${fmt(ORD.minFee)} Cr, auch wenn niemand liefert), ${fmt(Math.round(ordTax() * 1000) / 10)} % Umsatzsteuer zahlt, wer die Ware gibt. Wer einen Verkaufsauftrag bedient, zahlt nichts extra. Aufträge laufen ${fmt(ORD.hours / 24)} Tage, höchstens ${fmt(ORD.maxOpen)} offene je System. „Woanders“ rechnet Hin- und Rückflug mit ${money(jumpCost())} je Sprung.</div></details>`;
}

/* Schalter „PvP-Gebiete meiden“ (auch oben in der Kopfzeile) */
const pvpBox = () => `<input type="checkbox" data-pvp${noPvp() ? ' checked' : ''}>`;

/* Beste Möglichkeit: echte Gewinne (verkaufen, verarbeiten) gehen vor einer bloßen Ersparnis */
function ordBest(opts) {
  const pick = L => L.reduce((m, x) => !m || x.v > m.v ? x : m, null), g = pick(opts.filter(x => !x.save));
  return g && (g.v > 0 || !opts.some(x => x.save)) ? g : pick(opts);
}
