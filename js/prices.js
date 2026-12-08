/* Tabs Preise und Empfehlung */
"use strict";
/* ---- Preise ---- */
function sellNote() {
  const s = sellPct(), src = s.src === 'eigen' ? 'eigener Wert' : s.src === 'gelernt' ? `aus ${s.n} deiner eingetragenen Verkaufspreise gelernt` : 'im Spiel bestätigt bei normalem Lager (Station Mistral), bis du mindestens 3 Verkaufspreise einträgst';
  return `Gerechnet wird mit dem Verkaufspreis: ohne eigenen Eintrag ${fmt(s.pct)} % vom Wiki-Grundpreis (${src}). Mengenabschlag ${qtyOn() ? 'an: je mehr du an einer Station verkaufst, desto tiefer fällt der Preis, bis zum Wiki-Mindestpreis bei vollem Lager' : 'aus'} (Einstellungen im Tab „Preise“).`;
}
function sellCard() {
  const st = state.settings, auto = sellPct(), gs = state.goods.filter(g => MINP[g.id]).sort((a, b) => a.name.localeCompare(b.name, 'de')), cal = Object.entries(state.depth || {}).filter(([g, d]) => d > 0 && G(g));
  const ex = 'Eisen', exP = sellEst(ex), exD = depth(ex), exR = n => sellRev(ex, exP, n);
  return `<h2>Verkaufspreis und Mengenabschlag</h2><div class="card"><div class="row">
  <label>Verkaufspreis ohne Eintrag (% vom Grundpreis)<input inputmode="decimal" data-set="sellPct" placeholder="automatisch: ${fmt(auto.src === 'eigen' ? SELL_DEF : auto.pct)}" value="${num(st.sellPct) && st.sellPct > 0 ? String(st.sellPct).replace('.', ',') : ''}"></label>
  <label>Markttiefe ohne Kalibrierung (Cr Warenwert bis Lager voll)<input inputmode="decimal" data-set="depthCr" placeholder="${fmt(DEPTH_DEF)}" value="${st.depthCr > 0 ? st.depthCr : ''}"></label>
  <label style="flex-direction:row;align-items:center;color:var(--tx)"><input type="checkbox" data-qty${qtyOn() ? ' checked' : ''} style="min-height:auto;width:22px;height:22px">Mengenabschlag einrechnen</label></div>
  <div class="sub">${sellNote()}</div>
  <div class="sub"><b>Woher das kommt:</b> Laut Fan-Wiki ist der Grundpreis der Preis bei normalem Lagerbestand in tau Ceti, „Min.“ der schlechteste Verkaufspreis bei vollem Lager (Eisen: Grundpreis ${money(REF[ex])}, Min. ${money(MINP[ex])}). Seit 0.6.1 zeigt das Spiel vor dem Verkauf Gesamterlös und Ø-Preis und meldet, wenn der Markt weniger abnimmt. <b>Annahmen</b> (nicht offiziell): Der Preis fällt je Stück um denselben Faktor, vom Startpreis bis Min.; danach nimmt der Markt nichts mehr. Ohne Kalibrierung ist das Lager nach ${fmt(st.depthCr > 0 ? st.depthCr : DEPTH_DEF)} Cr Warenwert voll, mindestens aber nach ${DEPTH_MIN} Stück. Jeder Verkauf startet bei Normalbestand; wie schnell sich das Lager erholt, ist unbekannt. Beispiel Eisen mit diesen Werten: 1. Stück ${money(exP)}, ${isFinite(exD) ? `Lager voll nach ${fmt(Math.round(exD))} Stück, 500 Stück bringen Ø ${money(Math.round(exR(500).avg))}` : 'ohne Mengenabschlag'}.</div>
  <div style="margin-top:10px"><b>Aus dem Spiel kalibrieren</b> <span class="rank">Verkaufsmenge im Markt einstellen und Preis für 1 Stück sowie den angezeigten Ø-Preis abschreiben. Das ersetzt die Schätzung der Markttiefe für diese Ware.</span></div>
  <div class="row"><label>Ware<select id="cal-g">${opts(gs, ui.calG || 'Eisen')}</select></label><label>Preis 1 Stück<input id="cal-p" inputmode="decimal" style="width:110px"></label><label>Menge<input id="cal-q" inputmode="numeric" style="width:110px"></label><label>Ø-Preis laut Spiel<input id="cal-a" inputmode="decimal" style="width:110px"></label><button class="b" data-act="calib">Übernehmen</button></div>
  ${cal.length ? `<div class="sub">Kalibriert: ${cal.map(([g, d]) => `${esc(G(g).name)}: Lager voll nach ${isFinite(d) ? fmt(Math.round(d)) + ' Stück' : '∞'} <button class="d" data-act="calDel" data-id="${esc(g)}" title="Kalibrierung löschen">×</button>`).join(' · ')}</div>` : ''}</div>`;
}
function calib() {
  const g = document.getElementById('cal-g').value, v = id => parseNum(document.getElementById(id).value);
  const p0 = v('cal-p'), q = v('cal-q'), a = v('cal-a');
  ui.calG = g;
  if (!(p0 > 0 && q > 0 && a > 0)) return toast('Bitte Preis für 1 Stück, Menge und Ø-Preis eintragen.');
  if (a > p0) return toast('Der Ø-Preis kann beim Verkaufen nicht über dem Preis für 1 Stück liegen.');
  const D = calibDepth(g, p0, q, a);
  if (D == null) return toast('Für diese Ware ist kein Mindestpreis bekannt.');
  state.depth = state.depth || {}; state.depth[g] = isFinite(D) ? Math.round(D) : 1e12;
  save(); render(); toast(`${G(g)?.name || g}: Lager voll nach etwa ${isFinite(D) ? fmt(Math.round(D)) : '∞'} Stück.`);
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
  return ocrPanel() + filt + `<div class="sub">Kauf = was du zahlst, Verkauf = was du bekommst. Graue Werte sind Schätzungen (Ø Wiki-Grundpreis, ≈ geschätzter Verkauf). Einträge älter als 24 Std sind gelb. Enter springt zum nächsten Feld.</div>
  ${state.goods.length && state.stations.length ? `<div class="tw tall"><table class="prices"><thead><tr><th>Ware</th>${head}</tr></thead><tbody id="pbody">${pb.html}</tbody></table></div><div id="pmore">${pb.more}</div>` : HINT}`
  + pricesRest();
}
function priceRows(goods) {
  return goods.map(g => `<tr data-gn="${esc(g.name.toLowerCase())}"><td><b>${esc(g.name)}</b><br><span class="rank">${fmt(g.vol)} m³${volGuess(g) ? ' (geschätzt)' : ''} · ${esc(g.cat)}</span></td>${state.stations.map(s => {
    const p = state.prices[g.id + "|" + s.id], k = g.id + "|" + s.id;
    const old = p && Date.now() - p.ts > 864e5;
    const v = x => p && num(p[x]) ? String(p[x]).replace(".", ",") : "";
    return `<td><div class="pc${old ? " old" : ""}"><label>Kauf <input inputmode="decimal" data-price="${k}|buy" placeholder="${refTxt(g.id)}" value="${v("buy")}"></label><label>Verk. <input inputmode="decimal" data-price="${k}|sell" placeholder="${sellEst(g.id) ? '≈ ' + fmt(sellEst(g.id)) : ''}" value="${v("sell")}"></label><small>${p ? age(p.ts) : REF[g.id] ? "Schätzung" : "–"}</small></div></td>`;
  }).join("")}</tr>`).join("") || `<tr><td colspan="${state.stations.length + 1}" class="u">Keine Ware passt zu den Filtern.</td></tr>`;
}
function pricesRest() {
  const pairs = [];
  state.stations.forEach((a, i) => state.stations.slice(i + 1).forEach(b => pairs.push([a, b])));
  return `
  <h2>Einstellungen</h2><div class="card"><div class="row"><label>Frachtraum (m³)<input inputmode="decimal" data-set="cargo" value="${state.settings.cargo}"></label></div>
  <div class="sub">Reisezeit in Minuten (einfache Strecke, optional):</div><div class="row">${pairs.map(([a, b]) => `<label>${esc(a.name)} ↔ ${esc(b.name)}<input inputmode="decimal" data-set="t:${a.id}|${b.id}" value="${state.settings.travel[a.id + "|" + b.id] ?? ""}"></label>`).join("") || `<span class="u">Mindestens zwei Stationen nötig.</span>`}</div></div>
  ${sellCard()}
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

/* ---- Empfehlung ---- */
function renderRec() {
  const trades = tradeRows().filter(r => r.load > 0).sort((a, b) => b.load - a.load).slice(0, 5);
  const recs = recRows().filter(x => x.profit != null && x.profit > 0).sort((a, b) => (b.perHour ?? -1) - (a.perHour ?? -1) || b.profit - a.profit).slice(0, 5);
  const sm = smeltRows().filter(x => x.net != null && x.net > 0).sort((a, b) => (b.perHour ?? -1) - (a.perHour ?? -1)).slice(0, 5);
  if (!trades.length && !recs.length && !sm.length) return HINT;
  return `<div class="card"><div class="row">${tierBar()}</div>${ownCount() ? '' : '<div class="sub">Noch keine eigenen Preise: die Empfehlungen beruhen auf Wiki-Schätzungen. Für verlässliche Zahlen trage Preise im Tab „Preise“ ein.</div>'}</div><h2>Top 5 Handelsrouten</h2><div class="cards">${trades.map((r, i) => `<div class="card"><div class="rank">#${i + 1}</div>Kaufe ${esc(r.g.name)} in ${esc(r.a.name)} für ${money(r.bu)}, verkaufe in ${esc(r.b.name)} für ${money(r.se)}, Gewinn pro Ladung <span class="g">${money(r.load)}</span> (${r.units} Stück).</div>`).join("") || `<div class="hint">Keine Route mit Gewinn. Handel braucht echte Kauf- und Verkaufspreise von mindestens zwei Stationen. <button class="lnk" data-tab="prices">Preise eintragen</button></div>`}</div>
  <h2>Top 5 Herstellungsrezepte</h2><div class="cards">${recs.map((x, i) => `<div class="card"><div class="rank">#${i + 1}</div>Stelle ${esc(x.g.name)} (${esc(x.r.where)}) für ${money(x.cost)} her und verkaufe für ${money(x.sell)}: Gewinn pro Stück <span class="g">${money(x.profit)}</span>${x.perHour != null ? `, pro Stunde <span class="g">${money(x.perHour)}</span>` : ""}.</div>`).join("") || `<div class="hint">Kein profitables Rezept.</div>`}</div><h2>Top 5 Schmelzrezepte</h2><div class="cards">${sm.map((x, i) => `<div class="card"><div class="rank">#${i + 1}</div>${esc(x.r.label)}: Produkte im Wert von ${money(x.outVal)}, Gebühr ${money(x.r.fee || 0)}, Netto pro Durchgang <span class="g">${money(x.net)}</span>${x.perHour != null ? ` (${money(x.perHour)}/Std)` : ''}${x.gainVsSale != null ? `; gegenüber dem direkten Erzverkauf ${x.gainVsSale >= 0 ? '+' : '−'}${money(Math.abs(x.gainVsSale))}` : ''}.</div>`).join("") || `<div class="hint">Kein profitables Schmelzrezept (Preise eintragen, Erz ggf. auf „selbst abbauen“).</div>`}</div>`;
}
