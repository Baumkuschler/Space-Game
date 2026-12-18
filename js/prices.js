/* Tab Markt & Preise */
"use strict";
/* ---- Preise ---- */
function sellNote() {
  const s = sellPct(), src = s.src === 'eigen' ? 'eigener Wert' : s.src === 'gelernt' ? `aus ${s.n} deiner eingetragenen Verkaufspreise gelernt` : 'im Spiel bestätigt bei normalem Lager (Station Mistral), bis du mindestens 3 Verkaufspreise einträgst';
  return `Gerechnet wird mit dem Verkaufspreis: ohne eigenen Eintrag ${fmt(s.pct)} % vom Grundpreis (${src}). Mengenabschlag ${qtyOn() ? 'an: jedes verkaufte Stück füllt das Lager und senkt den Preis (im Spiel gemessene Kurve), bis zum Mindestpreis' : 'aus'} (Einstellungen unter „Markt &amp; Preise“ → Marktmodell).`;
}
function sellCard() {
  const st = state.settings, auto = sellPct(), gs = state.goods.filter(g => MINP[g.id]).sort((a, b) => a.name.localeCompare(b.name, 'de')), cal = Object.entries(state.nstock || {}).filter(([g, d]) => d > 0 && G(g));
  const ex = 'Läufe', exP = sellEst(ex), exD = depth(ex, exP), exR = n => sellRev(ex, exP, n);
  return `<details class="fold"${ui.open?.mkt ? ' open' : ''} data-fold="mkt"><summary><h2>⚙️ Marktmodell <span class="rank">gilt für alle Reiter · Verkauf ${fmt(auto.pct)} %, Kauf ${fmt(buyPct())} % vom Grundpreis, Mengenabschlag ${qtyOn() ? 'an' : 'aus'}</span></h2></summary><div class="card"><div class="row">
  <label>Verkaufspreis ohne Eintrag (% vom Grundpreis)<input inputmode="decimal" data-set="sellPct" placeholder="automatisch: ${fmt(auto.src === 'eigen' ? SELL_DEF : auto.pct)}" value="${num(st.sellPct) && st.sellPct > 0 ? String(st.sellPct).replace('.', ',') : ''}"></label>
  <label>Kaufpreis ohne Eintrag (% vom Grundpreis)<input inputmode="decimal" data-set="buyPct" placeholder="${fmt(BUY_DEF)} (gemessen)" value="${num(st.buyPct) && st.buyPct > 0 ? String(st.buyPct).replace('.', ',') : ''}"></label>
  <label>Normalbestand, wenn unbekannt (Stück)<input inputmode="decimal" data-set="nstockDef" placeholder="${fmt(NSTOCK_DEF)}" value="${st.nstockDef > 0 ? st.nstockDef : ''}"></label>
  <label>Piloten der letzten 24 h<input inputmode="decimal" data-set="pilots" placeholder="viele (gemessen)" value="${st.pilots > 0 ? st.pilots : ''}"></label>
  <label>oder Markttiefe-Faktor direkt<input inputmode="decimal" data-set="depthF" placeholder="${fmt(depthF())}" value="${st.depthF > 0 ? String(st.depthF).replace('.', ',') : ''}"></label>
  <label style="flex-direction:row;align-items:center;color:var(--tx)"><input type="checkbox" data-qty${qtyOn() ? ' checked' : ''} style="min-height:auto;width:22px;height:22px">Mengenabschlag einrechnen</label></div>
  <div class="sub">${sellNote()}</div>
  <div class="sub"><b>Woher das kommt:</b> Spieldaten ${esc(GAME_VER)} (Staffel 2), passend zu den Messungen aus Staffel 1: Bei normalem Lager zahlt der Markt 85 % vom Grundpreis und verkauft für 115 %. Jedes verkaufte Stück erhöht den Lagerbestand um 1, der Preis fällt mit √((Normalbestand + 3) ÷ (Bestand + 3)), höchstens bis ${fmt(MARKET.minF * 100)} % des Grundpreises (Mindestpreis); leer gekauft steigt er bis ${fmt(MARKET.maxF * 100)} %. Normalbestand und Höchstbestand je Ware kommen aus dem Spielkatalog (${fmt(Object.keys(CAT_STOCK).length)} Waren). Seit Staffel 2 wachsen die Lager von Massenwaren (Erze, Metalle, Teile) mit der Zahl der Piloten der letzten 24 Stunden: Faktor (Piloten ÷ 5)^0,9, mindestens 1, höchstens ${fmt(MARKET.depthMax)} – aktuell <b>×${fmt(depthF())}</b>. Am 18.12. in tau Ceti abgelesen: Eisen 245.426, Eisen-Nickel-Erz 809.562 bei Preisen am Grundpreis, also der Höchstfaktor ${fmt(DEPTH_DEF)} (Standard, solange du nichts einträgst). Den Faktor findest du so: Normalbestand im Markt ablesen und durch den Katalogwert teilen (Eisen: ${fmt(CAT_STOCK.Eisen ? CAT_STOCK.Eisen[0] : 0)}). Ein Lager erholt sich zur Hälfte in ${fmt(MARKET.halfLife)} Minuten. Beispiel Läufe (Normalbestand ${fmt(nstock(ex))}): 1. Stück ${money(Math.round(exP))}, 50 Stück bringen Ø ${money(Math.round(exR(50).avg))}, der Markt nimmt höchstens ${fmt(Math.round(exD))} Stück.</div>
  <div style="margin-top:10px"><b>Normalbestand eintragen</b> <span class="rank">Am einfachsten die Spalte „Bestand“ im Markt ablesen, solange niemand verkauft hat. Oder aus der Verkaufsvorschau: Preis für 1 Stück, Menge und Ø-Preis abschreiben.</span></div>
  <div class="row"><label>Ware<select id="cal-g">${opts(gs, ui.calG || 'Eisen')}</select></label><label>Bestand im Markt<input id="cal-s" inputmode="numeric" style="width:110px"></label><span class="rank">oder</span><label>Preis 1 Stück<input id="cal-p" inputmode="decimal" style="width:110px"></label><label>Menge<input id="cal-q" inputmode="numeric" style="width:110px"></label><label>Ø-Preis laut Spiel<input id="cal-a" inputmode="decimal" style="width:110px"></label><button class="b" data-act="calib">Übernehmen</button></div>
  ${cal.length ? `<div class="sub">Eingetragen: ${cal.map(([g, d]) => `${esc(G(g).name)}: Normalbestand ${isFinite(d) ? fmt(Math.round(d)) : '∞'} <button class="d" data-act="calDel" data-id="${esc(g)}" title="Eintrag löschen">×</button>`).join(' · ')}</div>` : ''}</div></details>`;
}
function calib() {
  const g = document.getElementById('cal-g').value, v = id => parseNum(document.getElementById(id).value);
  const sN = v('cal-s'), p0 = v('cal-p'), q = v('cal-q'), a = v('cal-a');
  ui.calG = g;
  let T = sN > 0 ? sN : null;
  if (T == null) {
    if (!(p0 > 0 && q > 0 && a > 0)) return toast('Bitte den Bestand oder Preis für 1 Stück, Menge und Ø-Preis eintragen.');
    if (a > p0) return toast('Der Ø-Preis kann beim Verkaufen nicht über dem Preis für 1 Stück liegen.');
    T = calibStock(g, p0, q, a);
    if (T == null) return toast('Aus diesen Zahlen lässt sich kein Bestand berechnen.');
  }
  state.nstock = state.nstock || {}; state.nstock[g] = isFinite(T) ? Math.max(1, Math.round(T)) : 1e9;
  save(); render(); toast(`${G(g)?.name || g}: Normalbestand ${isFinite(T) ? fmt(Math.max(1, Math.round(T))) : '∞'} Stück.`);
}
function priceGoods() {
  const f = ui.pf, has = g => state.stations.some(s => { const p = state.prices[g.id + '|' + s.id]; return p && (num(p.buy) || num(p.sell)); });
  return state.goods.filter(g => (!f.cat || g.cat === f.cat) && (!f.own || has(g)) && (!ui.q || g.name.toLowerCase().includes(ui.q)));
}
function priceBody() {
  const list = priceGoods(), shown = list.slice(0, ui.plim);
  return {list, html: priceRows(shown), more: list.length > shown.length ? `<div class="more"><span class="rank">${fmt(shown.length)} von ${fmt(list.length)} Waren</span><button data-act="pmore">Alle ${fmt(list.length)} anzeigen</button></div>` : ''};
}
function renderPrices() {
  const head = state.stations.map(s => `<th>${esc(s.name)}${s.system !== s.name ? `<br><span class="rank">${esc(s.system)}</span>` : ''}</th>`).join(""), pb = priceBody();
  const filt = `<div class="row pfilt"><input id="q" data-q type="search" placeholder="🔎 Ware suchen ( / )" value="${esc(ui.q || '')}" style="flex:1;min-width:200px" aria-label="Ware suchen">
    <select data-pf="cat" aria-label="Kategorie"><option value="">Alle Kategorien</option>${CATS.map(c => `<option${ui.pf.cat === c ? ' selected' : ''}>${c}</option>`).join('')}</select>
    <label class="chk"><input type="checkbox" data-pf="own"${ui.pf.own ? ' checked' : ''}>Nur mit eigenen Preisen</label></div>`;
  return sellCard() + `<h2>Preise je Ware und Station</h2><div class="sub">Eintragen musst du nur, was von der Schätzung abweicht: Bei normalem Lager zahlt der Markt im Spiel ${fmt(sellPct().pct)} % vom Grundpreis und verlangt ${fmt(buyPct())} % (gemessen). Eigene Preise lohnen sich für andere Systeme und wenn das Lager nicht normal ist.</div>` + ocrPanel() + filt + `<div class="sub">Kauf = was du zahlst, Verkauf = was du bekommst. Graue Werte sind Schätzungen (Ø Wiki-Grundpreis, ≈ geschätzter Verkauf). Einträge älter als 24 Std sind gelb. Enter springt zum nächsten Feld.</div>
  ${state.goods.length && state.stations.length ? `<div class="tw tall"><table class="prices"><thead><tr><th>Ware</th>${head}</tr></thead><tbody id="pbody">${pb.html}</tbody></table></div><div id="pmore">${pb.more}</div>` : HINT}`
  + pricesRest();
}
function priceRows(goods) {
  return goods.map(g => `<tr data-gn="${esc(g.name.toLowerCase())}"><td><b>${esc(g.name)}</b><br><span class="rank">${fmt(g.vol)} m³${volGuess(g) ? ' (geschätzt)' : ''} · ${esc(g.cat)}</span></td>${state.stations.map(s => {
    const p = state.prices[g.id + "|" + s.id], k = g.id + "|" + s.id;
    const old = p && Date.now() - p.ts > 864e5;
    const v = x => p && num(p[x]) ? String(p[x]).replace(".", ",") : "";
    return `<td><div class="pc${old ? " old" : ""}"><label>Kauf <input inputmode="decimal" data-price="${k}|buy" placeholder="${buyEst(g.id) ? '≈ ' + fmt(buyEst(g.id)) : ''}" value="${v("buy")}"></label><label>Verk. <input inputmode="decimal" data-price="${k}|sell" placeholder="${sellEst(g.id) ? '≈ ' + fmt(sellEst(g.id)) : ''}" value="${v("sell")}"></label><small>${p ? age(p.ts) : REF[g.id] ? "Schätzung" : "–"}</small></div></td>`;
  }).join("")}</tr>`).join("") || `<tr><td colspan="${state.stations.length + 1}" class="u">Keine Ware passt zu den Filtern.</td></tr>`;
}
function pricesRest() {
  return `
  <details class="fold"${ui.open?.add ? ' open' : ''} data-fold="add"><summary><h2>Eigene Ware, Station oder Rezept hinzufügen</h2></summary>
  <div class="card"><b>Ware</b><div class="row"><label>Name<input id="ng-name"></label><label>Volumen (m³)<input id="ng-vol" inputmode="decimal" value="1"></label><label>Kategorie<select id="ng-cat">${CATS.map(c => `<option>${c}</option>`).join("")}</select></label><button class="b" data-act="addGood">Hinzufügen</button></div></div>
  <div class="card"><b>Station</b><div class="row"><label>Name<input id="ns-name"></label><label>Sternsystem<input id="ns-sys" list="sysl"></label><button class="b" data-act="addStation">Hinzufügen</button></div></div>
  <div class="card"><b>Rezept</b><div class="row"><label>Ergebnisware<select id="nr-out">${opts(state.goods, "")}</select></label><label>Ausbeute/Durchgang<input id="nr-yield" inputmode="decimal" value="1"></label><label>Ort<select id="nr-where"><option>Fabrik</option><option>Labor</option><option>Raffinerie</option><option>Schmelze an Bord</option><option>Raffinerie/Bordschmelze</option></select></label><label>Dauer (s)<input id="nr-secs" inputmode="decimal" value="120"></label><label>Gebühr (Cr)<input id="nr-fee" inputmode="decimal" value="0"></label></div>
  <label class="row" style="flex-direction:column;align-items:stretch;font-size:.8rem;color:var(--mut)">Zutaten, eine pro Zeile: „Name; Menge“<textarea id="nr-ing" style="min-height:80px" placeholder="Silizium; 2&#10;Eisen; 1"></textarea></label><button class="b" data-act="addRecipe">Rezept hinzufügen</button></div></details>
  <details class="fold"${ui.open?.man ? ' open' : ''} data-fold="man"><summary><h2>Waren, Stationen und Rezepte verwalten</h2></summary><div class="card">
  ${state.goods.map(g => `<div class="row"><input data-edit="good|${g.id}|name" value="${esc(g.name)}"><input data-edit="good|${g.id}|vol" inputmode="decimal" value="${String(g.vol).replace(".", ",")}" style="width:80px"><select data-edit="good|${g.id}|cat">${CATS.map(c => `<option${c === g.cat ? " selected" : ""}>${c}</option>`).join("")}</select><button class="d" data-act="del" data-kind="good" data-id="${g.id}">Löschen</button></div>`).join("")}
  <hr>${state.stations.map(s => `<div class="row"><input data-edit="st|${s.id}|name" value="${esc(s.name)}"><input data-edit="st|${s.id}|system" list="sysl" value="${esc(s.system)}"><button class="d" data-act="del" data-kind="st" data-id="${s.id}">Löschen</button></div>`).join("")}
  <hr>${state.recipes.map(r => `<div class="row"><span>${esc(r.label || G(r.out)?.name || "?")} ← ${r.ing.map(i => fmt(i.qty) + "× " + esc(G(i.good)?.name ?? "?")).join(", ")} · ${esc(r.where)} · ${r.secs} s · Ausbeute ${fmt(r.yield)}</span><select data-rtier="${r.id}"><option value="">Stufe auto (${tierOf(r)})</option><option value="1"${r.tier === 1 ? ' selected' : ''}>Stufe I</option><option value="2"${r.tier === 2 ? ' selected' : ''}>Stufe II</option></select><button class="d" data-act="del" data-kind="rec" data-id="${r.id}">Löschen</button></div>`).join("") || `<span class="u">Keine Rezepte.</span>`}</div></details>`;
}
