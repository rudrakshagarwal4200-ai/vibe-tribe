// From the release checkout after npm run build:
// node --import tsx docs/qa/district-browser.mjs --playwright <prefix> [--chrome <executable>] [--output <directory>]
// <prefix> holds a local node_modules/playwright-core (validated: 1.65.2). CHROME_PATH is also supported.
// Defaults to a fresh local Worker, Chrome profile and evidence directory. --house-only skips the GPU sample and map audit.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { startLocalWorker } from '../../scripts/worker-local.ts';
import { HOUSES } from '../../shared/map.ts';

const { values: args } = parseArgs({ options: {
  playwright: { type: 'string' }, chrome: { type: 'string' }, output: { type: 'string' },
  width: { type: 'string' }, height: { type: 'string' }, 'sample-ms': { type: 'string' },
  'house-only': { type: 'boolean' }, 'no-timing': { type: 'boolean' },
} });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sdkPrefix = path.resolve(args.playwright ?? process.env.VIBE_QA_PLAYWRIGHT ?? '.');
const { chromium } = createRequire(path.join(sdkPrefix, 'package.json'))('playwright-core');
const run = new Date().toISOString().replace(/[:.]/g, '-');
const evidence = path.resolve(args.output ?? path.join(root, 'test-results', 'district-browser', run));
function integer(value, fallback, min, max) {
  const n = Number(value ?? fallback);
  assert.ok(Number.isInteger(n) && n >= min && n <= max, 'Expected an integer between ' + min + ' and ' + max);
  return n;
}
const desktop = { width: integer(args.width, 960, 320, 3840), height: integer(args.height, 640, 400, 2160) };
const sampleMs = integer(args['sample-ms'], 5000, 1500, 60000);
const chromeOverride = args.chrome ?? process.env.CHROME_PATH;
async function findChrome() {
  const candidates = chromeOverride ? [path.resolve(chromeOverride)] : [
    ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
      .filter(Boolean).map((dir) => path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath(),
  ];
  for (const file of candidates) { try { await access(file); return file; } catch {} }
  throw new Error('No local Chrome executable found; pass --chrome <path> or set CHROME_PATH.');
}
const chromeExe = await findChrome();
process.chdir(root);
await mkdir(evidence, { recursive: true });
const report = { run, mode: args['house-only'] ? 'house-only' : 'full', viewport: desktop, responsiveHud: {},
  errors: [], failedRequests: [], blockedExternal: [], issues: [], screenshots: [] };
let app, chrome, chromeProfile, browser, page, position, residentId, packets = 0, worldUpdates = 0;
let providerCalls = 0;
const occupied = new Map();
const round = (n) => Math.round(n * 100) / 100;
const pose = () => position && Object.fromEntries(['x','y','z','yaw','seq','grounded','crouch']
  .map((k) => [k, typeof position[k] === 'number' ? round(position[k]) : position[k]]));
const distance = (a, b) => round(Math.hypot(a.x - b.x, a.z - b.z));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function until(check, label, timeout = 35000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await sleep(100); }
  throw new Error('Timed out: ' + label);
}
async function verifyAssets(base) {
  const html = await readFile(path.join(root, 'dist/index.html'), 'utf8');
  const response = await fetch(base, { redirect: 'error' });
  assert.equal(response.status, 200);
  const assets = (text) => Array.from(text.matchAll(/(?:src|href)="(\/assets\/[\w.-]+\.(?:js|css))"/g), (m) => m[1]);
  const files = assets(html);
  assert.ok(files.some((file) => /^\/assets\/main-[\w-]+\.js$/.test(file)), 'Build dist first');
  assert.deepEqual(assets(await response.text()), files, 'Local Worker index points to different assets than dist');
  return Promise.all(files.map(async (file) => {
    const [local, res] = await Promise.all([readFile(path.join(root, 'dist', file.slice(1))), fetch(new URL(file, base), { redirect: 'error' })]);
    assert.equal(res.status, 200, file);
    const digest = sha(local);
    assert.equal(sha(Buffer.from(await res.arrayBuffer())), digest, 'Served file differs from dist: ' + file);
    return { file, sha256: digest };
  }));
}
async function screenshot(file) {
  await page.screenshot({ path: path.join(evidence, file), timeout: 45000, animations: 'disabled', mask: [page.locator('input[type=password]')] });
  report.screenshots.push(file);
}
async function resize({ width, height }) {
  await page.setViewportSize({ width, height });
  // CSS in the compositor and the render buffer can catch up in different frames.
  await page.waitForFunction(({ width, height }) => {
    const canvas = document.querySelector('#viewport > canvas');
    if (!canvas) return false;
    const rect = canvas.getBoundingClientRect();
    return innerWidth === width && innerHeight === height && Math.abs(rect.width-width) < 1.1
      && Math.abs(rect.height-height) < 1.1 && canvas.width > 0 && canvas.height > 0
      && Math.abs(canvas.width * height - canvas.height * width) <= 2 * Math.max(width, height);
  }, { width, height }, { timeout: 20000 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}
async function focusWorldIfNeeded() {
  const target = await page.locator('#viewport > canvas').first().evaluate((canvas) => {
    if (document.pointerLockElement === canvas) return 'locked';
    if (document.activeElement === canvas) return 'focused';
    const r = canvas.getBoundingClientRect();
    for (const [fx,fy] of [[.5,.5],[.57,.56],[.44,.53],[.67,.60],[.36,.60]]) {
      const x = Math.floor(r.x+r.width*fx), y = Math.floor(r.y+r.height*fy);
      if (document.elementFromPoint(x,y) === canvas) return { x,y };
    }
    throw new Error('No exposed world canvas point; check the visible overlay or HUD.');
  });
  if (typeof target === 'object') await page.mouse.click(target.x, target.y);
}
async function traverse(keys, ms) {
  const before = pose();
  for (const k of keys) await page.keyboard.down(k);
  try { await sleep(ms); } finally { for (const k of [...keys].reverse()) await page.keyboard.up(k); }
  await sleep(260);
  const after = pose();
  return { before, after, metres: distance(before, after) };
}
async function tabTo(locator, name) {
  await locator.waitFor({ state: 'visible' });
  for (let i=0; i<85; i++) {
    if (await locator.evaluate((el) => document.activeElement === el)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Could not reach ' + name + ' using Tab');
}

async function frameSample() {
  return page.evaluate(async (duration) => {
    const canvas = document.querySelector('#viewport > canvas');
    const gl = canvas.getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const shape = () => ({
      viewport: [innerWidth,innerHeight], css: [canvas.clientWidth,canvas.clientHeight],
      canvas: [canvas.width,canvas.height], drawingBuffer: [gl?.drawingBufferWidth,gl?.drawingBufferHeight],
      devicePixelRatio, display: document.visibilityState,
    });
    const start = shape(), deltas = [];
    const elapsedMs = await new Promise((resolve, reject) => {
      let previous, first;
      const timer = setTimeout(() => reject(new Error('Frame sample did not finish')), duration+20000);
      const tick = (now) => {
        first ??= now;
        if (previous !== undefined) deltas.push(now-previous);
        previous = now;
        if (now-first >= duration) { clearTimeout(timer); resolve(now-first); }
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    if (deltas.length < 5) throw new Error('Fewer than five frames in ' + Math.round(elapsedMs) + 'ms');
    const sorted = [...deltas].sort((a,b) => a-b);
    const rounded = (n) => Number(n.toFixed(2));
    const quantile = (p) => rounded(sorted[Math.ceil(p*sorted.length)-1]);
    return {
      renderer: gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'unavailable',
      start, end: shape(), sampleMs: rounded(elapsedMs), frames: deltas.length,
      meanFps: rounded(deltas.length*1000/elapsedMs), medianMs: quantile(.5), p95Ms: quantile(.95), maxMs: quantile(1),
    };
  }, sampleMs);
}
async function measureHud() {
  return page.evaluate(() => {
    // Inspect painted children individually: an empty area of a wide flex/grid wrapper is not a collision.
    const selectors = ['.minimap-wrap','.hud-top .district-label','#meme-wallet','.district-top-actions > button',
      '#admin-hud button','.district-top-actions .server-chip','#voice-hud-mic','#phone-launcher','.quick-keys button'];
    const controls = [];
    const rect = (r) => [r.x,r.y,r.width,r.height].map((v) => Math.round(v*10)/10);
    for (const selector of selectors) for (const el of document.querySelectorAll(selector)) {
      const r = el.getBoundingClientRect();
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || r.width < 1 || r.height < 1) continue;
      const name = el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g,' ') || el.id || selector;
      controls.push({ selector, name, box: rect(r), action: el.tagName === 'BUTTON' });
    }
    const issues = [];
    for (let i=0; i<controls.length; i++) {
      const a = controls[i], [x,y,w,h] = a.box;
      if (x < -1 || y < -1 || x+w > innerWidth+1 || y+h > innerHeight+1)
        issues.push({ kind: 'outside viewport', control: a.name, selector: a.selector, box: a.box });
      for (const b of controls.slice(i+1)) {
        if (!a.action && !b.action) continue;
        const [xx,yy,ww,hh] = b.box;
        const dx = Math.min(x+w,xx+ww)-Math.max(x,xx), dy = Math.min(y+h,yy+hh)-Math.max(y,yy);
        if (dx>1 && dy>1) issues.push({ kind: 'overlap', controls: [a.name,b.name], selectors: [a.selector,b.selector],
          pixels: [Math.round(dx*10)/10, Math.round(dy*10)/10] });
      }
    }
    return { viewport: [innerWidth,innerHeight], controls, issues };
  });
}
async function checkHouse() {
  const house = ['apartment-b','apartment-a'].map((id) => HOUSES.find((h) => h.id === id)).find((h) => h && !occupied.get(h.id));
  assert.ok(house, 'No unclaimed fixture house near Union Square');
  const ring = house.entrance, overlay = page.locator('#overlay[data-page="house"]');
  const route = [];
  let focusedAfterStall = false;
  const go = async (x,z,stopAtRing = false) => {
    const begin = pose();
    let held, last = pose(), changed = Date.now();
    try {
      await until(async () => {
        if (stopAtRing && await overlay.isVisible()) return true;
        const dx=x-position.x, dz=z-position.z;
        if (Math.hypot(dx,dz) < .75) return true;
        if (distance(last, position) > .15) { last=pose(); changed=Date.now(); }
        if (!focusedAfterStall && Date.now()-changed>1300) {
          focusedAfterStall = true;
          if (held) { await page.keyboard.up(held); held=undefined; }
          await focusWorldIfNeeded(); // A locked or already-focused canvas is never clicked.
        }
        const co=Math.cos(position.yaw), si=Math.sin(position.yaw);
        const right=co*dx-si*dz, forward=-si*dx-co*dz;
        const next=Math.abs(right)>Math.abs(forward) ? (right>0?'d':'a') : (forward>0?'w':'s');
        if (next !== held) {
          if (held) await page.keyboard.up(held);
          await page.keyboard.down(next);
          held=next;
        }
        return false;
      }, 'walking to ('+round(x)+', '+round(z)+')', 50000);
    } finally { if (held) await page.keyboard.up(held); }
    route.push({ target: [round(x),round(z)], from: begin, to: pose() });
  };
  report.house = { house: house.id, route };
  await go(5.8,position.z);
  await go(5.8,26);
  await go(Math.sign(ring.x)*5.8,26);
  await go(Math.sign(ring.x)*5.8,ring.z);
  await go(ring.x,ring.z,true);
  const claim=overlay.locator('[data-action="claim-house"][data-target="'+house.id+'"]');
  await tabTo(claim,'claim house');
  await page.keyboard.press('Enter');
  const configure=overlay.getByRole('button',{name:'Configure room',exact:true});
  await until(() => occupied.get(house.id)===residentId,'server acknowledging the house claim');
  await configure.waitFor({state:'visible'});
  assert.ok(await configure.evaluate((el) => el===document.activeElement),'Ownership update lost focus instead of advancing from Occupy to Configure');
  await page.keyboard.press('Tab');
  assert.ok(await overlay.evaluate((el) => el.contains(document.activeElement)),'Tab after ownership update left the Residence dialog');
  await tabTo(configure,'Configure room');
  await screenshot('house-claimed.png');
  await page.keyboard.press('Enter');
  const provider=page.locator('#room-studio-chat input[name="key"]');
  const agentTab=page.getByRole('button',{name:'API & MCP',exact:true});
  const chatTab=page.getByRole('button',{name:'AI chat',exact:true});
  const endpoint=page.locator('#room-studio-agent .studio-copy:has([data-target="MCP server URL"]) input[readonly]');
  const focused = (field) => field.evaluate((el) => el===document.activeElement && !document.pointerLockElement);
  const settle = async () => {
    const before=worldUpdates;
    await until(() => worldUpdates>before,'live snapshot while Studio is open');
    await sleep(1300);
  };
  const clearField = async () => {
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a');
    await page.keyboard.press('Backspace');
  };
  // A real pointer click on the blank field must work even while snapshots redraw other controls.
  assert.equal(await provider.inputValue(),'');
  await provider.click();
  assert.ok(await focused(provider),'Clicking the blank provider input did not give it focus');
  const clickedText='local-click-wmask';
  await page.keyboard.type(clickedText,{delay:35});
  await settle();
  assert.equal(await provider.inputValue(),clickedText);
  assert.ok(await focused(provider),'Live update stole focus from the clicked input');
  await screenshot('studio-provider.png');
  await agentTab.click();
  await endpoint.click();
  await settle();
  assert.ok(await focused(endpoint),'Clicking the MCP URL did not retain focus');
  await chatTab.click();
  assert.equal(await provider.inputValue(),clickedText,'Changing connection tabs discarded unfinished input');
  // Repeat by keyboard from the chat tab; no click or forced locator focus can repair a lost keypress.
  await tabTo(provider,'provider input');
  await clearField();
  const marker='local-qa-only';
  await page.keyboard.type(marker,{delay:35});
  await settle();
  assert.equal(await provider.inputValue(),marker);
  assert.ok(await focused(provider),'Lost provider field focus');
  await clearField();
  assert.equal(await provider.inputValue(),'');
  // The form also contains many unrelated editor controls. Navigate back to the tab from the first field.
  for (let n=0; n<15 && !await agentTab.evaluate((el) => el===document.activeElement); n++)
    await page.keyboard.press('Shift+Tab');
  await tabTo(agentTab,'API & MCP tab');
  await page.keyboard.press('Enter');
  await tabTo(endpoint,'MCP server URL');
  assert.ok(await focused(endpoint));
  const url = new URL(await endpoint.inputValue());
  assert.equal(url.origin,app.base);
  assert.equal(url.pathname,'/api/studio/mcp');
  assert.equal(providerCalls,0,'The Studio input check must not submit an AI generation request');
  report.house.keyboard = { claim: true, ownerAcknowledged:true, focusMovedToConfigure:true, tabStayedInResidence:true,
    configure:true, providerRetainedText:true, mcpUrlFocused:true };
  report.house.pointer = { blankProviderClicked:true, textRetained:true, tabSwitchPreservedText:true, mcpUrlFocused:true };
  await screenshot('room-studio.png');
}

try {
  app = await startLocalWorker({ vars: { VIBE_TRIBE: '1' } });
  const origin = new URL(app.base);
  assert.equal(origin.protocol,'http:');
  assert.equal(origin.hostname,'127.0.0.1');
  report.assets = await verifyAssets(app.base);
  console.log('Verified ' + report.assets.length + ' local JS/CSS asset hashes.');
  chromeProfile = await mkdtemp(path.join(tmpdir(),'vibe-district-chrome-'));
  chrome = spawn(chromeExe, ['--headless=new','--disable-background-networking','--disable-component-update',
    '--disable-extensions','--disable-sync','--no-first-run','--no-default-browser-check',
    '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--window-size=1440,900',
    '--enable-webgl','--enable-unsafe-swiftshader','--user-data-dir='+chromeProfile,'about:blank'],
    { windowsHide:true, stdio:'ignore' });
  let spawnError, port;
  chrome.on('error',(e) => { spawnError=e; });
  await until(async () => {
    if (spawnError) throw spawnError;
    if (chrome.exitCode !== null || chrome.signalCode !== null) throw new Error('Chrome exited before opening its debug port');
    try { port=Number((await readFile(path.join(chromeProfile,'DevToolsActivePort'),'utf8')).split('\n')[0]); } catch {}
    return Number.isInteger(port) && port>0;
  },'local Chrome debug port',60000);
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:45000});
  report.chromeVersion=browser.version();
  const ctx=await browser.newContext({viewport:desktop,reducedMotion:'reduce',deviceScaleFactor:1,serviceWorkers:'block'});
  await ctx.route((url) => ['http:','https:'].includes(url.protocol) && url.origin !== origin.origin, (route) => {
    report.blockedExternal.push(new URL(route.request().url()).origin);
    return route.abort('blockedbyclient');
  });
  await ctx.routeWebSocket((url) => url.origin !== 'ws://'+origin.host, (ws) => {
    report.blockedExternal.push(new URL(ws.url()).origin);
    return ws.close({code:1000,reason:'Local check'});
  });
  page=await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror',(e) => report.errors.push(e.message));
  page.on('console',(msg) => { if (msg.type()==='error') report.errors.push(msg.text()); });
  page.on('response',(res) => {
    if (new URL(res.url()).origin===origin.origin && res.status()>=400)
      report.failedRequests.push({path:new URL(res.url()).pathname,status:res.status()});
  });
  page.on('websocket',(ws) => {
    const u=new URL(ws.url());
    if (u.origin!=='ws://'+origin.host || u.pathname!=='/ws') return;
    ws.on('framesent',({payload}) => {
      let m;
      try { m=JSON.parse(payload.toString()); } catch { return; }
      if (m.type==='studio' && ['generate','generate-part'].includes(m.action)) providerCalls++;
    });
    ws.on('framereceived',({payload}) => {
      let m;
      try { m=JSON.parse(payload.toString()); } catch { return; }
      if (m.type==='welcome') { residentId=m.id; report.guest=m.username===undefined && m.admin!==true; }
      if (m.type!=='state' && m.type!=='delta') return;
      worldUpdates++;
      for (const door of m.doors??[]) if ('owner' in door) occupied.set(door.id,door.owner);
      const self=m.players?.find((p) => p.id===residentId);
      if (self) { position={...position,...self}; packets++; }
    });
  });
  const response=await page.goto(app.base,{waitUntil:'domcontentloaded',timeout:85000});
  assert.equal(response.status(),200);
  assert.equal(new URL(page.url()).origin,origin.origin);
  const bundle=await page.locator('script[type="module"][src]').first().getAttribute('src');
  assert.ok(report.assets.some((asset) => asset.file===bundle),'Browser loaded a different module');
  await page.getByRole('button',{name:'Guest',exact:true}).click();
  await page.locator('#player-name').fill('QA District Walker');
  await page.getByRole('button',{name:/Enter as guest/}).click();
  await until(() => packets>0,'first authoritative resident snapshot',60000);
  assert.equal(report.guest,true);
  const skip=page.getByRole('button',{name:'Skip tutorial',exact:true});
  const enter=page.getByRole('button',{name:/Enter district/}).first();
  await until(async () => await skip.isVisible() || await enter.isVisible(),'tutorial or district entry');
  if (await skip.isVisible()) await skip.click(); else await enter.click();
  await page.locator('#viewport > canvas').first().waitFor({state:'visible'});
  await resize(desktop);
  await sleep(1000);
  report.spawn=pose();
  await screenshot('union-square.png');
  console.log('Joined fresh district as a guest.');
  if (!args['house-only']) {
    report.walk=await traverse(['d'],2000);
    if (report.walk.metres<1) { await focusWorldIfNeeded(); report.walk=await traverse(['d'],2000); }
    report.sprint=await traverse(['Shift','w'],2000);
    report.jumpTurn=await traverse(['Space','a','w'],800);
    assert.ok(report.walk.metres>1 && report.sprint.metres>1 && report.jumpTurn.metres>.5,'Movement missing from server snapshots');
    const atlas=page.locator('#overlay[data-page="map"] .atlas-viewport');
    await page.keyboard.press('m'); await atlas.waitFor({state:'visible'});
    assert.match(await page.locator('#overlay').innerText(),/Union District|Union Square/i);
    await screenshot('atlas.png');
    await page.keyboard.press('m'); await atlas.waitFor({state:'hidden'});
    // Release capture deliberately to exercise the real minimap button.
    await page.evaluate(() => { if (document.pointerLockElement) document.exitPointerLock(); });
    await page.waitForFunction(() => !document.pointerLockElement);
    await page.getByRole('button',{name:'Open district map (M)',exact:true}).click();
    await atlas.waitFor({state:'visible'});
    report.map={keyOpen:true,keyClose:true,minimapOpen:true};
    await page.keyboard.press('k');
    const back=page.getByRole('button',{name:'Return to district',exact:true});
    await back.waitFor({state:'visible'}); await page.keyboard.press('ArrowRight');
    await screenshot('drone-view.png');
    await page.keyboard.press('Escape'); await back.waitFor({state:'hidden'});
    report.drone=true;
    console.log('Walk, sprint, jump, map and drone passed.');
    if (!args['no-timing']) {
      await sleep(1500); report.frameTiming=await frameSample();
      console.log('Renderer and timing:',JSON.stringify(report.frameTiming));
    }
    for (const size of [desktop,{width:640,height:700},{width:390,height:700},{width:320,height:700}]) {
      await resize(size);
      const sample=await measureHud(), label=size.width+'x'+size.height;
      report.responsiveHud[label]=sample;
      for (const issue of sample.issues) report.issues.push({viewport:label,...issue});
      if (size.width===390 || size.width===320 || sample.issues.length) await screenshot('hud-'+label+'.png');
    }
    await resize(desktop);
  }
  await checkHouse();
  console.log('Claimed a home and verified Studio keyboard input and local MCP URL.');
  assert.deepEqual(report.blockedExternal,[],'Unexpected external requests (blocked)');
  assert.deepEqual(report.errors,[],'Browser console or page errors');
  assert.deepEqual(report.failedRequests,[],'Failed local HTTP requests');
  assert.deepEqual(report.issues,[],'HUD geometry: see per-control rectangles and screenshots');
  report.passed=true;
} catch (error) {
  report.passed=false;
  report.failure=String(error?.message??error).replace(/\x1b\[[\d;]*m/g,'').slice(0,3000);
  console.error(report.failure);
  if (page) {
    report.failureState=await page.evaluate(() => ({
      page:document.querySelector('#overlay')?.dataset.page, overlayHidden:document.querySelector('#overlay')?.hidden,
      focus:document.activeElement && { tag:document.activeElement.tagName, id:document.activeElement.id,
        name:document.activeElement.getAttribute('name') },
      locked:!!document.pointerLockElement, viewport:[innerWidth,innerHeight],
    })).catch(() => null);
    await screenshot('failure.png').catch(() => {});
  }
  process.exitCode=1;
} finally {
  report.packets=packets; report.worldUpdates=worldUpdates; report.providerCalls=providerCalls; report.lastPosition=pose();
  await writeFile(path.join(evidence,'results.json'),JSON.stringify(report,null,2)+'\n');
  console.log('Evidence: '+evidence);
  const cdp=await browser?.newBrowserCDPSession().catch(() => null);
  await cdp?.send('Browser.close').catch(() => {});
  await browser?.close().catch(() => {});
  if (chrome && chrome.exitCode===null && chrome.signalCode===null) {
    const closed=once(chrome,'exit',{signal:AbortSignal.timeout(8000)}).catch(() => {});
    chrome.kill(); await closed;
  }
  await app?.close();
  if (chromeProfile && path.dirname(path.resolve(chromeProfile))===path.resolve(tmpdir()) && path.basename(chromeProfile).startsWith('vibe-district-chrome-'))
    await rm(chromeProfile,{recursive:true,force:true,maxRetries:4,retryDelay:200});
}
