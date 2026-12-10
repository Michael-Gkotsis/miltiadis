// Render check for the design-system previews: screenshots every component preview into the
// folder given and audits it. A preview fails on a page error, a console error, or an interactive
// element smaller than 44 by 44 px. An input inside a <label> is measured by its label, which is the
// target; switch tracks are exempt for the same reason.
// Usage: node render-check.js <output folder for screenshots>
//   DS_OUT     design-system output (default: ./out/project beside this file)
//   REACT_DIR  folder holding react-18.3.1/ and react-dom-18.3.1/ UMD builds (default /tmp/rx)
//   CHROME     optional Chromium executable
// Exits 1 when any preview fails or the run breaks, 2 on bad usage.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const shots = process.argv[2];
if (!shots) { console.error('usage: node render-check.js <output folder for screenshots>'); process.exit(2); }
fs.mkdirSync(shots, { recursive: true });
const P = process.env.DS_OUT || path.join(__dirname, 'out/project');
const RX = process.env.REACT_DIR || '/tmp/rx';

(async () => {
  const css = fs.readFileSync(P + '/tokens.css', 'utf8') + fs.readFileSync(P + '/components/bundle.css', 'utf8').split('\n').slice(1).join('\n');
  const libs = [RX + '/react-18.3.1/umd/react.production.min.js', RX + '/react-dom-18.3.1/umd/react-dom.production.min.js', P + '/components/bundle.js'].map((f) => fs.readFileSync(f, 'utf8'));
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const page = await b.newPage({ viewport: { width: 1440, height: 400 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const names = fs.readdirSync(P + '/components').filter((n) => fs.existsSync(`${P}/components/${n}/preview.html`)).sort();
  if (!names.length) throw new Error(`no previews under ${P}/components`);
  let failed = 0;
  for (const n of names) {
    let pv = fs.readFileSync(`${P}/components/${n}/preview.html`, 'utf8');
    const head = `<style>${css}</style>` + libs.map((l) => `<script>${l}<\/script>`).join('');
    pv = pv.replace('<head>', '<head>' + head).replace('<html lang="en">', '<html lang="en" data-theme="dark">');
    errs.length = 0;
    await page.setContent(pv); await page.waitForTimeout(150);
    const h = await page.evaluate(() => document.body.scrollHeight);
    await page.setViewportSize({ width: 1440, height: Math.min(Math.max(h, 60), 700) });
    await page.screenshot({ path: path.join(shots, `${n}.png`) });
    // 44 px audit over every visible interactive element
    const small = await page.evaluate(() => [...document.querySelectorAll('button, a, input, select, textarea, [role=button], [role=menuitem], [role=switch], [role=tab], [role=checkbox], [role=radio]')]
      .map((e) => { const t = (e.tagName === 'INPUT' && e.closest('label')) || e; const r = t.getBoundingClientRect(); return [String(e.className || e.tagName), Math.round(r.width), Math.round(r.height)]; })
      .filter((x) => (x[1] || x[2]) && (x[1] < 44 || x[2] < 44) && !x[0].includes('tx-switch')));
    const bad = errs.length > 0 || small.length > 0;
    if (bad) failed++;
    console.log(n, bad ? 'FAIL' : 'ok', errs.length ? 'errors: ' + errs.join(' | ') : '', small.length ? 'under 44 px: ' + JSON.stringify(small.slice(0, 4)) + (small.length > 4 ? ` and ${small.length - 4} more` : '') : '');
  }
  await b.close();
  console.log(failed ? `${failed} of ${names.length} previews fail` : `render-check: ${names.length} previews ok`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('render-check failed to run:', e.message); process.exit(1); });
