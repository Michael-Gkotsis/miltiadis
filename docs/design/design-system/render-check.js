const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const P = process.env.DS_OUT || __dirname + '/out/project';
const css = fs.readFileSync(P + '/tokens.css', 'utf8') + fs.readFileSync(P + '/components/bundle.css', 'utf8').split('\n').slice(1).join('\n');
const libs = ['' + (process.env.REACT_DIR||'/tmp/rx') + '/react-18.3.1/umd/react.production.min.js', '' + (process.env.REACT_DIR||'/tmp/rx') + '/react-dom-18.3.1/umd/react-dom.production.min.js', P + '/components/bundle.js'].map(f => fs.readFileSync(f, 'utf8'));
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const page = await b.newPage({ viewport: { width: 1440, height: 400 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const names = fs.readdirSync(P + '/components').filter(n => fs.existsSync(`${P}/components/${n}/preview.html`));
  for (const n of names) {
    let pv = fs.readFileSync(`${P}/components/${n}/preview.html`, 'utf8');
    const head = `<style>${css}</style>` + libs.map(l => `<script>${l}<\/script>`).join('');
    pv = pv.replace('<head>', '<head>' + head).replace('<html lang="en">', '<html lang="en" data-theme="dark">');
    errs.length = 0;
    await page.setContent(pv); await page.waitForTimeout(150);
    const h = await page.evaluate(() => document.body.scrollHeight);
    await page.setViewportSize({ width: 1440, height: Math.min(Math.max(h, 60), 700) });
    await page.screenshot({ path: `/tmp/shots/${n}.png` });
    // 44px audit
    const small = await page.evaluate(() => [...document.querySelectorAll('button, a, input, [role=menuitem], [role=switch]')].map(e => { const r = e.getBoundingClientRect(); return [e.className || e.tagName, Math.round(r.width), Math.round(r.height)] }).filter(x => (x[1] < 44 || x[2] < 44) && !String(x[0]).includes('tx-switch')));
    console.log(n, errs.length ? 'ERR ' + errs.join(' | ') : 'ok', small.length ? 'small:' + JSON.stringify(small.slice(0, 4)) : '');
  }
  await b.close();
})();
