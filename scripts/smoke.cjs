// Browser smoke test of the built game. Needs Playwright + Chromium: npm run build && npm run smoke
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const http = require('http');

const out = path.join(__dirname, '..', 'smoke-output');

(async () => {
  // Served over HTTP: from file:// Chromium can lose localStorage on a quick reload.
  const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'index.html'));
  const server = http.createServer((_, res) => res.setHeader('content-type', 'text/html').end(html));
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  const game = `http://127.0.0.1:${server.address().port}/`;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Count the synthesised sounds that were actually started.
  await page.addInitScript(() => {
    window.sounds = 0;
    for (const node of [OscillatorNode, AudioBufferSourceNode]) {
      const start = node.prototype.start;
      node.prototype.start = function (...args) {
        window.sounds++;
        return start.apply(this, args);
      };
    }
  });
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });
  const click = (action) => page.click(`[data-action="${action}"]`);

  const text = () => page.textContent('#screen');
  const expect = (ok, what) => ok || errors.push(`smoke: ${what}`);

  // A whole career match on a fake clock, to reach Carsten's report (tiny viewport: faster). Runs beside the rest.
  const wholeMatch = (async () => {
    const fast = await browser.newPage({ viewport: { width: 192, height: 108 } });
    fast.on('pageerror', (e) => errors.push(e.message));
    await fast.addInitScript(() => localStorage.setItem('t-scr.settings.v1', JSON.stringify({ minutes: 1, highQuality: false })));
    // Software rendering is the slow part, so nothing is drawn while the match is wound forward.
    await fast.addInitScript(() => {
      window.skipDrawing = true;
      for (const name of ['drawElements', 'drawArrays']) {
        const draw = WebGL2RenderingContext.prototype[name];
        WebGL2RenderingContext.prototype[name] = function (...args) {
          if (!window.skipDrawing) draw.apply(this, args);
        };
      }
    });
    await fast.clock.install();
    await fast.goto(game);
    for (const action of ['career', 'create', 'locker', 'scene', 'choose', 'start']) await fast.click(`[data-action="${action}"]`);
    let finished = false;
    for (let i = 0; i < 60 && !finished; i++) {
      await fast.clock.runFor(8000);
      finished = (await fast.$('.grades')) !== null;
    }
    await fast.evaluate(() => (window.skipDrawing = false));
    await fast.setViewportSize({ width: 1280, height: 720 });
    await fast.clock.runFor(100);
    await fast.screenshot({ path: path.join(out, '7-final.png') });
    if (finished) {
      const at = async (what, name) => {
        if (!(await fast.textContent('#screen')).includes(what)) errors.push(`smoke: story, expected ${what}`);
        await fast.screenshot({ path: path.join(out, `${name}.png`) });
      };
      const go = (action, value) => fast.click(`[data-action="${action}"]${value ? `[data-value="${value}"]` : ''}`);
      // The match counts for the Overall and pays; the booked values survive in storage.
      await at('Overall', '7-final');
      await at('Verdient', '7-final');
      const paid = await fast.evaluate(() => JSON.parse(localStorage.getItem('t-scr.profile.v1')).money);
      if (!(paid > 0)) errors.push('smoke: match paid nothing');
      await go('booked');
      await at('Nach dem Spiel', 's1-dressing-room');
      await go('next');
      await at('Training', 's2-training');
      await go('train', 'passing');
      await at('Auswärts', 's3-chapter');
      await go('choose', 'team');
      await at('Deine Aufgaben', 's4-briefing');
      // The rest of the season: leave each match at once, have it settled, follow the main button.
      for (const [day, choice] of [[2, null], [3, 'tell'], [4, 'win']]) {
        if (choice) {
          await go('scene');
          await at('Kapitel ' + day, `s5-chapter-${day}`);
          await go('choose', choice);
        }
        await go('start');
        await fast.reload();
        await go('career');
        await go('settle');
        await at('Nach dem Spiel', `s6-after-${day}`);
        await go('next');
      }
      await at('Saisonende', 's7-ending');
    }
    return finished;
  })();

  await page.goto(game);
  await page.waitForTimeout(1500);
  await shot('1-title');

  // Manager: lineup, training, one signing, a simulated matchday, survives a reload.
  await click('manager');
  await shot('m1-hub');
  await click('slot');
  await shot('m2-pick');
  await page.click('[data-action="assign"][data-value="h-7"]');
  await click('training');
  await page.click('[data-action="train"][data-value="recovery"]');
  await click('market');
  await page.click('[data-action="sign"][data-value="f-2"]');
  expect((await text()).includes('verpflichtet'), 'signing');
  await shot('m3-market');
  await click('hub');
  await click('simulate');
  expect((await text()).includes('Spieltag 2 von 4'), 'simulated matchday');
  await click('table');
  await shot('m4-table');
  await page.reload();
  await click('manager');
  expect((await text()).includes('Spieltag 2 von 4'), 'manager save after reload');
  await click('home');

  // Shop: too expensive, buy, survives a reload.
  await page.evaluate(() => localStorage.setItem('t-scr.profile.v1', JSON.stringify({ version: 1, money: 6000, owned: ['heim'], worn: 'heim', best: 60 })));
  await page.reload();
  await page.waitForTimeout(1500);
  await click('shop');
  await page.click('[data-action="look"][data-value="gold"]');
  expect((await page.$('[data-action="buy"]')) === null, 'gold is too expensive');
  await page.click('[data-action="look"][data-value="limette"]');
  await click('buy');
  await page.waitForTimeout(800);
  await shot('k1-shop');
  await page.reload();
  await click('shop');
  expect((await text()).includes('Trägst du gerade') && (await text()).includes('1.000 €'), 'skin kept after reload');
  await click('leave-shop');

  // Player: creation, opening, practice.
  await click('career');
  await shot('2-setup');
  await click('create');
  await page.waitForTimeout(600);
  await shot('p1-opening');
  await click('locker');
  await click('drills');
  await click('practice');
  await page.waitForTimeout(2500);
  await page.keyboard.down('KeyD');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyS');
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(1500);
  await shot('p2-practice');
  await page.keyboard.press('Escape');
  await shot('p3-pause');
  await click('controls');
  await click('rebind');
  await page.keyboard.press('KeyM');
  const rebound = await page.textContent('.keys button:first-child kbd');
  await shot('5-controls');
  await click('defaults');
  await click('back');
  await click('hub');
  await shot('p4-hub');
  await click('drills');
  await click('practice');
  await page.keyboard.press('Escape');
  await click('hub');

  // First career match, left in the middle: it can only be settled, not replayed.
  await click('next');
  await shot('p6-chapter');
  await click('choose');
  await page.reload();
  await click('career');
  await click('next');
  expect((await text()).includes('Deine Aufgaben'), 'decision kept after reload');
  await shot('p7-briefing');
  await click('start');
  await page.waitForTimeout(3000);
  await shot('3-match');
  expect((await page.evaluate(() => window.sounds)) > 1, 'match sounds');
  await page.reload();
  await click('career');
  expect((await text()).includes('Abgebrochen'), 'abandoned match');
  await shot('p5-abandoned');
  await click('settle');
  expect((await text()).includes('Nach dem Spiel'), 'settled matchday');
  await click('hub');
  expect((await text()).includes('Spieltag 2 von 4'), 'matchday counted');

  // Phone-sized touch layout
  const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  phone.on('pageerror', (e) => errors.push(e.message));
  await phone.goto(game);
  await phone.click('[data-action="quick"]');
  await phone.waitForTimeout(3000);
  await phone.screenshot({ path: path.join(out, '6-touch.png') });
  await phone.close();

  const finished = await wholeMatch;
  console.log(JSON.stringify({ rebound, finished, errors }));
  await browser.close();
  server.close();
  if (errors.length || !finished || rebound !== 'M') process.exit(1);
})();
