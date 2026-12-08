/* Start */
"use strict";
/* ---- Start ---- */
(async function init() {
  try { const t = localStorage.getItem('sg_theme'); if (t && t !== 'auto') document.documentElement.dataset.theme = t; } catch (e) {}
  const s = loadSaved();
  if (s && Array.isArray(s.goods) && Array.isArray(s.stations)) {
    state = sanitize(s.dataVer === DATA_VER ? Object.assign(defaults(), s) : migrate(s));
    let dirty = s.dataVer !== DATA_VER;
    if (!state.seedCleaned) {
      /* alte Beispielpreise der Solarzelle I entfernen, damit der Basispreis gilt */
      for (const [k, v] of Object.entries({'Solarzelle I|lev': 6500, 'Solarzelle I|sky': 29000, 'Solarzelle I|sci': 15500})) { const p = state.prices[k]; if (p && p.buy === v && p.sell === v) delete state.prices[k]; }
      state.seedCleaned = true; dirty = true;
    }
    /* Platzhalter-Stationen (Levante/Sky City/Scirocco in System 1-3) durch die Wiki-Marktplätze ersetzen,
       aber nur, wenn sie unverändert sind und noch keine Preise oder Reisezeiten daran hängen */
    if ((s.dataVer || 0) < 7) {
      const cur = state.stations.map(x => [x.id, x.name, x.system].join('|')).join(';'), ids = ['lev', 'sky', 'sci'];
      const used = Object.keys(state.prices).some(k => ids.includes(k.split('|').pop())) || Object.keys(state.settings.travel || {}).length;
      if (cur === OLD_STATIONS && !used) { state.stations = STATIONS.map(x => ({...x})); dirty = true; }
    }
    if (dirty) save();
    state.settings = sanitize({settings: Object.assign({cargo:100, travel:{}}, s.settings || {})}).settings;
  }
  render();
  /* lokale Preise sind schon geladen; eine eingestellte Preisquelle wird danach eingemischt */
  if (marketUrl()) {
    try { const res = await loadMarketData(); if (res) { applyMarketData(res, 'Preisquelle'); render(); } }
    catch (e) { ui.marketMsg = 'Preisquelle: Laden fehlgeschlagen (' + e.message + ').'; render(); }
  }
})();
