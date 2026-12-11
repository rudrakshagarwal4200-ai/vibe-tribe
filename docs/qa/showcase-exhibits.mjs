// After npm run build:
// node --import tsx docs/qa/showcase-exhibits.mjs --playwright <prefix> [--chrome <executable>]
// Optional: --rooms vital,yiplabs --hands-on --output <directory>. The prefix contains node_modules/playwright-core.
// Visits run on a fresh loopback Worker only; no account or persistent world is imported.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Game } from '../../server/game.ts';
import { EYE_HEIGHT } from '../../shared/catalog.ts';
import { DAYLIGHT_MS } from '../../shared/district-clock.ts';
import { BRAND_ROOMS } from '../../shared/showcase.ts';
import { SHOWCASE_EXHIBITS } from '../../shared/showcase-exhibits.ts';
import { studioPlacement } from '../../shared/vibe-studio.ts';
import { startLocalWorker } from '../../scripts/worker-local.ts';

const { values: opt } = parseArgs({
  options: {
    ...Object.fromEntries(
      ['playwright', 'chrome', 'rooms', 'output'].map((key) => [key, { type: 'string' }]),
    ),
    'hands-on': { type: 'boolean' },
  },
});
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const requireSdk = createRequire(
  path.join(path.resolve(opt.playwright ?? process.env.VIBE_QA_PLAYWRIGHT ?? '.'), 'package.json'),
);
const { chromium } = requireSdk('playwright-core');
const order = [
  'vital',
  'yiplabs',
  ...BRAND_ROOMS.map((room) => room.id).filter((id) => !['vital', 'yiplabs'].includes(id)),
];
const rooms = (opt.rooms?.split(',') ?? order).map((id) => {
  const room = BRAND_ROOMS.find((r) => r.id === id);
  assert.ok(room, 'Unknown pavilion: ' + id);
  return room;
});
const run = new Date().toISOString().replace(/[:.]/g, '-');
const out = path.resolve(opt.output ?? path.join(root, 'test-results', 'showcase-exhibits', run));
const viewport = { width: 1200, height: 800 };
const report = { run, viewport, rooms: {}, errors: [], external: [], failedAssets: [], screenshots: [] };
const hash = (data) => createHash('sha256').update(data).digest('hex');
const guest = new Map();
const world = new Game({ vibeTribe: true });
world.districtClock = { dawn: Date.now() - DAYLIGHT_MS * 0.5 };
for (const room of rooms) {
  const { player, token } = world.join('Exhibit Visitor');
  // The only seeded position is outside this guest's assigned doorway. After reconnecting,
  // WASD, mouse-look and E use the production client, authoritative movement and collisions.
  Object.assign(player, {
    x: room.x,
    y: room.y + 0.05,
    z: room.z + room.front * (room.depth / 2 + 0.9),
    yaw: room.front === 1 ? 0 : Math.PI,
    pitch: 0,
  });
  world.disconnect(player.id);
  guest.set(room.id, { token, id: player.id });
}
process.chdir(root);
await mkdir(out, { recursive: true });
const compact = (n) => Math.round(n * 1000) / 1000;
const angle = (n) => Math.atan2(Math.sin(n), Math.cos(n));
async function until(fn, label, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await sleep(65);
  }
  throw new Error('Timed out: ' + label);
}
let browser, worker, page, context, assets;
async function capture(name) {
  await page.screenshot({ path: path.join(out, name), type: 'jpeg', quality: 90, timeout: 40_000 });
  report.screenshots.push(name);
}
async function visit(room) {
  const samples = SHOWCASE_EXHIBITS[room.id].states;
  const { token, id } = guest.get(room.id);
  const origin = worker.base;
  const visit = (report.rooms[room.id] = { orientation: room.front, changes: [] });
  let position,
    latestInput,
    snapshots = 0;
  const appResults = [];
  context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    storageState: {
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [
            { name: 'vibe-tribe-token', value: token },
            { name: 'vibe-tribe-camera-view', value: 'first' },
          ],
        },
      ],
    },
  });
  await context.route(
    (url) => ['https:', 'http:'].includes(url.protocol) && url.origin !== origin,
    (route) => {
      report.external.push(new URL(route.request().url()).origin);
      return route.abort();
    },
  );
  page = await context.newPage();
  if (opt['hands-on'] && ['vital', 'yiplabs'].includes(room.id)) {
    // Observe only the few expected demonstration labels being painted into an actual 3D wall texture.
    // This does not choose a room, drive a control, alter a frame or record unrelated player text.
    await page.addInitScript(
      (allow) => {
        const drawn = (window.exhibitQaPaint = []);
        const permitted = new Set(allow),
          paint = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
          if (this.canvas.width === 768 && this.canvas.height === 352 && permitted.has(text))
            drawn.push(text);
          return paint.call(this, text, ...args);
        };
      },
      [
        '4 sets × 8 · 32 reps',
        '3 glasses · 750 mL',
        '15:30 · Fruit and yogurt',
        '18:30 · Lentil soup',
        'Country sourdough',
        'Seeded rye',
        'Oat tin loaf',
        'Meadow bunch',
        'Tulip wrap',
        'Garden posy',
        'Sea-glaze mug',
        'Sand espresso cup',
        'Studio tumbler',
      ],
    );
  }
  page.on('pageerror', (err) => report.errors.push(room.id + ': ' + err.message));
  page.on('response', (res) => {
    if (res.url().startsWith(origin + '/') && res.status() >= 400)
      report.failedAssets.push({ room: room.id, path: new URL(res.url()).pathname, status: res.status() });
  });
  page.on('websocket', (ws) => {
    if (ws.url() !== origin.replace('http:', 'ws:') + '/ws') return;
    ws.on('framesent', ({ payload }) => {
      const m = JSON.parse(payload.toString());
      if (m.type === 'input') latestInput = m.input;
    });
    ws.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload.toString());
      if (m.type === 'studio-result' && m.action === 'run-app')
        appResults.push({ ok: m.ok, house: m.house, app: m.app, message: m.message });
      if (m.type !== 'state' && m.type !== 'delta') return;
      const p = m.players?.find((v) => v.id === id);
      if (p) {
        position = { ...position, ...p };
        snapshots++;
      }
    });
  });
  await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 75_000 });
  const bundle = await page.locator('script[type=module][src]').first().getAttribute('src');
  assert.equal(bundle, report.bundle);
  await page.getByRole('button', { name: 'Guest', exact: true }).click();
  await page.locator('#player-name').fill('Exhibit Visitor');
  await page.getByRole('button', { name: /Enter as guest/ }).click();
  await until(() => position, room.id + ' guest reconnect', 60_000);
  assert.ok(
    Math.abs(position.x - room.x) < 1 && Math.abs(position.y - room.y) < 1,
    'Guest must resume at its doorway',
  );
  const skip = page.getByRole('button', { name: 'Skip tutorial', exact: true });
  const enter = page.getByRole('button', { name: /Enter district/ }).first();
  await until(async () => (await skip.isVisible()) || (await enter.isVisible()), 'guest welcome');
  if (await skip.isVisible()) await skip.click();
  else await enter.click();
  await page.waitForFunction(
    () =>
      document.body.classList.contains('playing') &&
      !document.body.classList.contains('arriving') &&
      document.querySelector('#overlay')?.hidden,
  );
  await until(() => position?.grounded && latestInput, 'ready to walk');
  // Lock once so controls are active, then use the game's supported right-drag mouse look.
  const canvas = page.locator('#viewport > canvas').first();
  if (!(await page.evaluate(() => Boolean(document.pointerLockElement))))
    await canvas.click({ position: { x: 550, y: 365 } });
  await page.evaluate(() => {
    if (document.pointerLockElement) document.exitPointerLock();
  });
  await page.waitForFunction(() => !document.pointerLockElement);
  const hud = page.locator('#target');
  const hudText = async () => ((await hud.isVisible()) ? await hud.innerText() : '');
  const expectClear = async (where) => {
    // Include the removed target so a room-wide fallback cannot quietly return.
    const bad = (t) => /project details/i.test(t) || samples.some((s) => t.includes(s.title));
    assert.ok(!bad(await hudText()), room.id + ': exhibit prompt at ' + where + ' — ' + (await hudText()));
  };
  const walk = async (axis, dest) => {
    let key;
    const crossing = Math.sign(dest - position[axis]);
    const start = Date.now();
    try {
      await until(
        async () => {
          const delta = dest - position[axis];
          if (Math.abs(delta) < 0.36 || Math.sign(delta) !== crossing) return true;
          const next =
            axis === 'z'
              ? -Math.cos(position.yaw) * delta > 0
                ? 'w'
                : 's'
              : Math.cos(position.yaw) * delta > 0
                ? 'd'
                : 'a';
          if (key !== next) {
            if (key) await page.keyboard.up(key);
            await page.keyboard.down(next);
            key = next;
          }
          return false;
        },
        'walking inside ' + room.name + ' to ' + axis + '=' + compact(dest),
        30_000,
      );
    } finally {
      if (key) await page.keyboard.up(key);
    }
    await until(() => Math.abs(position['v' + axis] ?? 0) < 0.2, 'guest stops walking');
    assert.ok(
      Math.abs(position[axis] - dest) < 0.95,
      'Guest did not settle near target (' + compact(position[axis]) + ', wanted ' + compact(dest) + ')',
    );
    return Date.now() - start;
  };
  const goZ = (z) => walk('z', z);
  const face = async (yaw, pitch) => {
    // Every camera change is a mouse gesture. Verify the resulting view from normal game input packets.
    for (let i = 0; i < 14; i++) {
      const dyaw = angle(yaw - latestInput.yaw),
        dpitch = pitch - latestInput.pitch;
      if (Math.abs(dyaw) < 0.025 && Math.abs(dpitch) < 0.025) return;
      const dx = Math.round(Math.max(-330, Math.min(330, -dyaw / 0.002)));
      const dy = Math.round(Math.max(-175, Math.min(175, -dpitch / 0.002)));
      const start = latestInput.seq;
      await page.mouse.move(594, 370);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(594 + dx, 370 + dy, { steps: 3 });
      await page.mouse.up({ button: 'right' });
      await until(() => latestInput.seq >= start + 3, 'camera input reaches server');
    }
    assert.ok(
      false,
      'Mouse look did not reach yaw/pitch: ' +
        JSON.stringify([latestInput.yaw, latestInput.pitch, yaw, pitch]),
    );
  };
  const floor = room.y,
    doorZ = room.z + room.front * (room.depth / 2 + 0.9);
  const rearZ = room.z - room.front * (room.depth / 2 - 0.44);
  const yaw = room.front === 1 ? 0 : Math.PI;
  const pitchAtBoard = () =>
    Math.atan2(floor + 2.15 - (position.y + EYE_HEIGHT), Math.abs(position.z - rearZ));
  const waitFrames = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))),
        ),
    );
  await waitFrames();
  await expectClear('outside door');
  if (opt['hands-on'] && ['vital', 'yiplabs'].includes(room.id)) {
    await goZ(rearZ + room.front * 8.6);
    await face(yaw, 0.04);
    // Let the guest's ordinary chat retention notice finish before the wide room photograph.
    await page.locator('#notices .notice').first().waitFor({ state: 'hidden', timeout: 10_000 });
    await waitFrames();
    await capture(room.id + '-overview.jpg');
  }
  await goZ(rearZ + room.front * 6.05);
  await face(yaw, 0.055);
  await waitFrames();
  await expectClear('wide interior view');
  await capture(room.id + '-room.jpg');
  await goZ(rearZ + room.front * 3.5);
  await face(yaw, pitchAtBoard());
  const expectState = async (index) => {
    const sample = samples[index],
      next = samples[(index + 1) % 3];
    await page.waitForFunction(
      ({ title, next }) => {
        const hud = document.querySelector('#target');
        return (
          hud &&
          !hud.hidden &&
          document.querySelector('#target-title')?.textContent === title &&
          document.querySelector('#target-hint')?.textContent.includes(next) &&
          document.querySelector('#overlay')?.hidden
        );
      },
      { title: sample.title, next: next.label },
      { timeout: 15_000 },
    );
    assert.match(await hud.innerText(), /\bE\b/);
    assert.equal(page.url(), origin + '/');
    assert.equal(context.pages().length, 1);
  };
  await expectState(0);
  // This crop sits above the reticle and HUD. Together with the expected new title this verifies
  // a change to the physical board, rather than only a change to the interaction prompt.
  const boardCrop = { x: 480, y: 319, width: 240, height: 62 };
  const snapshotsOfBoard = [];
  for (let step = 0; step < 3; step++) {
    await waitFrames();
    const pixels = await page.screenshot({ clip: boardCrop, type: 'png' });
    snapshotsOfBoard.push(hash(pixels));
    await page.keyboard.press('e');
    const i = (step + 1) % 3;
    await expectState(i);
    visit.changes.push(samples[i].title);
    if (step === 0 && ['vital', 'yiplabs'].includes(room.id)) await capture(room.id + '-using-exhibit.jpg');
  }
  assert.equal(new Set(snapshotsOfBoard).size, 3, 'In-world board must change for every sample');
  visit.boardCrops = snapshotsOfBoard;
  const clickReticle = async () => {
    await page.mouse.click(viewport.width / 2, viewport.height / 2);
    await waitFrames();
    await page.evaluate(() => {
      if (document.pointerLockElement) document.exitPointerLock();
    });
    await page.waitForFunction(() => !document.pointerLockElement);
  };
  if (room.id === 'vital') {
    await clickReticle();
    await expectState(1);
    await page.keyboard.press('e');
    await expectState(2);
    await page.keyboard.press('e');
    await expectState(0);
    visit.clickedBoard = true;
  }
  if (opt['hands-on'] && ['vital', 'yiplabs'].includes(room.id)) {
    const width = Math.min(5.7, room.width * 0.57),
      height = (width * 352) / 768;
    const lookAtPart = async (u, v) => {
      const dx = room.x + room.front * (u - 0.5) * width - position.x,
        dz = room.z + room.front * (-room.depth / 2 + 0.46) - position.z;
      await face(
        Math.atan2(-dx, -dz),
        Math.atan2(room.y + 2.18 + (0.5 - v) * height - position.y - EYE_HEIGHT, Math.hypot(dx, dz)),
      );
      await waitFrames();
    };
    const hintStarts = (verb) =>
      page.waitForFunction(
        (v) =>
          !document.querySelector('#target')?.hidden &&
          document.querySelector('#target-hint').textContent.startsWith(v),
        verb,
        { timeout: 10_000 },
      );
    const tab = async (i) => {
      await lookAtPart((i + 0.5) / 3, 0.925);
      await hintStarts('Click · ' + samples[i].label);
      await clickReticle();
      await expectState(i);
    };
    const exercise = async (click, action, labels) => {
      await lookAtPart(click ? 0.775 : 0.36, 0.51);
      if (click) await hintStarts('Click · ' + action);
      else
        await page.waitForFunction(
          (v) => document.querySelector('#target-hint')?.textContent.includes('Shift+E · ' + v),
          action,
        );
      await page.evaluate(() => {
        window.exhibitQaPaint.length = 0;
      });
      if (click) await clickReticle();
      else await page.keyboard.press('Shift+e');
      await page.waitForFunction(
        (labels) => labels.every((label) => window.exhibitQaPaint.includes(label)),
        labels,
        { timeout: 10_000 },
      );
      assert.equal(context.pages().length, 1);
      assert.equal(page.url(), origin + '/');
      visit.actions.push({ control: click ? 'Click illustration' : 'Shift+E', action, painted: labels });
    };
    visit.actions = [];
    // Deliberately choose the third tab from the first so accidental "next" clicks cannot pass.
    if (room.id === 'vital') {
      await tab(2);
      await exercise(true, 'Log a snack', ['15:30 · Fruit and yogurt']);
      await exercise(false, 'Log dinner', ['18:30 · Lentil soup']);
      await tab(0);
      await exercise(false, 'Log a set of 8', ['4 sets × 8 · 32 reps']);
      await tab(1);
      await exercise(true, 'Log 250 mL', ['3 glasses · 750 mL']);
    } else {
      await tab(2);
      await exercise(true, 'View collection', ['Sea-glaze mug', 'Sand espresso cup', 'Studio tumbler']);
      await hintStarts('Click · Back to storefront');
      await clickReticle();
      await hintStarts('Click · View collection');
      await tab(0);
      await exercise(false, 'Open bake list', ['Country sourdough', 'Seeded rye', 'Oat tin loaf']);
      await tab(1);
      await exercise(true, 'Browse bouquets', ['Meadow bunch', 'Tulip wrap', 'Garden posy']);
    }
    await face(yaw, pitchAtBoard());
    await waitFrames();
    await capture(room.id + '-hands-on.jpg');
    await tab(0);
    await face(yaw, pitchAtBoard());
    await expectState(0);
    await page.keyboard.press('b');
    await waitFrames();
    await expectState(0);
    await page.keyboard.press('e');
    await expectState(1);
    await page.keyboard.press('b');
    await waitFrames();
    await expectState(1);
    await page.keyboard.press('e');
    await expectState(2);
    await page.keyboard.press('e');
    await expectState(0);
    visit.thirdPerson = 'Reticle targeted the wall and E advanced the sample in the over-the-shoulder view';
  }
  await face(yaw + 1.44, 0);
  await waitFrames();
  await expectClear('looking at a side wall');
  await face(yaw, pitchAtBoard());
  await expectState(0);
  if (room.id === 'yiplabs') {
    const stand = studioPlacement(room.id, 'right-wall');
    await goZ(stand.z);
    const nx = Math.sin(stand.rotation),
      nz = Math.cos(stand.rotation);
    await walk('x', stand.x + nx * 2.3);
    const dx = stand.x + nx * 0.245 - position.x,
      dz = stand.z + nz * 0.245 - position.z;
    await face(
      Math.atan2(-dx, -dz),
      Math.atan2(stand.y + 1.17 - position.y - EYE_HEIGHT, Math.hypot(dx, dz)),
    );
    await page.waitForFunction(
      () =>
        !document.querySelector('#target')?.hidden &&
        document.querySelector('#target-title')?.textContent === 'Client review',
    );
    assert.equal(appResults.length, 0, 'Looking must not cast a vote');
    for (const [i, key] of ['e', 'Shift+e'].entries()) {
      if (i) await sleep(400); // The server coalesces repeated interaction inputs.
      await page.keyboard.press(key);
      await until(() => appResults.length > i, 'YipLabs terminal ack');
      const response = appResults[i];
      assert.ok(response.ok, response.message);
      assert.equal(response.house, room.id);
      assert.equal(response.app?.selected, i);
      assert.deepEqual(response.app?.votes, i === 0 ? [1, 0] : [0, 1]);
    }
    visit.terminal = 'E voted for Storefront; Shift+E changed the same vote to Editorial site';
    await face(yaw, 0);
    await walk('x', room.x);
  }
  // Control release is sampled on the next server tick. The exit condition is crossing the
  // threshold: a busy renderer may already be several steps outside by the next snapshot.
  await page.keyboard.down('s');
  try {
    await until(() => (position.z - doorZ) * room.front >= -0.2, 'stepping outside ' + room.name, 30_000);
  } finally {
    await page.keyboard.up('s');
  }
  await waitFrames();
  await expectClear('return to the door');
  visit.flags = { arrivalClear: true, awayClear: true, exitClear: true, cycleWraps: true };
  visit.snapshots = snapshots;
  await context.close();
  context = undefined;
  page = undefined;
  console.log(room.name + ': walked in, cycled all three board views, looked away and walked out.');
}
try {
  assets = await mkdtemp(path.join(tmpdir(), 'vibe-exhibit-assets-'));
  await cp(path.join(root, 'dist'), assets, { recursive: true });
  const html = await readFile(path.join(assets, 'index.html'), 'utf8');
  console.log('Snapshotted ' + (html.match(/src="(\/assets\/main-[\w-]+\.js)"/)?.[1] ?? 'client assets'));
  const adminKey = randomBytes(32).toString('hex');
  worker = await startLocalWorker({
    assetDirectory: assets,
    vars: { ADMIN_TOKEN: adminKey, VIBE_TRIBE: '1' },
  });
  assert.equal(new URL(worker.base).hostname, '127.0.0.1');
  const imported = await fetch(worker.base + '/api/admin/world', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + adminKey },
    body: JSON.stringify(world.exportWorld()),
  });
  assert.ok(imported.ok, 'Could not seed disposable exhibit guest positions: ' + imported.status);
  const entry = html.match(/src="(\/assets\/main-[\w-]+\.js)"/)?.[1];
  assert.ok(entry, 'Build the game first.');
  const response = await fetch(worker.base + entry);
  assert.equal(response.status, 200);
  assert.equal(
    hash(Buffer.from(await response.arrayBuffer())),
    hash(await readFile(path.join(assets, entry.slice(1)))),
  );
  report.bundle = entry;
  const executablePath = opt.chrome ?? process.env.CHROME_PATH;
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    headless: true,
    args: [
      '--enable-webgl',
      '--enable-unsafe-swiftshader',
      '--disable-background-networking',
      '--no-first-run',
    ],
  });
  for (const room of rooms) await visit(room);
  assert.deepEqual(report.errors, [], 'Browser exceptions');
  assert.deepEqual(report.external, [], 'Exhibit attempted external navigation or fetch');
  assert.deepEqual(report.failedAssets, [], 'Failed local requests');
  report.passed = true;
} catch (err) {
  report.passed = false;
  report.failure = String(err?.message ?? err);
  if (page) {
    report.visibleTarget = await page
      .locator('#target')
      .innerText()
      .catch(() => '');
    await capture('failure.jpg').catch(() => {});
  }
  console.error(report.failure);
  process.exitCode = 1;
} finally {
  await writeFile(path.join(out, 'results.json'), JSON.stringify(report, null, 2) + '\n');
  try {
    await browser?.close();
  } finally {
    await worker?.close();
    if (
      assets &&
      path.dirname(path.resolve(assets)) === path.resolve(tmpdir()) &&
      path.basename(assets).startsWith('vibe-exhibit-assets-')
    )
      await rm(assets, { recursive: true, force: true });
  }
  console.log('Exhibit evidence: ' + out);
}
