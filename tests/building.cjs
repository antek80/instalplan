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
    await click('[data-mode=marker]');
    await select('#typePicker', 'P');
    await input('#mountZ', 90);
    await click('#begin');
    await spot(260, 175);
    await click('[data-net=drain]');
    assert.equal(await p.locator('#drawing [data-id=P01]').count(), 0);
    await click('[data-mode=line]');
    assert.equal(await value('#typePicker'), 'KA');
    await click('#begin');
    await spot(266, 175);
    await spot(420, 175);
    await click('#commitLine');
    await click('[data-net=water]');
    assert.equal(await p.locator('#drawing [data-id=KA01]').count(), 0);
    await click('#showMarks');
    assert.equal(await p.locator('#drawing [data-id=P01]').count(), 0);
    await click('#showMarks');
    await click('[data-net=all]');
    await click('#levelAdd');
    await click('#submitProject');
    assert.equal(await value('#levelSelect'), '1');
    await select('#levelSelect', '0');
    await select('#pickItem', 'P01');
    await click('#connectLevel');
    await click('#riserForm .green');
    assert.equal(await value('#levelSelect'), '1');
    assert.equal(await value('#overlay'), '0');
    assert.equal(await value('#altitude'), '90');
    await input('#altitude', 120);
    assert.match(await p.innerText('#pipeLinks'), /3,3/);
    await click('[data-mode=line]');
    await select('#typePicker', 'ZW');
    await click('#begin');
    await spot(260, 175);
    await spot(260, 315);
    await spot(125, 315);
    await click('#commitLine');
    await shot('pietro');
    await click('#show3d');
    await p.locator('#scene').press('ArrowRight');
    await shot('model');
    await click('#sceneDialog [data-close]');
    await click('[data-ev=heat]');
    const set = (k, v) => input('[data-house=' + k + ']', v);
    const pick = (k, v) => select('[data-select=' + k + ']', v);
    await pick('vent', 'yes');
    await pick('bath', 'yes');
    await pick('emitter', 'floor');
    assert.equal(await value('[data-select=supply]'), '35');
    for (const [k, v] of Object.entries({
      area0: 80,
      perimeter0: 36,
      height0: '2,8',
      doors0: 2,
      count0: 6,
      window0: 2,
      area1: 70,
      perimeter1: 34,
      count1: 5,
      window1: 2,
      doors1: 0,
      wall: 24,
      lambda: 0.8,
      insulation: 15,
      insulationLambda: 0.04,
      windowsU: 0.9,
      doorU: 1.1,
      roofArea: 80,
      roofU: 0.16,
      bridge: 10,
      ground: 20,
      inside: 20,
      outside: -20,
      exchanges: 0.5,
      recovery: 80,
      leakage: 0.1,
      annual: 60,
      people: 4,
      litres: 35,
      baths: 7,
      tubLitres: 100,
      cold: 10,
      hot: 40,
    }))
      await set(k, v);
    assert.match(await p.innerText('#buildingResults'), /300\s*l/);
    assert.match(await p.innerText('#buildingResults'), /240\s*l/);
    await p.locator('.house-tabs').scrollIntoViewIfNeeded();
    await shot('dom');
    await click('[data-en-do=sendBoth]');
    assert.match(await p.innerText('[data-origin]'), /podłogowe/);
    assert.equal(await value('[data-en-k=supply]'), '35');
    await click('[data-ev=heat]');
    await click('[data-en-do=manual]');
    await p.waitForSelector('[data-loss=inside]');
    await click('.house-tabs button');
    await pick('emitter', 'radiators');
    assert.equal(await value('[data-select=supply]'), '55');
    await click('[data-ev=pump]');
    assert.match(await p.innerText('[data-origin]'), /zmieniły/);
    await click('#qNav');
    await shot('wycena');
    await download('#fileNav', 'dom.instalplan');
    const data = JSON.parse(fs.readFileSync('dom.instalplan'));
    const pr = data.project;
    assert.equal(pr.quote.rows.find((x) => x.src.id.startsWith('riser-')).qty, '3,4');
    assert.equal(data.version, 2);
    assert.equal(pr.risers.length, 1);
    assert.equal(pr.layers.h[0].z, 120);
    assert.equal(pr.energy.pump.co, '9000');
    const [point, line] = pr.floors[0].layers.h;
    assert.ok(Math.abs(line.path[0][0] - point.x) > 1);
    await ready();
    await p.reload();
    await ready();
    await p.setInputFiles('#readBackup', 'dom.instalplan');
    await p.waitForFunction(() => document.querySelector('#cName').textContent.includes('(kopia)'));
    await ready();
    await click('#openPlan');
    await select('#pickItem', 'P02');
    assert.match(await p.innerText('#pipeLinks'), /3,4/);
    await p.setViewportSize({ width: 390, height: 844 });
    await shot('mobile-level');
    assert.ok(await fits());
    await click('#show3d');
    await shot('mobile-3d');
    assert.ok(await fits());
    await click('#sceneDialog [data-close]');
    await click('[data-ev=heat]');
    await shot('mobile-house');
    assert.ok(await fits());
    await p.setViewportSize({ width: 1380, height: 910 });
    await click('[data-ev=plan]');
    await click('#levelAdd');
    await p.setInputFiles('#upload', 'pietro.png');
    await p.waitForSelector('#preview:not([hidden])');
    await click('#submitProject');
    assert.equal(await value('#levelSelect'), '2');
    await select('#overlay', 'all');
    assert.equal(await p.locator('.underLevel rect').count(), 2);
    await click('#originPick');
    await spot(215, 160);
    await select('#levelSelect', '0');
    await click('#originPick');
    await spot(200, 100);
    assert.equal(await p.locator('.underLevel image').count(), 1);
    await click('[data-net=drain]');
    await click('#print');
    assert.match(await p.innerText('#pdfSummary'), /Punkty i trasy · 1/);
    await download('#pdfDone', 'kanalizacja.pdf');
    await download('#fileNav', 'three.instalplan');
    const triple = JSON.parse(fs.readFileSync('three.instalplan'));
    assert.match(triple.floorImages[2], /^data:image[/]png/);
    assert.ok(triple.project.origin.length === 2);
    await ready();
    await p.reload();
    await ready();
    await p.setInputFiles('#readBackup', 'three.instalplan');
    await p.waitForFunction(() => document.querySelector('#cName').textContent.includes('(kopia) (kopia)'));
    await click('#openPlan');
    await select('#levelSelect', '2');
    await ready();
    assert.equal(await p.locator('#sheet image').count(), 1);
    assert.deepEqual(errors, []);
    console.log('✓ Instalacje, piętra, 3D, CO i CWU, kopia, telefon');
  } catch (e) {
    await shot('err-level');
    console.log((await p.innerText('body')).slice(-450));
    console.log(errors);
    console.error(e.stack.slice(0, 750));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
