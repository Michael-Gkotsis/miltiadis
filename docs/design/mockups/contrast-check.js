// Contrast audit for the generated mockups (WCAG 2.2 AA): renders each screen and prints every
// text colour below 4.5:1 (3:1 for large text) against its ground.
// - HTML text: the ground is the first ancestor with an opaque background colour.
// - SVG <text> and <tspan> (map labels, chart axes): the ground is the halo when the text paints an
//   opaque stroke of 2 px or more under its fill (`paint-order: stroke`); otherwise the shapes and
//   boxes under the text's centre, composited from the first opaque one upwards.
// Text colour is blended with its ground by the element's effective opacity. Only fully transparent
// text, and text hidden under an opaque panel, is skipped. Text over a picture (map art, <image>, <canvas>) cannot be measured; it is counted
// and listed as "not measured", not passed.
// Usage: node contrast-check.js <dir with built *.html>. Exits 1 when anything fails or the run breaks.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const dir = process.argv[2];
if (!dir || !fs.existsSync(dir)) { console.error('usage: node contrast-check.js <dir with built *.html>'); process.exit(2); }

function audit() {
  const rgba = (s) => { if (!s || s === 'none' || s.startsWith('url')) return null; const m = s.match(/[\d.]+/g); if (!m) return null; const c = m.map(Number); if (c.length === 3) c.push(1); return c; };
  const lum = (c) => { const a = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  const hex = (c) => '#' + c.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  const over = (top, a, under) => [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1);
  const opacityBetween = (el, stop) => { let o = 1; for (let e = el; e && e !== stop && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const isPicture = (e) => { const t = e.tagName.toLowerCase(); if (t === 'img' || t === 'canvas' || t === 'image' || t === 'video') return true; const bi = getComputedStyle(e).backgroundImage; return bi !== 'none' && !bi.includes('gradient'); };
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const out = []; const unmeasured = [];
  const record = (el, fg, bg, cs) => {
    const l1 = lum(fg), l2 = lum(bg), cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const size = parseFloat(cs.fontSize), big = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
    if (cr < (big ? 3 : 4.5)) out.push([hex(fg), hex(bg), cr.toFixed(2), (el.namespaceURI.includes('svg') ? 'svg:' : '') + el.textContent.trim().slice(0, 30)]);
  };
  // Ground under the text's centre: composite the layers below it down to the first opaque one.
  // Returns 'covered' when an opaque layer lies above the text (it is not visible), null when a
  // picture is the ground or the text cannot be hit.
  const groundAt = (self) => {
    let r = self.getBoundingClientRect();
    let stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!stack.includes(self)) {
      self.scrollIntoView({ block: 'center', inline: 'center' }); r = self.getBoundingClientRect();
      stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    }
    const at = stack.indexOf(self); if (at < 0) return null;
    const paint = (e) => {
      if (isPicture(e)) return 'picture';
      const s = getComputedStyle(e); let c;
      if (e.namespaceURI.includes('svg')) {
        if (!['rect', 'circle', 'ellipse', 'path', 'polygon'].includes(e.tagName.toLowerCase())) return null;
        c = rgba(s.fill); if (!c) return null;
        c[3] *= +s.fillOpacity * opacityBetween(e, null);
      } else {
        c = rgba(s.backgroundColor); if (!c) return null;
        c[3] *= opacityBetween(e, null);
      }
      return c[3] > 0 ? c : null;
    };
    for (const e of stack.slice(0, at)) {
      if (self.contains(e) || e.contains(self)) continue;
      const c = paint(e); if (c === 'picture' || (c && c[3] >= 0.999)) return 'covered';
    }
    const layers = [];
    for (const e of stack.slice(at + 1)) {
      if (self.contains(e)) continue;
      const c = paint(e); if (c === 'picture') return null; if (!c) continue;
      layers.push(c); if (c[3] >= 0.999) break;
    }
    if (!layers.length) return null;
    let g = layers[layers.length - 1][3] >= 0.999 ? layers.pop() : [255, 255, 255, 1];
    while (layers.length) { const c = layers.pop(); g = over(c, c[3], g); }
    return g;
  };
  for (const el of document.querySelectorAll('body *')) {
    if (!ownText(el)) continue;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
    const svg = el.namespaceURI === 'http://www.w3.org/2000/svg';
    if (svg) {
      const t = el.tagName.toLowerCase(); if (t !== 'text' && t !== 'tspan') continue;
      const fill = rgba(cs.fill); if (!fill) continue;
      const alpha = fill[3] * +cs.fillOpacity * opacityBetween(el, null); if (alpha <= 0) continue;
      const stroke = rgba(cs.stroke); const sw = parseFloat(cs.strokeWidth) || 0;
      let bg = null;
      if (stroke && sw >= 2 && cs.paintOrder.startsWith('stroke') && stroke[3] * +cs.strokeOpacity >= 0.999) bg = stroke;
      else bg = groundAt(el);
      if (bg === 'covered') continue;
      if (!bg) { unmeasured.push(el.textContent.trim().slice(0, 30)); continue; }
      record(el, over(fill, alpha, bg), bg, cs);
      continue;
    }
    if (el.closest('svg')) continue; // HTML inside foreignObject is rare; the SVG branch covers SVG text
    const fg = rgba(cs.color); if (!fg) continue;
    let bg = null, ground = null, picture = false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (isPicture(e) && e !== el) { picture = true; break; }
      const s = getComputedStyle(e); const c = rgba(s.backgroundColor);
      if (c && c[3] > 0.5) { bg = c; ground = e; break; }
    }
    if (picture || !bg) { if (picture) unmeasured.push(el.textContent.trim().slice(0, 30)); continue; }
    const alpha = fg[3] * opacityBetween(el, ground); if (alpha <= 0) continue;
    record(el, over(fg, alpha, bg), bg, cs);
  }
  return { out, unmeasured };
}

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()));
  const agg = {}; let notMeasured = 0; const nmEx = [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort();
  if (!files.length) throw new Error(`no .html files in ${dir}`);
  for (const f of files) {
    await p.goto('file://' + path.resolve(dir, f)); await p.waitForTimeout(100);
    // elementsFromPoint ignores `pointer-events: none`; the audit needs every painted layer.
    await p.addStyleTag({ content: '*{pointer-events:auto!important}' });
    const { out, unmeasured } = await p.evaluate(audit);
    notMeasured += unmeasured.length; for (const t of unmeasured) if (nmEx.length < 5) nmEx.push(f.split('.')[0] + ':' + t);
    for (const [fg, bg, cr, t] of out) { const k = fg + ' on ' + bg + ' ' + cr; (agg[k] = agg[k] || { n: 0, ex: [] }).n++; if (agg[k].ex.length < 3) agg[k].ex.push(f.split('.')[0] + ':' + t); }
  }
  await b.close();
  const bad = Object.keys(agg).length;
  for (const [k, v] of Object.entries(agg).sort((a, c) => c[1].n - a[1].n)) console.log(v.n, k, JSON.stringify(v.ex));
  if (notMeasured) console.log(`not measured (text over a picture): ${notMeasured}`, JSON.stringify(nmEx));
  console.log(bad ? bad + ' failing pairs' : 'contrast: no failing text');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('contrast-check failed to run:', e); process.exit(1); });
