// Browser smoke test of the built game. Needs Playwright + Chromium: npm run build && npm run smoke [-- part ...]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const out = path.join(__dirname, '..', 'smoke-output');
const game = 'file://' + path.join(__dirname, '..', 'dist', 'index.html');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browsers = [];
  const errors = [];
  const expect = (ok, what) => ok || errors.push(`smoke: ${what}`);

  /** Every part gets its own browser: software rendering is one thread per browser, so the parts run side by side. */
  async function visit(options = {}) {
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    browsers.push(browser);
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options });
    const page = await context.newPage();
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
    return {
      page,
      shot: (name) => page.screenshot({ path: path.join(out, `${name}.png`) }),
      click: (action) => page.click(`[data-action="${action}"]`),
      text: () => page.textContent('#screen'),
    };
  }

  /** A clock wound by hand. While `skipDrawing` is set nothing is drawn, so minutes pass in seconds. */
  async function fakeClock(page) {
    // Software rendering is the slow part, so nothing is drawn while the match is wound forward.
    await page.addInitScript(() => {
      window.skipDrawing = true;
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = WebGL2RenderingContext.prototype[name];
        WebGL2RenderingContext.prototype[name] = function (...args) {
          if (!window.skipDrawing) draw.apply(this, args);
        };
      }
    });
    await page.clock.install();
    // Six ticks per frame instead of one: the simulation is the same, only the pictures in between are missing.
    await page.addInitScript(() => {
      const paint = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) => (window.skipDrawing ? setTimeout(() => f(performance.now()), 95) : paint(f));
    });
  }

  // A whole career match on a fake clock, to reach Carsten's report (tiny viewport: faster). 
  async function wholeMatch() {
    const { page: fast } = await visit({ viewport: { width: 192, height: 108 } });
    await fast.addInitScript(() => localStorage.setItem('t-scr.settings.v1', JSON.stringify({ pace: 1, highQuality: false })));
    await fakeClock(fast);
    await fast.goto(game);
    for (const action of ['career', 'create', 'scene', 'decide', 'brief', 'start']) await fast.click(`[data-action="${action}"]`);
    let finished = false;
    let pauses = 0;
    for (let i = 0; i < 60 && !finished; i++) {
      await fast.clock.runFor(8000);
      if (await fast.$('.score-line')) {
        pauses++;
        await fast.click('[data-action="resume"]');
      }
      finished = (await fast.$('.grades')) !== null;
    }
    await fast.evaluate(() => (window.skipDrawing = false));
    await fast.setViewportSize({ width: 1280, height: 720 });
    await fast.clock.runFor(100);
    await fast.screenshot({ path: path.join(out, '7-final.png') });
    expect(pauses >= 2, 'intermissions');
    if (finished) {
      // The match counts for the Overall and pays; the money is stored.
      const report = await fast.textContent('#screen');
      expect(report.includes('Overall') && report.includes('Verdient'), 'Overall and pay after the match');
      expect((await fast.$$('.stars li')).length === 3, 'three stars');
      expect((await fast.evaluate(() => JSON.parse(localStorage.getItem('t-scr.profile.v1')).money)) > 0, 'match pays');
      await fast.click('[data-action="booked"]');
      expect((await fast.textContent('#screen')).includes('Gratwohl'), 'duel with the rival');
      await fast.screenshot({ path: path.join(out, 's0-dressing-room.png') });
      await fast.click('[data-action="hub"]');
      if (!(await fast.textContent('#screen')).includes('Spieltag 2 von 4')) errors.push('smoke: result not booked');
      await fast.screenshot({ path: path.join(out, '8-hub-after.png') });
    }
    expect(finished, 'match finishes');
  }

  async function managerAndShop() {
    const { page, shot, click, text } = await visit();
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
    await page.click('.legacy-rack summary'); // the colours for sale are folded away
    await page.click('[data-action="look"][data-value="gold"]');
    expect((await page.$('[data-action="buy"]')) === null, 'gold is too expensive');
    await page.click('[data-action="look"][data-value="limette"]');
    await click('buy');
    await page.waitForTimeout(800);
    await shot('k1-shop');
    await page.reload();
    await click('shop');
    expect((await text()).includes('Trägst du gerade') && (await text()).includes('1.000 €'), 'skin kept after reload');
    await click('awards');
    expect((await text()).includes('Dreierpack'), 'list of awards');
    await shot('k2-awards');
    await click('shop');
    await click('leave-shop');
    expect((await text()).includes('Mein Weg'), 'back from the awards to the title');
  }

  let rebound = '';
  async function player() {
    const { page, shot, click, text } = await visit();
    await page.goto(game);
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
    rebound = await page.textContent('.keys button:first-child kbd');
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
    await shot('s1-scene');
    await click('decide');
    await page.reload();
    await click('career');
    await click('next');
    expect((await text()).includes('Deine Aufgaben'), 'decision kept after reload');
    await click('hub');
    await click('next');
    await shot('s3-brief');
    await click('start');
    await page.waitForTimeout(1500);
    await shot('3-entrance');
    expect(await page.$('.is-staged'), 'entrance');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(3000);
    expect(!(await page.$('.is-staged')), 'entrance can be skipped');
    await shot('3-match');
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(600);
    await shot('3-match-ice');
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('t-scr.settings.v1')).camera)) === 'ice', 'camera on the ice');
    expect((await page.evaluate(() => window.sounds)) > 1, 'match sounds');
    await page.reload();
    await click('career');
    expect((await text()).includes('Abgebrochen'), 'abandoned match');
    await shot('p5-abandoned');
    await click('settle');
    expect((await text()).includes('Nach dem Spiel'), 'settled matchday');
    await click('hub');
    expect((await text()).includes('Spieltag 2 von 4'), 'matchday counted');
  }

  // A season by simulation: every scene, the playoffs, the ending and the review.
  async function season() {
    const { page, shot, click, text } = await visit();
    await page.goto(game);
    await click('career');
    await click('create');
    await click('scene');
    for (let day = 1; day <= 6; day++) {
      if (day > 1) await click('next');
      if (day === 1) await page.waitForSelector('.paths');
      else if (day === 3) await page.click('[data-action="train"][data-value="passing"]');
      else await click('scene');
      await shot(`c${day}-scene`);
      expect(await page.$('.paths'), `scene before match ${day}`);
      await page.click(`.paths button:nth-child(${1 + (day % 2)})`);
      await shot(`c${day}-after`);
      await click('brief');
      await click('start');
      await page.waitForTimeout(400);
      await page.reload();
      await click('career');
      await click('settle');
      await shot(`c${day}-room`);
      if (day < 6) await click('hub');
  }
  await click('next');
  expect((await text()).includes('Saisonende'), 'ending');
  await shot('s4-ending');
  await click('review');
  expect((await text()).includes('Deine Saison') && (await text()).includes('Overall'), 'review');
  await shot('s5-review');
  await click('table');
  await shot('s6-table');
  }

  // Phone-sized touch layout
  async function touch() {
    const { page: phone } = await visit({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await phone.goto(game);
    await phone.click('[data-action="quick"]');
    await phone.waitForTimeout(1500);
    await phone.touchscreen.tap(400, 200);
    await phone.waitForTimeout(3000);
    if (await phone.$('.is-staged')) errors.push('smoke: tap does not skip');
    await phone.screenshot({ path: path.join(out, '6-touch.png') });
  }

  // Five penalties each: the first shot, the view from the own net, the end on a fake clock.
  async function penalties() {
    const { page, shot, click, text } = await visit();
    await fakeClock(page);
    const see = async (name) => {
      await page.evaluate(() => (window.skipDrawing = false));
      await page.clock.runFor(200);
      await shot(name);
      await page.evaluate(() => (window.skipDrawing = true));
    };
    await page.goto(game);
    await click('shootout');
    await page.clock.runFor(500);
    await page.keyboard.press('Enter');
    await page.keyboard.down('KeyW');
    await page.clock.runFor(1500);
    await see('e1-shoot');
    await page.keyboard.down('KeyK');
    await page.clock.runFor(300);
    await see('e2-charge');
    await page.keyboard.up('KeyK');
    await page.keyboard.up('KeyW');
    for (let i = 0; i < 20 && !(await page.textContent('#hud')).includes('Du hältst'); i++) await page.clock.runFor(500);
    await page.clock.runFor(1900);
    await see('e3-keep');
    for (let i = 0; i < 60 && !(await text()).includes('Verdient'); i++) await page.clock.runFor(8000);
    await see('e4-end');
    expect((await text()).includes('Verdient'), 'shootout ends');
  }

  const parts = { penalties, wholeMatch, managerAndShop, player, season, touch };
  const chosen = process.argv.slice(2);
  await Promise.all(Object.entries(parts).filter(([name]) => !chosen.length || chosen.includes(name)).map(async ([name, run]) => {
    const start = Date.now();
    await run().catch((e) => errors.push(`${name}: ${e.message}`));
    console.log(name, `${Math.round((Date.now() - start) / 1000)} s`);
  }));
  if (rebound && rebound !== 'M') errors.push('smoke: rebinding');
  console.log(JSON.stringify({ errors }));
  await Promise.all(browsers.map((b) => b.close()));
  if (errors.length) process.exit(1);
})();
