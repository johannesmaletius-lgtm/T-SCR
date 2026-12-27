// Browser smoke test of the built game. Needs Playwright + Chromium: npm run build && npm run smoke [-- part ...]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const http = require('http');

const out = path.join(__dirname, '..', 'smoke-output');
const dist = path.join(__dirname, '..', 'dist');
let game = ''; // set once the server below is up

(async () => {
  fs.mkdirSync(out, { recursive: true });
  // Served like on GitHub Pages: on file:// Chromium now and then drops the whole localStorage when a page is reloaded right after a write.
  const server = http.createServer((q, r) => {
    const file = path.join(dist, path.basename(q.url) || 'index.html');
    if (!fs.existsSync(file)) return r.writeHead(404).end();
    r.setHeader('content-type', file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
    r.end(fs.readFileSync(file));
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  game = `http://127.0.0.1:${server.address().port}/`;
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
    // The game is one file and talks to nobody.
    page.on('request', (r) => /^(https?|wss?):/.test(r.url()) && !r.url().startsWith(game) && errors.push(`smoke: request to ${r.url()}`));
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

  /** Winds the match on the ice forward to Carsten's report; returns how many breaks there were, or null if it never ended. */
  async function playOut(page, keys = false) {
    let pauses = 0;
    // Nobody at the controls: overtime can take minutes until a goal falls. With `keys` somebody shoots, passes and switches now and then.
    for (let i = 0; i < (keys ? 300 : 150); i++) {
      if (keys) {
        for (const [key, held] of [['KeyK', 700], ['KeyQ', 100], ['KeyJ', 100]]) {
          if (await page.$('#screen button')) break; // in a menu the pass key presses buttons
          await page.keyboard.down(key);
          await page.clock.runFor(held);
          await page.keyboard.up(key);
          await page.clock.runFor(1000);
        }
      } else await page.clock.runFor(8000);
      if (await page.$('.score-line')) {
        pauses++;
        await page.click('[data-action="resume"]');
      }
      if (await page.$('.grades, [data-action="booked"]')) return pauses;
    }
    return null;
  }

  // A whole career match on a fake clock, to reach Carsten's report (tiny viewport: faster). 
  async function wholeMatch() {
    const { page: fast } = await visit({ viewport: { width: 192, height: 108 } });
    await fast.addInitScript(() => localStorage.setItem('t-scr.settings.v1', JSON.stringify({ pace: 1, highQuality: false })));
    await fakeClock(fast);
    await fast.goto(game);
    for (const action of ['career', 'create', 'scene', 'decide', 'brief', 'start']) await fast.click(`[data-action="${action}"]`);
    const pauses = await playOut(fast);
    const finished = pauses !== null;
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
    await click('manage');
    await shot('m1-hub');
    await click('slot');
    await shot('m2-pick');
    await page.click('[data-action="assign"][data-value="h-7"]');
    await click('training');
    await page.click('[data-action="train"][data-value="recovery"]');
    await click('market');
    await shot('m3-market');
    await page.click('[data-action="person"][data-value="f-2"]');
    expect(/Kasse nach Unterschrift\s*30\.000/.test(await text()), 'the price before signing');
    await click('sign');
    expect((await text()).includes('noch 2 Saisons'), 'signing');
    await click('squad');
    await click('hub');
    await click('simulate');
    expect((await text()).includes('Spieltag 2 von 4'), 'simulated matchday');
    await click('table');
    await shot('m4-table');
    await page.reload();
    await click('manager');
    expect((await text()).includes('Spieltag 2 von 4'), 'manager save after reload');
    for (let day = 2; day <= 6; day++) await click('simulate');
    expect((await text()).includes('Saison beendet') && (await text()).includes('Abrechnung') && !(await text()).includes('automatisch gewertet'), 'manager season simulated to the end');
    await shot('m5-season');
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
  // Six matches left, six results by the CPU: nothing of it is Christopher's.
  const left = await page.evaluate(() => ({ career: JSON.parse(localStorage.getItem('t-scr.career.player.v1')), profile: JSON.parse(localStorage.getItem('t-scr.profile.v1')) }));
  expect(left.career.reports.length === 6 && left.career.reports.every((r) => r.auto && !r.stats && !r.tasks && !r.duel && r.pay === undefined), 'abandoned matches carry nothing personal');
  expect(!left.profile || (!left.profile.money && !left.profile.awards.length), 'no money and no award for abandoned matches');
  expect((await text()).includes('0 von 6'), 'review says how many he played');
  await shot('s5-review');
  await click('table');
  await shot('s6-table');
  }

  // Phone-sized touch layout
  async function touch() {
    const { page: phone } = await visit({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await phone.goto(game);
    await phone.click('[data-action="quick"]');
    await phone.click('[data-action="drop"]');
    await phone.waitForTimeout(1500);
    await phone.touchscreen.tap(400, 200);
    await phone.waitForTimeout(3000);
    if (await phone.$('.is-staged')) errors.push('smoke: tap does not skip');
    await phone.screenshot({ path: path.join(out, '6-touch.png') });
  }

  // Three phone formats: nothing covers anything, two fingers at once, turning the phone.
  async function phones() {
    await Promise.all([[390, 844], [360, 800], [844, 390]].map(async ([width, height]) => {
      const name = `${width}x${height}`;
      const { page, shot, click, text } = await visit({ viewport: { width, height }, hasTouch: true, isMobile: true });
      await page.goto(game);
      await page.waitForTimeout(800);
      await shot(`t-${name}-title`);
      expect((await text()).includes('Inoffizielles Fanprojekt · Beta'), `${name}: fan project`);
      expect((await page.isVisible('.turn')) === height > width, `${name}: hint about turning the phone`);
      for (const action of ['career', 'create', 'scene', 'decide', 'brief', 'start']) await click(action);
      await page.waitForTimeout(1200);
      await page.touchscreen.tap(width / 2, height / 2);
      await page.waitForTimeout(2500);
      const covered = () => page.evaluate(() => {
        const plates = [...document.querySelectorAll('.score, .pause, .task, .energy, .ovr, .stick, .pad button, .eye')]
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ el, r }) => r.width && getComputedStyle(el).visibility !== 'hidden');
        const bad = plates.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map(({ el }) => `${el.className} outside`);
        for (const a of plates) for (const b of plates) {
          if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
          if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) bad.push(`${a.el.className || a.el.dataset.t} over ${b.el.className || b.el.dataset.t}`);
        }
        return bad;
      });
      expect(!(await covered()).length, `${name}: ${await covered()}`);
      await shot(`t-${name}-match`);

      // One finger steers while another one holds and releases the shot.
      const cdp = await page.context().newCDPSession(page);
      const middle = async (selector) => { const b = await page.locator(selector).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      const knob = () => page.evaluate(() => document.querySelector('.stick i').style.transform);
      const stick = await middle('.stick');
      const steer = { x: stick.x + 40, y: stick.y - 40, id: 1 };
      const shoot = { ...(await middle('[data-t="shoot"]')), id: 2 };
      await page.evaluate(() => {
        window.fingers = [];
        for (const type of ['pointerdown', 'pointerup']) document.querySelector('[data-t="shoot"]').addEventListener(type, () => window.fingers.push(type));
      });
      const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await send('touchStart', [{ ...stick, id: 1 }]);
      await send('touchMove', [steer]);
      const held = await knob();
      await send('touchStart', [steer, shoot]);
      await page.waitForTimeout(300);
      await send('touchEnd', [shoot]);
      expect(held.includes('translate') && (await knob()) === held, `${name}: stick holds while shooting`);
      expect((await page.evaluate(() => window.fingers.join())) === 'pointerdown,pointerup', `${name}: second finger shoots`);

      // Turned with the finger still down: the stick lets go, the picture and the plates fit again.
      await page.setViewportSize({ width: height, height: width });
      await page.waitForTimeout(500);
      expect((await knob()) === '', `${name}: stick released after turning`);
      await send('touchEnd', [steer]);
      await page.waitForTimeout(700);
      expect(!(await covered()).length, `${name} turned: ${await covered()}`);
      const canvas = await page.locator('#view canvas').boundingBox();
      expect(Math.round(canvas.width) === height && Math.round(canvas.height) === width, `${name}: picture fits after turning`);
      await shot(`t-${name}-turned`);
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);

      await page.locator('[data-t="camera"]').tap();
      await page.waitForTimeout(900);
      expect((await page.evaluate(() => JSON.parse(localStorage.getItem('t-scr.settings.v1')).camera)) === 'ice', `${name}: camera button`);
      await shot(`t-${name}-ice`);
    }));
  }

  // All 21 looks with a profile from before the free designs and the awards: names readable, model dressed, kept after a reload.
  async function wardrobe() {
    const { page, shot, click, text } = await visit({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    await page.goto(game);
    await page.evaluate(() => localStorage.setItem('t-scr.profile.v1', JSON.stringify({ version: 1, money: 6000, owned: ['heim', 'minze'], worn: 'minze', best: 60 })));
    await page.reload();
    await page.waitForTimeout(1200);
    await click('shop');
    expect((await text()).includes('6.000 €') && (await text()).includes('Trägst du gerade'), 'old profile keeps money and skin');
    const ids = await page.$$eval('[data-action="look"]', (list) => list.map((b) => b.dataset.value));
    expect(ids.length === 21 && new Set(ids).size === 21, `21 looks, found ${ids.length}`);
    await page.click('.legacy-rack summary').catch(() => {});
    /** Mean colour of the shirt on the ice, read from the picture. */
    const shirt = async () => {
      const png = (await page.screenshot({ clip: { x: 165, y: 150, width: 60, height: 60 } })).toString('base64');
      return page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const g = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
        g.drawImage(image, 0, 0);
        const { data: px } = g.getImageData(0, 0, image.width, image.height);
        const sum = [0, 0, 0];
        for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k];
        return sum.map((v) => Math.round((v * 4) / px.length));
      }, png);
    };
    const colours = {};
    for (const id of ids) {
      await page.evaluate((v) => { for (const d of document.querySelectorAll('details')) d.open = true; document.querySelector(`[data-action="look"][data-value="${v}"]`).click(); }, id);
      await page.waitForTimeout(250);
      await page.evaluate(() => document.getElementById('screen').scrollTo(0, 0));
      const seen = await page.evaluate((v) => {
        for (const d of document.querySelectorAll('details')) d.open = true;
        const tile = document.querySelector(`[data-action="look"][data-value="${v}"]`);
        const light = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map((x) => { const s = x / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        // The tile is 72 % dark over the picture; white ice behind it is the worst case.
        const back = light(`rgb(${[6, 16, 31].map((c) => c * 0.72 + 255 * 0.28).join()})`);
        const contrast = (el) => (light(getComputedStyle(el).color) + 0.05) / (back + 0.05);
        return { pressed: tile.getAttribute('aria-pressed'), only: document.querySelectorAll('.rack [aria-pressed="true"]').length, title: document.querySelector('.shop-deal h2').textContent, name: tile.querySelector('strong').textContent, contrast: contrast(tile.querySelector('strong')) };
      }, id);
      expect(seen.pressed === 'true' && seen.only === 1 && seen.title === seen.name, `look ${id} selected`);
      expect(seen.contrast >= 4.5, `name of ${id} readable (${seen.contrast.toFixed(1)})`);
      colours[id] = await shirt();
    }
    const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
    for (const id of ids) if (id !== 'heim') expect(apart(colours[id], colours.heim) > 6, `model wears ${id}: ${colours[id]} / ${colours.heim}`);
    await page.evaluate(() => document.querySelector('[data-action="look"][data-value="aurora"]').click());
    await click('wear');
    await page.waitForTimeout(400);
    await shot('w1-wardrobe');
    await page.reload();
    await click('shop');
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('t-scr.profile.v1')));
    expect(kept.worn === 'aurora' && kept.money === 6000 && kept.owned.includes('minze'), 'free design worn, money and bought skin kept');
    expect((await text()).includes('Trägst du gerade'), 'worn after reload');
  }

  // Three seasons in a row: one match each on the ice, the others left; another club, reloads at every turn, export and import.
  async function threeSeasons() {
    const { page, shot, click, text } = await visit({ viewport: { width: 192, height: 108 }, acceptDownloads: true });
    await page.addInitScript(() => localStorage.getItem('t-scr.settings.v1') ?? localStorage.setItem('t-scr.settings.v1', JSON.stringify({ pace: 1, highQuality: false })));
    await fakeClock(page);
    const read = () => page.evaluate(() => ({ career: JSON.parse(localStorage.getItem('t-scr.career.player.v1')), profile: JSON.parse(localStorage.getItem('t-scr.profile.v1')) }));
    const again = async () => {
      await page.reload();
      await click('career');
    };
    /** Drawn in full size, on a screen and on a phone. */
    const see = async (name, phone = true) => {
      await page.evaluate(() => (window.skipDrawing = false));
      for (const [suffix, width, height] of [['', 1280, 720], ...(phone ? [['-phone', 390, 844], ['-flat', 844, 390]] : [])]) {
        await page.setViewportSize({ width, height });
        await page.clock.runFor(200);
        expect(await page.evaluate(() => document.querySelector('#screen').scrollWidth <= innerWidth), `${name}${suffix} fits the width`);
        await shot(`${name}${suffix}`);
      }
      await page.setViewportSize({ width: 192, height: 108 });
      await page.evaluate(() => (window.skipDrawing = true));
    };
    await page.goto(game);
    for (const action of ['career', 'create', 'scene']) await click(action);
    for (let season = 1; season <= 3; season++) {
      const days = (await read()).career.long ? 10 : 6;
      for (let day = 1; day <= days; day++) {
        if (day > 1) await click('next');
        if (day > 1) await page.click('[data-action="train"][data-value="recovery"]');
        if (season === 2 && day === 2) await see('y3-scene');
        await page.click(`.paths button:nth-child(${1 + ((day + season) % 2)})`);
        await click('brief');
        await click('start');
        if (day === 1) {
          if (season === 2) {
            await page.keyboard.press('Enter');
            await page.clock.runFor(4000);
            await see('y4-match', false);
          }
          expect((await playOut(page)) !== null, `season ${season}: the match ends`);
          await click('booked');
        } else {
          await again();
          if (!(await page.$('[data-action="settle"]'))) throw new Error(`season ${season}, match ${day} left, but: ${(await text()).replace(/\s+/g, ' ').slice(0, 300)} ${await page.evaluate(() => localStorage.getItem('t-scr.career.player.v1'))}`);
          await click('settle');
        }
        const { career } = await read();
        expect(career.season === season && career.reports.length === day && !career.reports[day - 1].auto === (day === 1), `season ${season}, match ${day} booked`);
        if (season === 2 && day === 3) {
          await click('hub');
          await see('y5-hub');
        } else if (day < days) await click('hub');
      }
      await click('next');
      expect((await text()).includes('Saisonende'), `ending of season ${season}`);
      if (season === 2) await see('y6-ending');
      await click('review');
      if (season === 2) await see('y7-review');
      const over = await read();
      await again();
      expect(JSON.stringify(await read()) === JSON.stringify(over), `reload after season ${season} changes nothing`);
      await click('review');
      await click('summer');
      const offers = await page.$$eval('.offers button', (list) => list.map((b) => b.dataset.value));
      expect(offers.length > 1 && offers[0] === over.career.club, `offers after season ${season}`);
      if (season === 1) {
        await page.click('[data-action="length"][data-value="long"]');
        await page.click(`.offers button:nth-child(${offers.length})`);
        await see('y1-summer');
      } else await page.click('[data-action="length"][data-value="short"]');
      const chosen = season === 1 ? offers.at(-1) : offers[0];
      await click('sign-offer');
      if (season === 1) await see('y2-outlook');
      await again();
      const { career, profile } = await read();
      expect(career.season === season + 1 && career.club === chosen && career.history.length === season && career.long === (season === 1), `season ${season + 1} signed`);
      expect(profile.money === over.profile.money, 'signing pays nothing');
      if (season < 3) await click('next');
    }
    await click('history');
    await see('y8-history');
    // Out of the browser and back in: the same career.
    await click('hub');
    await click('data');
    const [file] = await Promise.all([page.waitForEvent('download'), click('export')]);
    const kept = await read();
    await click('ask-reset');
    await click('reset');
    await click('create');
    await click('locker');
    await again();
    await click('data');
    await page.setInputFiles('[data-input="import"]', await file.path());
    await click('replace-ok');
    await page.waitForFunction(() => document.querySelector('#screen').textContent.includes('Spielstand geladen'));
    expect(JSON.stringify((await read()).career) === JSON.stringify(kept.career), 'export and import');
    console.log('threeSeasons', kept.career.history.map((h) => `${h.club} ${h.tier} ${h.place}. ${h.move}`).join(', '), 'money', kept.profile.money);
  }

  // Every match of a season played to the end. Takes minutes, so only when asked for: npm run smoke -- playedSeason
  async function playedSeason() {
    const { page, shot, click, text } = await visit({ viewport: { width: 192, height: 108 } });
    await page.addInitScript(() => localStorage.getItem('t-scr.settings.v1') ?? localStorage.setItem('t-scr.settings.v1', JSON.stringify({ pace: 1, highQuality: false })));
    await fakeClock(page);
    await page.goto(game);
    for (const action of ['career', 'create', 'scene']) await click(action);
    let money = 0;
    const paid = [];
    for (let day = 1; day <= 6; day++) {
      if (day > 1) for (const action of ['next', 'scene']) await click(action);
      for (const action of ['decide', 'brief', 'start']) await click(action);
      if ((await playOut(page)) === null) errors.push(`playedSeason: match ${day} does not end`);
      const now = await page.evaluate(() => ({ career: JSON.parse(localStorage.getItem('t-scr.career.player.v1')), profile: JSON.parse(localStorage.getItem('t-scr.profile.v1')) }));
      const r = now.career.reports.at(-1);
      expect(now.career.reports.length === day && !r.auto && r.stats && r.tasks && r.overall && r.pay > 0, `match ${day} booked as played`);
      expect(now.profile.money >= money + r.pay, `match ${day} paid`);
      money = now.profile.money;
      paid.push(r.pay);
      await click('booked');
      if (day < 6) await click('hub');
    }
    await click('next');
    expect((await text()).includes('Saisonende'), 'ending of a played season');
    const last = await page.evaluate(() => ({ profile: JSON.parse(localStorage.getItem('t-scr.profile.v1')) }));
    await page.reload();
    await click('career');
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('t-scr.profile.v1')).money)) === last.profile.money, 'opening the ending again pays nothing');
    await click('review');
    expect((await text()).includes('6 von 6'), 'review of a played season');
    await page.evaluate(() => (window.skipDrawing = false));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.clock.runFor(100);
    await shot('r1-played-season');
    console.log('playedSeason paid', paid.join(' '), 'awards', last.profile.awards.join(' '));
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

  // Five against five: chosen before the match, twelve figures in three formats, a whole career match with its own rules.
  async function fullGame() {
    const look = async (width, height, high) => {
      const name = `${width}x${height}${high ? '' : '-low'}`;
      const { page, shot, click, text } = await visit({ viewport: { width, height }, ...(width < 1000 && { hasTouch: true, isMobile: true }) });
      await page.addInitScript((highQuality) => localStorage.getItem('t-scr.settings.v1') ?? localStorage.setItem('t-scr.settings.v1', JSON.stringify({ highQuality })), high);
      await page.goto(game);
      await click('quick');
      expect((await text()).includes('ohne Abseits und Icing'), `${name}: quick game is the default`);
      await page.click('[data-action="format"][data-value="5"]');
      expect((await text()).includes('keine Ligaordnung'), `${name}: rules are called simplified`);
      await shot(`g1-${name}-choice`);
      await click('drop');
      await page.waitForTimeout(1200);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(3500);
      expect(await page.isVisible('.score'), `${name}: match runs`);
      await shot(`g2-${name}-match`);
      expect((await page.evaluate(() => JSON.parse(localStorage.getItem('t-scr.settings.v1')).format)) === 5, `${name}: choice is kept`);
    };
    const career = async () => {
      const { page } = await visit({ viewport: { width: 192, height: 108 } });
      await page.addInitScript(() => localStorage.setItem('t-scr.settings.v1', JSON.stringify({ pace: 1, highQuality: false, format: 5 })));
      await fakeClock(page);
      await page.goto(game);
      for (const action of ['career', 'create', 'scene', 'decide', 'brief', 'start']) await page.click(`[data-action="${action}"]`);
      expect((await playOut(page)) !== null, 'full game reaches the report');
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('t-scr.career.player.v1')));
      expect(JSON.stringify(saved).includes('"format":5'), 'the career stays five against five');
      await page.evaluate(() => (window.skipDrawing = false));
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.clock.runFor(100);
      await page.screenshot({ path: path.join(out, 'g3-report.png') });
    };
    await Promise.all([look(1280, 720, true), look(390, 844, false), look(844, 390, false), career()]);
  }

  // The manager over several seasons: scouting, youth, transfer, contracts, style, one match a season led live, reloads at every turn.
  async function managerSeasons() {
    const run = async (format, seasons) => {
      const { page, shot, click, text } = await visit({ viewport: { width: 192, height: 108 }, acceptDownloads: true });
      await page.addInitScript((f) => localStorage.getItem('t-scr.settings.v1') ?? localStorage.setItem('t-scr.settings.v1', JSON.stringify({ pace: 1, highQuality: false, format: f })), format);
      await fakeClock(page);
      const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('t-scr.career.manager.v1')));
      const again = async () => {
        await page.reload();
        await click('manager');
      };
      const sound = (c, when) => {
        expect(c.office.books.reduce((n, b) => n + b.amount, c.office.opening) === c.budget, `${format} v ${format}, ${when}: the books add up`);
        expect(new Set(c.lineup).size === (format === 5 ? 10 : 6) && c.lineup.every((id) => c.squad.some((p) => p.id === id && p.position !== 'G')), `${format} v ${format}, ${when}: valid lineup`);
      };
      const see = async (name) => {
        await page.evaluate(() => (window.skipDrawing = false));
        for (const [suffix, width, height] of [['', 1280, 720], ['-phone', 390, 844], ['-flat', 844, 390]]) {
          await page.setViewportSize({ width, height });
          await page.clock.runFor(200);
          expect(await page.evaluate(() => document.querySelector('#screen').scrollWidth <= innerWidth), `${name}${suffix} fits the width`);
          await shot(`o${format}-${name}${suffix}`);
        }
        await page.setViewportSize({ width: 192, height: 108 });
        await page.evaluate(() => (window.skipDrawing = true));
      };
      await page.goto(game);
      await click('manager');
      await click('manage');
      let bought = 0;
      for (let season = 1; season <= seasons; season++) {
        if (season === 2) await see('hub');
        if (season > 1) {
          // Room for the new ones: the first who may go is sold, for the money on the page.
          await click('squad');
          for (const id of await page.$$eval('.list button', (list) => list.map((b) => b.dataset.value).reverse())) {
            await page.click(`[data-action="person"][data-value="${id}"]`);
            if (await page.$('[data-action="sell"]')) {
              const after = Number((await text()).match(/Kasse nach Verkauf\s*(-?[\d.]+)/)[1].replace(/\./g, ''));
              await click('sell');
              const c = await read();
              expect(c.budget === after && !c.squad.some((p) => p.id === id), `season ${season}: sold for the price on the page`);
              sound(c, 'after a sale');
              break;
            }
            await click('squad');
          }
          await click('hub');
        }
        await click('market');
        if (season === 2) await see('market');
        const boy = await page.$eval('.list:last-of-type button', (b) => b.dataset.value);
        await page.click(`[data-action="person"][data-value="${boy}"]`);
        await click('scout');
        await click('promote');
        await click('squad');
        await click('hub');
        await click('market');
        // The first one the club can pay for; the page says so before.
        for (const id of await page.$$eval('.list:first-of-type button', (list) => list.map((b) => b.dataset.value))) {
          await page.click(`[data-action="person"][data-value="${id}"]`);
          if (await page.isEnabled('[data-action="sign"]')) {
            await page.click('[data-action="years"][data-value="1"]');
            if (season === 1) await see('offer');
            const after = Number((await text()).match(/Kasse nach Unterschrift\s*([\d.]+)/)[1].replace(/\./g, ''));
            await click('sign');
            expect((await read()).budget === after, `season ${season}: the price is the one on the page`);
            bought++;
            await click('squad');
            break;
          }
          await click('market');
        }
        await click('hub');
        await click('styles');
        await page.click(`[data-action="style"][data-value="${season === 1 ? 'trap' : 'counter'}"]`);
        const days = (await read()).long ? 10 : 6;
        for (let day = 1; day <= days; day++) {
          await click('training');
          await page.click(`[data-action="train"][data-value="${day % 2 ? 'passing' : 'recovery'}"]`);
          await click('rotate');
          if (day === 2) {
            await click('play');
            expect((await playOut(page, true)) !== null, `season ${season}: the match led by the manager ends`);
            await click('booked');
          } else if (day === 3) {
            await click('play');
            await again(); // left in the middle: it can only be settled
            await click('settle');
          } else await click('simulate');
          const c = await read();
          expect(c.season === season && c.reports.length === day, `season ${season}, match ${day} booked`);
          sound(c, `season ${season}, match ${day}`);
        }
        const over = JSON.stringify(await read());
        await again();
        await click('closing');
        if (season === 1) await see('closing');
        expect(JSON.stringify(await read()) === over, `season ${season}: opening the settlement books nothing`);
        const cash = Number((await text()).match(/Kasse im Sommer\s*([\d.]+)/)[1].replace(/\./g, ''));
        await click('renew');
        const first = await page.$('[data-action="keep"][data-value$=":3"]');
        if (first) await first.click();
        if (season === 1) await see('contracts');
        if (await page.isDisabled('[data-action="next-season"]')) await page.click('[data-action="keep"][data-value$=":0"]');
        await page.click(`[data-action="length"][data-value="${season === 1 && format === 3 ? 'long' : 'short'}"]`);
        const start = Number((await text()).match(/Kasse zum Saisonstart\s*([\d.]+)/)[1].replace(/\./g, ''));
        await click('next-season');
        if (season === 1) await see('outlook');
        const c = await read();
        expect(c.season === season + 1 && c.budget === start && c.office.opening === cash && c.history.length === season, `season ${season + 1} opened with the money on the page`);
        sound(c, `start of season ${season + 1}`);
        await again();
        expect(JSON.stringify(await read()) === JSON.stringify(c), `reload in season ${season + 1} changes nothing`);
      }
      expect(bought > 0, 'somebody was signed');
      await click('history');
      await see('history');
      await click('hub');
      await click('data');
      const [file] = await Promise.all([page.waitForEvent('download'), click('export')]);
      const kept = JSON.stringify(await read());
      await click('ask-reset');
      await click('reset');
      await click('manage');
      await click('data');
      await page.setInputFiles('[data-input="import"]', await file.path());
      await click('replace-ok');
      await page.waitForFunction(() => document.querySelector('#screen').textContent.includes('Spielstand geladen'));
      expect(JSON.stringify(await read()) === kept, 'manager export and import');
      console.log('managerSeasons', format, JSON.parse(kept).history.map((h) => `T${h.tier} ${h.place}. ${h.move} ${h.cash}`).join(', '));
    };
    await Promise.all([run(3, 3), run(5, 1)]);
  }

  /** An away match: the hosts' hall, and a goal shown again from two sides with the scorer's name. */
  async function halls() {
    await Promise.all([['halls', { viewport: { width: 1280, height: 720 } }], ['halls-phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]].map(async ([name, options]) => {
      const { page, shot, click } = await visit(options);
      await fakeClock(page);
      await page.addInitScript(() => localStorage.setItem('t-scr.settings.v1', JSON.stringify({ pace: 3 })));
      await page.goto(game);
      await page.clock.runFor(1500);
      await click('manager');
      await click('manage');
      const caption = () => page.textContent('[data-h="caption"]');
      const draw = async (ms) => {
        await page.evaluate(() => (window.skipDrawing = false));
        for (let i = 0; i < 4; i++) await page.clock.runFor(ms / 4);
      };
      const wind = () => page.evaluate(() => (window.skipDrawing = true));
      const isAway = () => page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('t-scr.career.manager.v1'));
        return c.fixtures.some((f) => f.matchday === c.matchday && f.away === c.club);
      });
      for (let day = 1; day < 4 && !(await isAway()); day++) await click('simulate');
      const away = await isAway();
      await click('play');
      await page.clock.runFor(200);
      expect(!(await caption()).includes('Garmisch'), `${name}: the entrance names the hosts`);
      expect(away, `${name}: an away match`);
      await draw(1600);
      await shot(`${name}-entrance`);
      await wind();
      await page.clock.runFor(7000);
      let replay = false;
      for (let i = 0; i < 700 && !replay; i++) {
        // Somebody shoots, otherwise it can take minutes until a goal falls; a key press would also skip the replay, so look first.
        await page.keyboard.down('KeyK');
        await page.clock.runFor(600);
        await page.keyboard.up('KeyK');
        for (let j = 0; j < 3 && !replay; j++) {
          await page.clock.runFor(400);
          replay = /Wiederholung/.test(await caption());
        }
        if (await page.$('[data-action="resume"]')) await click('resume');
        if (await page.$('.grades, [data-action="booked"]')) break;
      }
      expect(replay, `${name}: a replay after a goal`);
      if (!replay) return;
      expect(/^Wiederholung · SCR \d : \d [A-Z]{3}$/.test(await page.textContent('.caption .meta')) && /^\d+ \S/.test(await page.textContent('.caption .huge')), `${name}: the replay names score and scorer`);
      await draw(1500);
      await shot(`${name}-corner`);
      await wind();
      await page.clock.runFor(1900);
      await draw(1200);
      await shot(`${name}-net`);
      expect(/Wiederholung/.test(await caption()), `${name}: the second look is part of the replay`);
      await wind();
      await page.clock.runFor(6000);
      expect(!/Wiederholung/.test(await caption()), `${name}: play goes on after the replay`);
    }));
  }

  const parts = { halls, fullGame, penalties, wholeMatch, managerAndShop, player, season, touch, phones, wardrobe, playedSeason, threeSeasons, managerSeasons };
  const onRequest = ['playedSeason', 'threeSeasons', 'managerSeasons'];
  const chosen = process.argv.slice(2);
  await Promise.all(Object.entries(parts).filter(([name]) => (chosen.length ? chosen.includes(name) : !onRequest.includes(name))).map(async ([name, run]) => {
    const start = Date.now();
    await run().catch((e) => errors.push(`${name}: ${e.message}`));
    console.log(name, `${Math.round((Date.now() - start) / 1000)} s`);
  }));
  if (rebound && rebound !== 'M') errors.push('smoke: rebinding');
  console.log(JSON.stringify({ errors }));
  await Promise.all(browsers.map((b) => b.close()));
  server.close();
  if (errors.length) process.exit(1);
})();
