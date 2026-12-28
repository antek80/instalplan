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
    for (const [mode, type, x, y] of [
      ['marker', 'M', 120, 110],
      ['marker', 'P', 420, 110],
      ['marker', 'U', 420, 260],
      ['line', 'ZW', 0, 0],
      ['line', 'CW', 0, 0],
    ]) {
      await click('[data-mode=' + mode + ']');
      await p.selectOption('#typePicker', type);
      await click('#begin');
      if (x) await spot(x, y);
      else {
        await spot(120, 110);
        if (type === 'CW') {
          await spot(120, 260);
          await spot(420, 260);
        } else await spot(420, 110);
        await click('#commitLine');
      }
    }
    await ready();
    await shot('plan');
    await click('[data-ev=pump]');
    await p.fill('[data-en-k=model]', 'PC testowa');
    await p.selectOption('[data-en-k=air]', '2');
    await p.selectOption('[data-en-k=supply]', '35');
    await p.fill('[data-en-k=output]', '6');
    await p.fill('[data-en-k=cop]', '3');
    assert.match(await p.innerText('[data-en-live=point]'), /2\s*kW/);
    await click('[data-en-do=pickPump]');
    await click('[data-ev=plan]');
    await click('#print');
    await download('#pdfDone', 'plan.pdf');
    await click('#qNav');
    await shot('quote');
    await download('[data-qt=pdf]', 'oferta.pdf');
    await download('[data-qt=csv]', 'lista.csv');
    await download('#fileNav', 'test.instalplan');
    const data = JSON.parse(fs.readFileSync('test.instalplan'));
    assert.equal(data.project.layers.h.length, 5);
    assert.equal(data.project.quote.vendor, '');
    assert.equal(data.format, 'INSTALPLAN');
    await ready();
    await p.reload();
    await ready();
    assert.equal(await p.textContent('#cName'), 'Dom jednorodzinny');
    await p.setInputFiles('#readBackup', 'test.instalplan');
    await p.waitForFunction(() => document.querySelector('#cName').textContent.includes('(kopia)'));
    await ready();
    console.log('✓ IndexedDB, kopia');
    await p.setViewportSize({ width: 390, height: 844 });
    await shot('mobile');
    await click('#openPlan');
    await ready();
    await shot('mobile-plan');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.setViewportSize({ width: 1380, height: 910 });
    await click('#back');
    await p.setInputFiles('#planQuick', 'plan.pdf');
    await p.waitForSelector('#preview:not([hidden])', { timeout: 12000 });
    await click('#submitProject');
    await ready();
    console.log('✓ import PDF');
    await p.reload();
    await ready();
    await click('#openPlan');
    await ready();
    assert.equal(await p.locator('#sheet image').count(), 1);
    // Druga karta otworzyła ten sam dokument, zanim zmieniła się jego wersja.
    const b = await ctx.newPage();
    b.setDefaultTimeout(5800);
    await b.goto(url);
    await b.waitForSelector('body[data-storage="ok"]');
    await click('#back');
    async function rename(page, name) {
      await page.click('#settings');
      await page.fill('#mngName', name);
      await page.click('#mngForm button.green');
    }
    await rename(p, 'Wersja A');
    await ready();
    await rename(b, 'Wersja B');
    await b.waitForSelector('body[data-storage="error"]');
    assert.match(await b.innerText('#sessionNote'), /innej karcie/);
    await b.close();
    await p.reload();
    await ready();
    assert.equal(await p.textContent('#cName'), 'Wersja A');
    await click('#settings');
    await click('#archiveProject');
    await click('#archived');
    await click('#groups .item');
    await ready();
    assert.equal(await p.textContent('#cName'), 'Wersja A');
    assert.deepEqual(errors, []);
    console.log('✓ OK');
  } catch (e) {
    await shot('err');
    console.log((await p.innerText('body')).slice(-450));
    console.log(errors);
    console.error(String(e).slice(0, 500));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
