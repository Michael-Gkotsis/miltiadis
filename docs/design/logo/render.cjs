/**
 * The browser half of build.py (Playwright, NODE_PATH=$(npm root -g)).
 *
 *   node render.cjs png <svg> <size> <png> [<svg> <size> <png> ...]
 *   node render.cjs pdf <page.html> <pdf>
 */
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  const [mode, ...args] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  if (mode === 'pdf') {
    await page.goto(`file://${args[0]}`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.pdf({ path: args[1], preferCSSPageSize: true });
  } else {
    for (let i = 0; i < args.length; i += 3) {
      const size = Number(args[i + 1]);
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(
        `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${readFileSync(args[i], 'utf8')}`,
      );
      await page.screenshot({ path: args[i + 2], omitBackground: true });
    }
  }
  await browser.close();
})();
