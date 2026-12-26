// Browser smoke test of the built game. Needs Playwright + Chromium: npm run build && npm run smoke
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const out = path.join(__dirname, '..', 'smoke-output');
const game = 'file://' + path.join(__dirname, '..', 'dist', 'index.html');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });
  const click = (action) => page.click(`[data-action="${action}"]`);

  await page.goto(game);
  await page.waitForTimeout(1500);
  await shot('1-title');
  await click('career');
  await shot('2-setup');
  await click('intro');
  await click('start');
  await page.waitForTimeout(3500);
  await page.keyboard.down('KeyD');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(500);
  await shot('3-match');
  await page.keyboard.press('Escape');
  await shot('4-pause');
  await click('controls');
  await click('rebind');
  await page.keyboard.press('KeyM');
  const rebound = await page.textContent('.keys button:first-child kbd');
  await shot('5-controls');
  await click('defaults');
  await click('back');
  await click('home');

  // Phone-sized touch layout
  const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  phone.on('pageerror', (e) => errors.push(e.message));
  await phone.goto(game);
  await phone.click('[data-action="quick"]');
  await phone.waitForTimeout(3000);
  await phone.screenshot({ path: path.join(out, '6-touch.png') });
  await phone.close();

  // A whole career match on a fake clock, to reach Carsten's report (tiny viewport: faster).
  const fast = await browser.newPage({ viewport: { width: 192, height: 108 } });
  fast.on('pageerror', (e) => errors.push(e.message));
  await fast.addInitScript(() => localStorage.setItem('t-scr.settings.v1', JSON.stringify({ minutes: 1, highQuality: false })));
  await fast.clock.install();
  await fast.goto(game);
  for (const action of ['career', 'intro', 'start']) await fast.click(`[data-action="${action}"]`);
  let finished = false;
  for (let i = 0; i < 60 && !finished; i++) {
    await fast.clock.runFor(8000);
    finished = (await fast.$('.grades')) !== null;
  }
  await fast.setViewportSize({ width: 1280, height: 720 });
  await fast.clock.runFor(100);
  await fast.screenshot({ path: path.join(out, '7-final.png') });

  console.log(JSON.stringify({ rebound, finished, errors }));
  await browser.close();
  if (errors.length || !finished || rebound !== 'M') process.exit(1);
})();
