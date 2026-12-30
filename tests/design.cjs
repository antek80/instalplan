const { chromium } = require('playwright-core');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url').pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
const output = path.resolve(__dirname, '../test-results');
fs.mkdirSync(output, { recursive: true });
process.chdir(output);
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1380, height: 910 }, acceptDownloads: true });
  const errors = [];
  const p = await ctx.newPage();
  p.setDefaultTimeout(5800);
  p.on('pageerror', (err) => {
    errors.push(err.message);
    console.log('Error', err.message.slice(0, 200));
  });
  p.on('request', (req) => {
    if (req.url().startsWith('http')) errors.push(req.url().slice(0, 100));
  });
  const click = (s) => p.locator(s).first().click();
  const shot = (path) => p.screenshot({ path: path + '.png' });
  const download = async (button, name) => {
    const [d] = await Promise.all([p.waitForEvent('download'), click(button)]);
    await d.saveAs(name);
    console.log('✓', name, fs.statSync(name).size);
  };
  const ready = () => p.waitForSelector('body[data-storage="ok"]');
  try {
    await p.goto(url);
    await ready();
    await shot('start');
    await click('.branch[data-b=h]');
    await click('#openPlan');
    await p.fill('#titleInput', 'Dom jednorodzinny');
    await click('#submitProject');
    await p.waitForSelector('#sheet');
    const spot = (x, y) => p.locator('#sheet').click({ position: { x, y } });
    await click('[data-mode=scale]');
    await spot(120, 110);
    await spot(420, 110);
    await p.fill('#distance', '6');
    await click('#scaleForm .green');

    const input = async (sel, v) => p.fill(sel, String(v));
    const select = (sel, v) => p.selectOption(sel, v);
    const value = (sel) => p.inputValue(sel);
    const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

    const view = (k) => click('[data-ev=' + k + ']'),
      action = (k) => click('[data-study="' + k + '"]'),
      sel = (k) => '[data-field="' + k + '"]',
      set = (k, v) => input(sel(k), v),
      pick = (k, v) => select(sel(k), v);
    await click('[data-net=drain]');
    await click('[data-mode=line]');
    await click('#begin');
    await spot(120, 110);
    await spot(420, 110);
    await spot(420, 260);
    await click('#commitLine');
    await click('#checkGrade');
    await pick('approach', 'dry');
    await set('invert0', -10);
    await action('fill');
    const result = () => p.innerText('#drainResult');
    assert.match(await result(), /interpolacji/);
    await set('invert1', -24);
    assert.match(await result(), /Przeciwspadek/);
    await action('reverse');
    assert.equal(await value(sel('invert2')), '-10');
    await action('reverse');
    await set('invert1', -22);
    await set('invert2', -28);
    assert.match(await result(), /W zakresie/);
    await set('maxGrade', '1,5');
    assert.match(await result(), /Za duży/);
    await set('maxGrade', 4);
    await action('plan');
    await click('#show3d');
    await click('#sceneDialog [data-close]');
    await click('#print');
    await download('#pdfDone', 'spadki.pdf');
    await view('ozc');
    await set('outside', -20);
    await set('recovery', 70);
    await set('target0', 65);
    await action('add');
    for (const [k, v] of Object.entries({ roomName: 'Salon', area: 50, flow: 70, leak: '0,1' }))
      await set(k, v);
    await action('part');
    await set('size0', 70);
    await set('u0', '0,3');
    await action('part');
    await pick('kind1', 'window');
    await set('size1', 14);
    await set('u1', '1,1');
    await action('bridge');
    await set('size2', 22);
    await set('u2', '0,1');
    assert.equal(await p.locator('[data-study=rank]').count(), 0);
    await action('add');
    for (const [k, v] of Object.entries({ roomName: 'Łazienka', temp: 24, area: 15, flow: 25, leak: '0,2' }))
      await set(k, v);
    await action('part');
    await pick('kind0', 'inside');
    await p.selectOption(sel('peer0'), { index: 1 });
    await set('size0', 10);
    await set('u0', '1,5');
    await action('part');
    await set('size1', 22);
    await set('u1', '.3');
    assert.match(await p.innerText('#roomReport'), /-60/);
    await download('[data-study=csv]', 'ozc.csv');
    await action('rank');
    assert.match(await p.innerText('#winner'), /UDZ05/);
    await action('use');
    assert.match(await p.innerText('[data-origin]'), /Dobór dla/);
    await view('ozc');
    await set('temp', 21);
    await view('pump');
    assert.match(await p.innerText('[data-origin]'), /zmieniły/);
    await view('sizing');
    await pick('source', 'direct');
    await set('power', '5,9');
    await set('temp', -20);
    assert.match(await p.innerText('#winner'), /MDC09/);
    await pick('supply', '55');
    assert.match(await p.innerText('#winner'), /UDZ12/);
    await set('temp', -24);
    assert.match(await p.innerText('#winner'), /WXG09/);
    await set('temp', -26);
    assert.match(await p.innerText('#winner'), /Brak modelu/);
    await action('add');
    await set('model0', 'Model testowy');
    await set('output0', 6);
    await set('cop0', 2);
    assert.match(await p.innerText('#winner'), /Model testowy/);
    await action('use');
    await click('#qNav');
    await download('#fileNav', 'projekt12.instalplan');
    const backup = JSON.parse(fs.readFileSync('projekt12.instalplan'));
    assert.equal(backup.version, 3);
    const doc = backup.project;
    assert.equal(doc.layers.h[0].inverts.length, 3);
    assert.equal(doc.ozc.rooms.length, 2);
    assert.ok(doc.quote.rows.some((r) => r.label.includes('Model testowy')));
    await ready();
    await p.reload();
    await ready();
    await p.setInputFiles('#readBackup', 'projekt12.instalplan');
    await p.waitForFunction(() => document.querySelector('#cName').textContent.includes('(kopia)'));
    await click('#openPlan');
    await p.setViewportSize({ width: 390, height: 844 });
    for (const name of ['grades', 'network', 'ozc', 'sizing']) {
      await view(name);
      await shot('mobile-' + name);
      assert.ok(await fits(), name);
    }
    await view('grades');
    assert.match(await result(), /W zakresie/);
    assert.deepEqual(errors, []);
    console.log('✓ OZC, katalog i dobór własny, profil KA, PDF, CSV, kopia, telefon');
  } catch (e) {
    await shot('err-design');
    console.log((await p.innerText('body')).slice(-450));
    console.log(errors);
    console.error(e.stack.slice(0, 750));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
