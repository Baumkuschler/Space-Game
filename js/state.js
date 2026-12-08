/* Zustand, Speichern im Browser, Preisimport */
"use strict";
let state = defaults();
const ui = {tab:(() => { try { return localStorage.getItem('sg_tab') || 'trade'; } catch (e) { return 'trade'; } })(), sort:{trade:{k:"load",d:-1}, make:{k:"perHour",d:-1}}, f:{sys:"",st:"",min:0,pos:true,q:""}, hst:"*", confirmReset:false, json:"", more:{}, lim:{trade:100, crs:100, make:60}, pf:{cat:"", own:false}, plim:40};

/* ---- Speicher ---- */
function save() { save.v = (save.v || 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
function loadSaved() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }

/* ---- Marktdaten (Preisimport) ----
   Quellen: JSON-Datei (Tab „Daten“), URL (gespeichert in settings.marketUrl oder per ?preise=<url>).
   Akzeptierte Formate:
     1) {"Ware|stationId": {buy, sell, ts}}            (internes Format)
     2) {"prices": {...}, "ts": …}                       (kompletter Export oder Hülle)
     3) [{good|ware, station, buy|kauf, sell|verkauf, ts}]  (Liste; Ware/Station per Id oder Name)
   Ohne ts gilt der Zeitstempel der Datei (ts/updated) bzw. „jetzt“.
   Zusammenführung: pro Ware/Station gewinnt der neuere Eintrag; lokale Preise bleiben in localStorage erhalten. */
function parseMarketData(d) {
  const goodBy = new Map(), stBy = new Map();
  state.goods.forEach(g => { goodBy.set(g.id.toLowerCase(), g.id); goodBy.set(g.name.toLowerCase(), g.id); });
  state.stations.forEach(s => { stBy.set(s.id.toLowerCase(), s.id); stBy.set(s.name.toLowerCase(), s.id); });
  const toTs = v => { const n = typeof v === 'number' ? v : Date.parse(v); return isFinite(n) && n > 0 ? n : null; };
  const toNum = v => v == null || v === '' ? null : typeof v === 'number' ? (isFinite(v) && v >= 0 ? v : null) : parseNum(v);
  let fileTs = null, list = [];
  if (Array.isArray(d)) list = d;
  else if (d && typeof d === 'object') {
    fileTs = toTs(d.ts ?? d.updated);
    const p = d.prices && typeof d.prices === 'object' ? d.prices : d;
    if (Array.isArray(p)) list = p;
    else for (const [k, v] of Object.entries(p)) {
      if (!v || typeof v !== 'object' || !k.includes('|')) continue;
      const i = k.lastIndexOf('|'); list.push({...v, good: k.slice(0, i), station: k.slice(i + 1)});
    }
  } else throw new Error('Kein JSON-Objekt');
  const now = Date.now(), out = {}, skipped = new Set();
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    const gRaw = String(e.good ?? e.ware ?? ''), sRaw = String(e.station ?? '');
    const g = goodBy.get(gRaw.trim().toLowerCase()), s = stBy.get(sRaw.trim().toLowerCase());
    if (!g || !s) { skipped.add(gRaw + ' @ ' + sRaw); continue; }
    const buy = toNum(e.buy ?? e.kauf), sell = toNum(e.sell ?? e.verkauf);
    if (buy == null && sell == null) continue;
    const p = {ts: Math.min(toTs(e.ts) ?? fileTs ?? now, now)};
    if (buy != null) p.buy = buy; if (sell != null) p.sell = sell;
    out[g + '|' + s] = p;
  }
  return {prices: out, skipped: [...skipped]};
}
/* Führt importierte Preise mit den lokalen zusammen; neuerer Zeitstempel gewinnt. Gibt Anzahl geänderter Einträge zurück. */
function mergePrices(incoming) {
  let n = 0;
  for (const [k, p] of Object.entries(incoming)) {
    const cur = state.prices[k];
    if (cur && (cur.ts || 0) > p.ts) continue;
    const next = {...(cur || {}), ...p};  /* fehlt Kauf oder Verkauf in der Quelle, bleibt der lokale Wert */
    if (cur && cur.buy === next.buy && cur.sell === next.sell && cur.ts === next.ts) continue;
    state.prices[k] = next; n++;
  }
  return n;
}
function marketUrl() {
  try { const q = new URLSearchParams(location.search).get('preise'); if (q) return q; } catch (e) {}
  return state.settings.marketUrl || '';
}
/* Lädt Preise von der eingestellten URL (falls vorhanden). Liefert {prices, skipped} oder null. */
async function loadMarketData(url = marketUrl()) {
  if (!url) return null;
  const r = await fetch(url, {cache: 'no-store'});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return parseMarketData(await r.json());
}
function applyMarketData(res, src) {
  const n = mergePrices(res.prices), tot = Object.keys(res.prices).length;
  if (n) save();
  ui.marketMsg = `${src}: ${tot} Preise gelesen, ${n} übernommen` + (tot - n ? `, ${tot - n} lokal neuer/gleich` : '') + (res.skipped.length ? `, ${res.skipped.length} unbekannt (${res.skipped.slice(0, 5).join(', ')}${res.skipped.length > 5 ? ', …' : ''})` : '') + '.';
  toast(ui.marketMsg);
  return n;
}
