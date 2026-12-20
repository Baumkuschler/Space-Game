/* Schnellsuche, Tab Daten, Rendern, Ereignisse */
"use strict";
/* ---- Schnellsuche (Kopfzeile): Waren, Rezepte, Module, Schiffe; springt in den passenden Tab ---- */
function gsFind(q) {
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  const hit = t => t.toLowerCase().includes(q), r = [];
  HULLS.filter(h => hit(h.id + ' ' + h.role)).forEach(h => r.push(['ship', h.id, '🛠️ Schiff', h.id + ' · ' + h.role]));
  MODS.filter(m => hit(m.n)).forEach(m => r.push(['mod', m.n, '🧩 Modul', m.n]));
  state.goods.filter(g => hit(g.name) && !MOD[g.name]).forEach(g => r.push(['good', g.name, '🏷️ Ware', g.name]));
  RECS().filter(x => hit(recName(x))).forEach(x => r.push(['rec', x.id, '🏭 Rezept', recName(x) + ' · ' + (x.where || '')]));
  return r.slice(0, 10);
}
function gsShow(q) {
  const box = document.getElementById('gqr'), r = gsFind(q);
  box.hidden = !r.length && q.trim().length < 2;
  box.innerHTML = r.length ? r.map(([k, id, kind, l]) => `<button class="gsr" data-act="gsGo" data-k="${k}" data-id="${esc(id)}"><span class="rank">${kind}</span> ${esc(l)}</button>`).join('') : `<div class="rank" style="padding:8px">Nichts gefunden.</div>`;
}
function gsGo(t) {
  const {k, id} = t.dataset;
  if (k === 'ship') { shipState().id = id; ui.tab = 'ship'; }
  else if (k === 'mod') { ui.tab = 'ship'; ui.sh.q = id; ui.sh.slot = ''; ui.sh.db = true; }
  else if (k === 'good') { ui.tab = 'prices'; ui.q = id.toLowerCase(); }
  else { ui.tab = 'make'; ui.mk.q = ''; ui.mkSel = id; }
  try { localStorage.setItem('sg_tab2', ui.tab); } catch (e) {}
  const g = document.getElementById('gq'); g.value = ''; gsShow('');
  save(); render(); window.scrollTo(0, 0);
  if (k === 'mod') { const el = document.getElementById('sh-db'); if (el) el.scrollIntoView({block: 'start'}); }
}
document.addEventListener('input', e => { if (e.target.id === 'gq') gsShow(e.target.value); });
document.addEventListener('click', e => { if (!e.target.closest('.gs')) { const b = document.getElementById('gqr'); if (b) b.hidden = true; } });

/* ---- Daten ---- */
function renderData() {
  const kb = Math.round(JSON.stringify(state).length / 1024);
  return `<h2>Sicherung</h2><div class="card"><div class="sub" style="margin-top:0">Alles wird nur in diesem Browser gespeichert (${fmt(kb)} KB, ${fmt(ownCount())} eigene Preise). Lade ab und zu eine Sicherung herunter, z. B. bevor du den Browser-Verlauf löschst oder das Gerät wechselst.</div>
  <div class="row"><button class="b" data-act="download">⬇️ Sicherung herunterladen</button><label class="btnlike">⬆️ Sicherung laden<input type="file" accept=".json,application/json" data-restore hidden></label></div></div>
  <h2>Als Text austauschen</h2><div class="card"><div class="row"><button class="b" data-act="export">Export als JSON</button><button data-act="copy">Kopieren</button><button data-act="import">Import aus JSON</button><button class="d" data-act="reset">Zurücksetzen</button></div>
  ${ui.confirmReset ? `<div class="card" style="border-color:var(--bad)">Wirklich alle Daten auf die Beispieldaten zurücksetzen?<div class="row"><button class="d" data-act="reset-yes">Ja, zurücksetzen</button><button class="b" data-act="reset-no">Abbrechen</button></div></div>` : ""}
  <div class="sub">Export: JSON erscheint unten zum Kopieren. Import: JSON unten einfügen und „Import“ drücken.</div>
  <textarea id="json" spellcheck="false">${esc(ui.json)}</textarea></div>
  <h2>Marktpreise importieren</h2><div class="card">
  <div class="row"><label>Preise aus JSON-Datei<input type="file" id="mk-file" accept=".json,application/json" data-mkfile></label></div>
  <div class="row"><label style="flex:1;min-width:240px">Preisquelle (URL, wird beim Start geladen)<input id="mk-url" type="url" placeholder="https://…/preise.json" value="${esc(state.settings.marketUrl || '')}"></label><button class="b" data-act="mkSave">Speichern</button><button class="b" data-act="mkLoad">Jetzt laden</button></div>
  <div class="sub">Formate: {"Ware|Station": {buy, sell, ts}}, ein kompletter Export, oder eine Liste [{good, station, buy, sell, ts}] (Ware/Station als Id oder Name). Pro Ware und Station gewinnt der neuere Preis, lokale Eingaben bleiben erhalten. Die URL muss CORS erlauben (z. B. GitHub raw, Gist).</div>
  ${ui.marketMsg ? `<div class="sub">${esc(ui.marketMsg)}</div>` : ''}</div>`;
}

/* ---- Rendern ---- */
const R = {colony:renderColony, trade:renderTrade, ship:renderShip, make:renderMake, inv:renderInv, prices:renderPrices, data:renderData};
function render(skip) {
  sanitizeUi(); recCache = null;
  const tabs = document.getElementById("tabs");
  tabs.innerHTML = TABS.map(([k, l]) => `<button class="tab${ui.tab === k ? " on" : ""}" data-tab="${k}"${ui.tab === k ? ' aria-current="page"' : ''}>${l}</button>`).join("");
  /* nur der sichtbare Tab wird aufgebaut, die anderen beim Wechsel */
  for (const [k] of TABS) {
    const p = document.getElementById("p-" + k), on = ui.tab === k;
    p.className = "panel" + (on ? " on" : "");
    if (!on) p.innerHTML = ""; else if (k !== skip) p.innerHTML = R[k]();
  }
  const st = document.getElementById('status'); if (st) st.innerHTML = statusLine();
  const cur = tabs.querySelector('.tab.on'); if (cur && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = cur.offsetLeft - (tabs.clientWidth - cur.offsetWidth) / 2;
}
/* Kopfzeile: wie viele Preise sind echt eingetragen, wie viele geschätzt */
function statusLine() {
  return pvpPill() + statusPrices();
}
const pvpPill = () => `<label class="pill${noPvp() ? ' ok' : ''}" title="PvP-Systeme (${STATIONS.filter(s => isPvp(s.id)).map(s => s.name).join(', ')}) aus Handel, Rundreisen, Marktaufträgen, Verkaufen und besten Preisen herausnehmen">${pvpBox()} PvP meiden</label>`;
function statusPrices() {
  const n = ownCount(), tot = state.goods.length * state.stations.length, sp = sellPct();
  const newest = Math.max(0, ...Object.values(state.prices).map(p => p.ts || 0));
  return n ? `<span class="pill ok">💾 ${fmt(n)} eigene Preise</span><span class="pill">zuletzt ${age(newest)}</span><span class="pill" title="Ohne eigenen Eintrag: Verkauf = ${fmt(sp.pct)} % vom Wiki-Grundpreis (${sp.src})">${fmt(tot - n)} geschätzt</span>`
    : `<span class="pill warn" title="Ohne eigene Preise rechnet der Rechner mit Wiki-Grundpreisen und ${fmt(sp.pct)} % davon als Verkauf">⚠ Nur Schätzwerte, noch keine eigenen Preise</span> <button class="lnk" data-tab="prices">Preise eintragen</button>`;
}
function setTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('sg_theme', t); } catch (e) {}
}
function download() {
  const a = document.createElement('a'), d = new Date();
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'}));
  a.download = `space-game-rechner-${d.toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('Sicherung heruntergeladen.');
}

/* ---- Ereignisse ---- */
document.addEventListener("click", e => {
  const t = e.target.closest("[data-tab],[data-sort],[data-act]");
  if (!t) return;
  if (t.dataset.tab) { ui.tab = t.dataset.tab; try { localStorage.setItem('sg_tab2', ui.tab); } catch (e) {} render(); return; }
  if (t.dataset.sort) {
    const [key, k] = t.dataset.sort.split(":"), s = ui.sort[key];
    if (s.k === k) s.d = -s.d; else { s.k = k; s.d = -1; }
    render(); return;
  }
  const a = t.dataset.act, v = id => document.getElementById(id).value;
  if (a === "ocrApply") return ocrApply();
  if (a === "ocrCancel") { ui.ocr = null; render(); return; }
  if (a === 'gsGo') return gsGo(t);
  if (/^sh[A-Z]/.test(a)) return shipClick(a, t);
  if (a === 'invAdd') return invAdd();
  if (a === 'colAll' || a === 'colNone') { const s = colItems().find(x => x.n === +t.dataset.s); if (s) { s.items.forEach(x => colSet(x.id, a === 'colAll')); colSet('net#' + s.n, a === 'colAll'); } save(); render(); return; }
  if (a === 'valSt') { ui.valSt = t.dataset.id; const el = document.getElementById('val-results'); if (el) el.innerHTML = valResults(); return; }
  if (a === 'invView') { ui.invView = t.dataset.v; try { localStorage.setItem('sg_invview', ui.invView); } catch (e) {} render(); return; }
  if (a === 'more') { ui.more[t.dataset.key] = true; render(); return; }
  if (a === 'showAll') { ui.f.pos = false; render(); return; }
  if (a === 'pmore') { ui.plim = Infinity; render(); return; }
  if (a === 'theme') { const order = ['auto', 'dark', 'light'], cur = document.documentElement.dataset.theme || 'auto', nx = order[(order.indexOf(cur) + 1) % 3]; setTheme(nx); toast('Darstellung: ' + {auto:'wie System', dark:'dunkel', light:'hell'}[nx]); return; }
  if (a === 'download') { download(); return; }
  if (a === 'calib') { calib(); return; }
  if (a === 'calDel') { delete state.nstock[t.dataset.id]; save(); render(); return; }
  if (a === 'topSort') { const k = t.dataset.k, so = ui.topSort || {k: 'ph', d: -1}; ui.topSort = {k, d: so.k === k ? -so.d : +t.dataset.d}; invRefresh(); return; }
  if (a === 'topAll') { ui.topAll = !ui.topAll; invRefresh(); return; }
  if (a === 'invOpt') { const i = +t.dataset.i, os = invOptCached(); if (os[i]) { ui.inv.dep = os[i].depth; invRefresh(); } return; }
  if (a === 'invClear') { state.inv = {}; ui.invNote = {}; ui.invMsg = ''; save(); render(); return; }
  if (a === 'invDel') { delete state.inv[t.dataset.id]; delete ui.invNote[t.dataset.id]; save(); render(); return; }
  if (a === "mkSel") { ui.mkSel = ui.mkSel === t.dataset.id ? null : t.dataset.id; render(); const el = document.getElementById('mk-detail'); if (el) el.scrollIntoView({block: 'nearest', behavior: 'smooth'}); return; }
  if (a === "addGood") {
    const n = v("ng-name").trim(), vol = parseNum(v("ng-vol"));
    if (!n || vol == null || vol <= 0) return toast("Bitte Name und Volumen > 0 angeben.");
    if (state.goods.some(g => g.name.toLowerCase() === n.toLowerCase())) return toast("Diese Ware gibt es schon.");
    state.goods.push({id:uid("g"), name:n, vol, cat:v("ng-cat")});
  } else if (a === "addStation") {
    const n = v("ns-name").trim();
    if (!n) return toast("Bitte einen Namen angeben.");
    if (state.stations.some(s => s.name.toLowerCase() === n.toLowerCase())) return toast("Diese Station gibt es schon.");
    state.stations.push({id:uid("s"), name:n, system:v("ns-sys").trim() || "–"});
  } else if (a === "addRecipe") {
    const ing = [];
    for (const line of v("nr-ing").split("\n").filter(l => l.trim())) {
      const m = line.match(/^(.+?)\s*(?:;|:|×|\bx\b)\s*([\d.,]+)\s*$/i);
      const g = m && state.goods.find(g => g.name.toLowerCase() === m[1].trim().toLowerCase());
      if (!g) return toast("Zutat nicht erkannt: " + line.trim());
      ing.push({good:g.id, qty:parseNum(m[2])});
    }
    const y = parseNum(v("nr-yield")), secs = parseNum(v("nr-secs"));
    if (!ing.length || ing.some(i => !(i.qty > 0)) || !y || y <= 0 || secs == null || secs < 0) return toast("Bitte Zutaten, Ausbeute und Dauer angeben.");
    state.recipes.push({id:uid("r"), out:v("nr-out"), yield:y, where:v("nr-where"), secs, fee:parseNum(v("nr-fee")) || 0, ing});
  } else if (a === "del") {
    const {kind, id} = t.dataset;
    if (kind === "good") {
      state.goods = state.goods.filter(g => g.id !== id);
      state.recipes = state.recipes.filter(r => r.out !== id && !(r.outs || []).some(o => o.good === id) && !r.ing.some(i => i.good === id)); delete state.mode[id];
      for (const k of Object.keys(state.prices)) if (k.startsWith(id + "|")) delete state.prices[k];
    } else if (kind === "st") {
      state.stations = state.stations.filter(s => s.id !== id);
      for (const k of Object.keys(state.settings.travel)) if (k.split('|').includes(id)) delete state.settings.travel[k];
      for (const k of Object.keys(state.prices)) if (k.endsWith("|" + id)) delete state.prices[k];
    } else state.recipes = state.recipes.filter(r => r.id !== id);
  } else if (a === "export") { ui.json = JSON.stringify(state, null, 2); render(); return; }
  else if (a === "copy") {
    try { navigator.clipboard.writeText(document.getElementById("json").value).then(() => toast("Kopiert."), () => toast("Kopieren nicht möglich, bitte manuell markieren.")); }
    catch (err) { toast("Kopieren nicht möglich, bitte manuell markieren."); }
    return;
  } else if (a === "import") {
    try {
      const d = JSON.parse(document.getElementById("json").value);
      if (!Array.isArray(d.goods) || !Array.isArray(d.stations)) throw 0;
      state = Object.assign(defaults(), d);
      state.settings = Object.assign({cargo:100, travel:{}}, d.settings || {});
      state.prices = d.prices || {}; state.recipes = d.recipes || []; state.mode = d.mode || {}; state = sanitize(state);
      toast("Import erfolgreich.");
    } catch (err) { return toast("Ungültiges JSON."); }
  } else if (a === "reset") { ui.confirmReset = true; render(); return; }
  else if (a === "reset-no") { ui.confirmReset = false; render(); return; }
  else if (a === "mkSave" || a === "mkLoad") {
    const u = v("mk-url").trim();
    if (u && !/^https?:\/\//i.test(u)) return toast("Bitte eine http(s)-URL angeben.");
    state.settings.marketUrl = u; save();
    if (a === "mkSave") { toast(u ? "Preisquelle gespeichert." : "Preisquelle entfernt."); render(); return; }
    if (!u) return toast("Keine URL angegeben.");
    toast("Lade Preise …");
    loadMarketData(u).then(res => { applyMarketData(res, "URL"); render(); }, err => { ui.marketMsg = "URL: Laden fehlgeschlagen (" + err.message + ")."; toast(ui.marketMsg); render(); });
    return;
  }
  else if (a === "reset-yes") { state = defaults(); ui.confirmReset = false; ui.json = ""; toast("Zurückgesetzt."); }
  save(); render();
});

document.addEventListener('toggle', e => { const k = e.target.dataset?.fold; if (k) (ui.open ||= {})[k] = e.target.open; }, true);
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if (d.col) { colSet(d.col, t.checked); save(); render(); return; }
  if (d.colnet) { colNetSet(d.colnet, t.value); save(); render(); return; }
  if (d.restore !== undefined) {
    const f = t.files && t.files[0]; if (!f) return;
    f.text().then(txt => { ui.json = txt; ui.tab = 'data'; render(); document.querySelector('[data-act="import"]').click(); }, () => toast("Datei nicht lesbar."));
    return;
  }
  if (d.mkfile !== undefined) {
    const f = t.files && t.files[0]; if (!f) return;
    f.text().then(txt => { applyMarketData(parseMarketData(JSON.parse(txt)), f.name); render(); }, () => toast("Datei nicht lesbar."))
      .catch(err => { ui.marketMsg = f.name + ": ungültiges JSON (" + err.message + ")."; toast(ui.marketMsg); render(); });
    return;
  }
  if (d.ocr !== undefined || d.ocrSt !== undefined || d.ocrOrd !== undefined) { ocrEdit(t); return; }
  if (d.inv !== undefined || d.base !== undefined || d.invset !== undefined || d.invwh !== undefined) { invEdit(t); return; }
  if (d.shslot !== undefined || d.shrun !== undefined || d.shset !== undefined || d.shdone !== undefined) { shipChange(t); return; }
  if (d.tier !== undefined) { ui.tier = t.value; try { localStorage.setItem('sg_tier', ui.tier); } catch (e) {} render(); return; }
  if (d.loc !== undefined) { ui.loc = t.value; try { localStorage.setItem('sg_loc', ui.loc); } catch (e) {} render(); return; }
  if (d.mine !== undefined) { const v = parseNum(t.value), k = d.mine === 'rate' ? 'mineRate' : 'mineCargo'; if (v > 0) state.settings[k] = v; else delete state.settings[k]; save(); render(); return; }
  if (d.ord !== undefined) { ordEdit(t); return; }
  if (d.pvp !== undefined) { if (t.checked) state.settings.noPvp = true; else delete state.settings.noPvp; save(); render(); toast(t.checked ? 'PvP-Gebiete werden gemieden.' : 'PvP-Gebiete sind wieder dabei.'); return; }
  if (d.mk !== undefined) { ui.mk[d.mk] = d.mk === 'maxIng' ? +t.value : t.value; render(); return; }
  if (d.pf !== undefined) { ui.pf[d.pf] = t.type === 'checkbox' ? t.checked : t.value; render(); return; }
  if (d.rtier !== undefined) { const r = state.recipes.find(x => x.id === d.rtier); if (r) { r.tier = +t.value || undefined; save(); } render(); return; }
  if (d.price) {
    const [g, s, f] = d.price.split("|"), k = g + "|" + s, p = state.prices[k] || {};
    p[f] = parseNum(t.value); p.ts = Date.now();
    if (refWarn(g, p[f])) toast('⚠ ' + (G(g)?.name || g) + ': weicht stark vom Wiki-Grundpreis ab (' + refTxt(g) + ' Cr). Zahlendreher?');
    if (p.buy == null && p.sell == null) delete state.prices[k]; else state.prices[k] = p;
    const c = t.closest(".pc"); c.classList.remove("old"); c.querySelector("small").textContent = "gerade eben";
    save(); render("prices"); return;
  }
  if (d.f) { ui.f[d.f] = d.f === "min" ? (parseNum(t.value) || 0) : t.type === 'checkbox' ? t.checked : t.value; ui.more.trade = false; }
  else if (d.hst !== undefined) ui.hst = t.value;
  else if (d.ship !== undefined) { const v = +t.value; if (v > 0) state.settings.cargo = v; }
  else if (d.round !== undefined) state.settings.round = t.checked;
  else if (d.qty !== undefined) state.settings.qtyOff = !t.checked;
  else if (d.mode) state.mode[d.mode] = t.value;
  else if (d.set) {
    const v = parseNum(t.value);
    if (d.set === "capital") { if (v != null && v > 0) state.settings.capital = v; else delete state.settings.capital; }
    else if (d.set === "jumpCost") { if (v != null && v >= 0) state.settings.jumpCost = v; else delete state.settings.jumpCost; }
    else if (d.set === "cargo") { if (v != null && v > 0) state.settings.cargo = v; } else if (d.set === "ymode") state.settings.yieldMode = t.value;
    else if (d.set === "sellPct" || d.set === "buyPct" || d.set === "nstockDef" || d.set === "pilots" || d.set === "depthF") { if (v != null && v > 0) state.settings[d.set] = v; else delete state.settings[d.set]; }
    else { const k = d.set.slice(2); if (v == null) delete state.settings.travel[k]; else state.settings.travel[k] = v; }
  } else if (d.edit) {
    const [kind, id, field] = d.edit.split("|"), o = kind === "good" ? G(id) : S(id);
    if (!o) return;
    if (field === "vol") { const v = parseNum(t.value); if (v != null && v > 0) o.vol = v; }
    else if (t.value.trim() || field === "system") o[field] = t.value.trim();
  } else return;
  save(); render();
});
