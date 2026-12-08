/* Preis-Screenshot lesen (OCR) */
"use strict";
/* ---- Screenshot-Erkennung (OCR) per Strg+V ---- */
const OCR_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
async function loadTess() {
  if (window.Tesseract) return window.Tesseract;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = OCR_SRC; s.onload = ok; s.onerror = () => no(new Error('Tesseract.js nicht ladbar')); document.head.appendChild(s); });
  return window.Tesseract;
}
function lev(a, b) {
  const m = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
/* Verwechslungen (1/l/I/|) und (0/O) werden auf beiden Seiten angeglichen; die Länge bleibt gleich */
const ocrNorm = s => s.toLowerCase().replace(/[1|!l]/g, 'i').replace(/0/g, 'o');
function matchGood(line) {
  const lc = ocrNorm(line); let best = null;
  for (const g of ocrCands()) {
    const n = ocrNorm(g.name), tol = Math.floor(n.length * 0.2);
    for (let s = 0; s <= Math.min(6, lc.length); s++) for (let L = n.length - 1; L <= n.length + 1; L++) {
      if (L < 1 || s + L > lc.length) continue;
      const d = lev(n, lc.substr(s, L));
      if (d <= tol && (!best || d < best.d || (d === best.d && n.length > best.len))) best = {g, d, end: s + L, len: n.length, start: s};
    }
  }
  return best;
}
function ocrNums(rest) {
  const out = [];
  for (const tok of rest.split(/\s+/)) {
    const m = tok.match(/^[\dOolI|][\dOolI|.,]*/);
    if (!m || !/\d/.test(m[0])) continue;
    const n = parseNum(m[0].replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/[.,]+$/, ''));
    if (n != null) out.push(n);
  }
  return out;
}
function ocrParse(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const m = matchGood(line);
    if (!m) continue;
    const nums = ocrNums(line.slice(m.end));
    if (nums.length) rows.push({good: m.g.id, buy: nums[0], sell: nums.length > 1 ? nums[1] : nums[0], on: true, single: nums.length < 2, line: line.trim()});
  }
  return rows;
}
async function runOcr(blob) {
  ui.ocrBusy = true; ui.ocr = null; render();
  try {
    const T = await loadTess();
    let img = blob;
    try { const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bmp.width * 2; c.height = bmp.height * 2; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); img = c; } catch (e) {}
    const logger = m => { const el = document.getElementById('ocr-status'); if (el) el.textContent = 'Screenshot wird ausgelesen…' + (m.status === 'recognizing text' ? ' ' + Math.round(m.progress * 100) + ' %' : ''); };
    const res = await Promise.race([T.recognize(img, 'deu', {logger}), new Promise((_, no) => setTimeout(() => no(new Error('Zeitüberschreitung')), 120000))]);
    const rows = ocrParse(res.data.text);
    ui.ocr = {station: ui.lastSt || state.stations[0]?.id, rows, swap: false, text: res.data.text};
    ui.ocrBusy = false; render();
    if (!rows.length) toast('Keine bekannten Waren erkannt.');
  } catch (e) {
    ui.ocrBusy = false; render();
    toast('Texterkennung nicht möglich (' + (e && e.message || e) + '). Datei lokal im Browser öffnen.');
  }
}
function ocrPanel() {
  const zone = `<div class="card" id="ocr-zone" tabindex="0" style="border-style:dashed;text-align:center;cursor:pointer">📋 Screenshot mit Strg+V einfügen<br><span class="rank">Hier klicken, dann Strg+V. Das Bild wird per Texerkennung ausgelesen.</span></div>`.replace('Texerkennung', 'Texterkennung');
  if (ui.ocrBusy) return zone + `<div class="card" id="ocr-status">Screenshot wird ausgelesen…</div>`;
  const o = ui.ocr;
  if (!o) return zone;
  const num = v => v == null ? '' : String(v).replace('.', ',');
  const body = o.rows.map((r, i) => `<tr><td><input type="checkbox" data-ocr="${i}|on"${r.on ? ' checked' : ''} style="min-height:auto;width:22px;height:22px"></td><td><select data-ocr="${i}|good">${opts(state.goods, r.good)}</select><br><span class="rank">${esc(r.line)}${r.single ? ' – nur ein Preis erkannt' : ''}</span></td><td><input inputmode="decimal" style="width:110px" data-ocr="${i}|buy" value="${num(r.buy)}"></td><td><input inputmode="decimal" style="width:110px" data-ocr="${i}|sell" value="${num(r.sell)}">${refWarn(r.good, r.buy) || refWarn(r.good, r.sell) ? ' <span title="weicht stark vom Wiki-Grundpreis ab">⚠️</span>' : ''}</td></tr>`).join('');
  return zone + `<div class="card"><b>Erkannte Preise (${o.rows.length})</b><div class="row"><label>Station des Screenshots<select data-ocr-st>${opts(state.stations, o.station)}</select></label><label>Reihenfolge der Zahlen<select data-ocr-ord><option value="0"${o.swap ? '' : ' selected'}>Kauf, Verkauf</option><option value="1"${o.swap ? ' selected' : ''}>Verkauf, Kauf</option></select></label></div>${o.rows.length ? `<div class="tw"><table style="min-width:520px"><thead><tr><th></th><th>Ware</th><th>Kauf</th><th>Verkauf</th></tr></thead><tbody>${body}</tbody></table></div><div class="row"><button class="b" data-act="ocrApply">Preise übernehmen</button><button class="d" data-act="ocrCancel">Verwerfen</button></div>` : `<div class="hint">Keine bekannten Waren erkannt. Schneide den Screenshot enger zu oder prüfe die Warennamen.</div><div class="row"><button class="d" data-act="ocrCancel">Schließen</button></div>`}<details><summary class="rank">Erkannter Rohtext</summary><pre style="white-space:pre-wrap;font-size:.75rem">${esc(o.text)}</pre></details></div>`;
}
function ocrApply() {
  const o = ui.ocr; let n = 0;
  if (!o.station) return toast('Bitte zuerst eine Station anlegen.');
  for (const r of o.rows) {
    if (!r.on || (r.buy == null && r.sell == null)) continue;
    state.prices[r.good + '|' + o.station] = {buy: r.buy, sell: r.sell, ts: Date.now()};
    n++;
  }
  ui.lastSt = o.station; ui.ocr = null; save(); render(); toast(n + ' Preise aktualisiert');
}
function ocrEdit(t) {
  const o = ui.ocr, d = t.dataset;
  if (!o) return;
  if (d.ocrSt !== undefined) { o.station = t.value; return; }
  if (d.ocrOrd !== undefined) {
    const sw = t.value === '1';
    if (sw !== o.swap) { o.swap = sw; o.rows.forEach(r => { const x = r.buy; r.buy = r.sell; r.sell = x; }); render(); }
    return;
  }
  const [i, f] = d.ocr.split('|'), r = o.rows[+i];
  if (f === 'on') r.on = t.checked; else if (f === 'good') r.good = t.value; else r[f] = parseNum(t.value);
}
document.addEventListener('paste', e => {
  if (ui.tab !== 'prices' && ui.tab !== 'inv' && ui.tab !== 'val') return;
  const it = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.type.startsWith('image/'));
  if (!it) {
    if (ui.tab !== 'prices' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { invLog('Strg+V ausgelöst, aber kein Bild in der Zwischenablage (Typen: ' + [...(e.clipboardData ? e.clipboardData.types : [])].join(', ') + ')'); toast('Kein Bild in der Zwischenablage gefunden.'); render(); }
    return;
  }
  e.preventDefault(); (ui.tab === 'inv' ? runInvOcr : ui.tab === 'val' ? runValOcr : runOcr)(it.getAsFile());
});
