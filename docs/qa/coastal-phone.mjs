// Build first. Set VIBE_QA_PLAYWRIGHT to a prefix containing playwright-core, and optionally CHROME_PATH.
// node --import tsx docs/qa/coastal-phone.mjs
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { startLocalWorker } from '../../scripts/worker-local.ts';
import { PROTOCOL } from '../../shared/catalog.ts';

const { chromium } = createRequire(path.resolve(process.env.VIBE_QA_PLAYWRIGHT ?? '.', 'package.json'))('playwright-core');
const evidence = path.resolve('test-results/coastal-release');
await mkdir(evidence, { recursive: true });
process.env.WRANGLER_LOG_PATH ??= path.join(evidence, 'browser-wrangler.log');
const worker = await startLocalWorker({ vars: { VIBE_TRIBE: '1' } });
let browser, peer, page;
try {
  browser = await chromium.launch({ channel: 'chrome', executablePath: process.env.CHROME_PATH || undefined,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, permissions: ['microphone'] });
  await ctx.addInitScript(() => localStorage.setItem('vibe-tribe-settings', JSON.stringify({ quality: 'low' })));
  page = await ctx.newPage();
  page.setDefaultTimeout(45_000);
  const errors = [], assets = new Set();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error' || /resident model .* could not/.test(e.text())) errors.push(e.text()); });
  page.on('response', r => { if (r.ok() && /\/coastal\/people\/[^/]+\.glb$/.test(r.url())) assets.add(r.url()); });
  await page.goto(worker.base, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-action=entry-guest]').click();
  await page.locator('#player-name').fill('Harbor Walker');
  await page.locator('#join-button').click();
  await page.getByRole('button', {name:'Skip tutorial'}).click({timeout:100_000});
  const phone = page.getByRole('dialog', { name: 'District phone' });
  const launcher = page.locator('#phone-launcher');
  async function street() {
    if (await page.locator('#close-menu').isVisible()) await page.locator('#close-menu').click();
    if (await page.evaluate(() => Boolean(document.pointerLockElement))) await page.keyboard.press('Escape');
    // Pointer capture can resolve on a later tick after a menu closes.
    await page.evaluate(() => { if (document.pointerLockElement) document.exitPointerLock(); });
    await page.waitForFunction(() => !document.pointerLockElement);
  }
  await street();
  for (const [width,height] of [[1100,700], [768,700], [640,360], [540,360], [390,844], [320,700]]) {
    await page.setViewportSize({width,height});
    const problems = await page.evaluate(() => {
      const bad = [];
      for (const selector of ['#phone-launcher', '#hud [data-menu=market]', '#hud [data-menu=billboards]', '#voice-hud-mic', '.minimap-wrap']) {
        const el = document.querySelector(selector), r = el.getBoundingClientRect();
        if (r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1 ||
            !el.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2))) bad.push(selector);
      }
      for (const el of document.querySelectorAll('.district-label small, #district')) {
        const text = el.firstChild, box = el.getBoundingClientRect(), range = document.createRange();
        for (const match of text.textContent.matchAll(/\S+/g)) {
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const lines = [...range.getClientRects()];
          if (lines.length !== 1 || lines[0].right > box.right + 1) bad.push(match[0]);
        }
      }
      return bad;
    });
    assert.deepEqual(problems, [], 'on-screen clickable HUD at ' + width + 'px');
  }
  await page.setViewportSize({width:1100,height:700});
  await page.keyboard.press('p');
  assert.equal(await phone.isVisible(), false);
  for (const key of ['Enter','Space']) {
    await launcher.focus();
    await page.keyboard.press(key);
    await phone.waitFor();
    await phone.getByRole('button',{name:'Close phone'}).click();
  }
  console.log('Street: six viewport sizes, readable district labels, HUD targets and native launcher activation passed.');

  await launcher.click();
  await phone.waitFor();
  const number = (await phone.locator('[data-phone-number]').innerText()).replace(/\s/g,'');
  assert.match(number, /^555\d{4}$/);
  const received = [];
  peer = new WebSocket(worker.base.replace(/^http/,'ws') + '/ws', {origin:worker.base});
  peer.on('message', raw => { const m = JSON.parse(raw); if (['welcome','phone-text','phone-state'].includes(m.type)) received.push(m); });
  async function until(filter) {
    const end = Date.now()+30_000;
    while (Date.now()<end) { const match = received.find(filter); if (match) return match; await sleep(75); }
    throw new Error('Timed out waiting for local resident response');
  }
  const send = m => peer.send(JSON.stringify(m));
  await once(peer, 'open');
  send({type:'join',name:'Pier Runner',protocol:PROTOCOL});
  await until(m => m.type==='welcome');
  send({type:'phone-text',number,text:'Meet at the lanterns'});
  await phone.getByRole('button',{name:/Messages/}).click();
  await phone.getByText('Meet at the lanterns',{exact:true}).waitFor();
  await phone.getByRole('textbox',{name:'Message', exact:true}).fill('On my way');
  await phone.getByRole('button',{name:'Send',exact:true}).click();
  await until(m => m.type==='phone-text' && m.direction==='received' && m.text==='On my way');
  await phone.getByRole('button',{name:'Enable mic'}).click();
  await page.waitForFunction(() => document.querySelector('[data-phone-mic-status]').textContent === 'Mic ready');
  send({type:'phone-dial',number});
  await phone.getByRole('button',{name:'Answer'}).click();
  await until(m => m.type==='phone-state' && m.call?.state==='active');
  await phone.getByRole('button',{name:'End call'}).click();
  await phone.getByRole('button',{name:'Turn off mic'}).click();
  await page.waitForFunction(() => document.querySelector('[data-phone-mic-status]').textContent === 'Mic off');
  console.log('Phone: two residents exchanged messages, answered a call and toggled simulated microphone capture.');

  await phone.getByRole('button',{name:'Quests',exact:true}).click();
  const guideButton = phone.getByRole('button',{name:/Show Jun Vale/});
  await guideButton.waitFor();
  await phone.locator('.phone-events summary').click();
  await phone.getByRole('button',{name:'Show Cloud Garden Wedding on the map'}).click();
  assert.match(await page.locator('.atlas-selection').innerText(), /Cloud Garden Wedding · Events/);
  await street();
  await launcher.click();
  await guideButton.click();
  assert.match(await page.locator('.atlas-selection').innerText(), /Jun Vale · Lights for the Crossing · Quests/);
  await street();
  await page.locator('#hud [data-menu=billboards]').click();
  assert.equal(await page.locator('.ad-placement').count(),7);
  await page.locator('.ad-placement').filter({hasText:'Showcase Terrace'}).getByRole('button',{name:/Locate/}).click();
  assert.match(await page.locator('.atlas-selection').innerText(),/Showcase Terrace billboard/);
  await street();
  await page.locator('#hud [data-menu=pause]').click();
  await page.locator('#menu-nav [data-menu=settings]').click();
  assert.deepEqual(await page.locator('#menu-nav button').allTextContents(), ['Controls','Settings']);
  await page.getByRole('combobox',{name:'Graphics quality'}).selectOption('high');
  await street();
  await launcher.click();
  await page.setViewportSize({width:390,height:844});
  await guideButton.waitFor();
  await phone.locator('[data-phone-panel="quests"]').evaluate(el => { el.scrollTop = 0; });
  await page.screenshot({path:path.join(evidence,'phone-journal.png'), timeout:60_000});
  await phone.getByRole('button',{name:'Close phone'}).click();
  await page.setViewportSize({width:1100,height:700});
  await page.screenshot({path:path.join(evidence,'coastal-street.png'), timeout:60_000});
  assert.equal(assets.size, 5);
  assert.deepEqual(errors, []);
  console.log('Journal, wedding, upper billboard, settings, five model assets and browser errors checked.');
} catch (error) {
  if (page) await page.screenshot({path:path.join(evidence,'diagnostic.png'),timeout:10_000}).catch(()=>{});
  throw error;
} finally {
  if (peer?.readyState === WebSocket.OPEN) {
    const closed = once(peer, 'close');
    peer.close(1000, 'Finished local phone check');
    await Promise.race([closed, sleep(2000)]);
  }
  if (page && !page.isClosed()) await page.goto('about:blank').catch(() => {});
  await browser?.close();
  for (let retry = 0; retry < 20; retry++) {
    if ((await (await fetch(worker.base + '/api/status')).json()).players === 0) break;
    await sleep(100);
  }
  await worker.close();
}
