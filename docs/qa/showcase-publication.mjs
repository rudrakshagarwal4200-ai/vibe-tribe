// node --import tsx docs/qa/showcase-publication.mjs --playwright <local package prefix>
// Real Studio approval and public image HTTP handler, two independent Chromium
// scenes, a deliberately late PNG response, and a new disposable world.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { Game } from '../../server/game.ts';
import { studioImage } from '../../server/studio-image.ts';
import { startLocalWorker } from '../../scripts/worker-local.ts';
import { SHOWCASE_INTERIORS } from '../../shared/showcase-interiors.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({
  options: { playwright: { type: 'string' }, chrome: { type: 'string' }, output: { type: 'string' } },
});
const require = createRequire(path.join(path.resolve(values.playwright ?? '.'), 'package.json'));
const { chromium } = require('playwright-core');
process.chdir(root);
const house = 'yiplabs',
  profile = '/api/studio/profiles/' + house;
const scratch = await mkdtemp(path.join(tmpdir(), 'vibe-exhibit-publication-'));
const output = path.resolve(
  values.output ?? path.join(root, 'test-results', 'showcase-publication', String(Date.now())),
);
await mkdir(output, { recursive: true });

// A paint trace records only operations on the actual rear-wall texture.
// Its four corner checks sample the texture after compositing the decoded PNG.
const client = `
import * as T from 'three';
import { ShowcaseVisit } from './client/showcase-visit.ts';
import { StudioDecorScene } from './client/studio-decor.ts';
import { buildPavilion } from './client/pavilions.ts';
import { pavilionMaterials } from './client/pavilion-materials.ts';
import { BRAND_ROOMS } from './shared/showcase.ts';
const room=BRAND_ROOMS.find(r=>r.id==='yiplabs'),scene=new T.Scene(),show=new ShowcaseVisit(scene),decor=new StudioDecorScene(scene);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
document.body.appendChild(renderer.domElement);scene.background=new T.Color('#b7ced5');
scene.add(new T.HemisphereLight('#e0ecff','#a79570',2.55));const light=new T.DirectionalLight('#ffe1b0',3.15);light.position.set(-32,52,28);scene.add(light);
buildPavilion({add(g,m,p,r){const mesh=new T.Mesh(g,m);mesh.position.copy(p);mesh.rotation.copy(r);scene.add(mesh);}},room,BRAND_ROOMS.indexOf(room),pavilionMaterials());
const camera=new T.PerspectiveCamera(66,innerWidth/innerHeight,.05,24);
camera.position.set(room.x,room.y+1.66,room.z+room.front*.65);camera.lookAt(room.x,room.y+2.12,room.z+room.front*(-room.depth/2+.46));
const mesh=scene.getObjectByName('Showcase / yiplabs / exhibit face'),can=mesh.material.map.image,c=can.getContext('2d');
const loaded=new Set();
window.Image=new Proxy(window.Image,{construct(target,args){
  const im=Reflect.construct(target,args);im.addEventListener('load',()=>queueMicrotask(()=>loaded.add(im.currentSrc)));return im;
}});
const originalFill=c.fillRect.bind(c),originalText=c.fillText.bind(c),originalImage=c.drawImage.bind(c);
let text=[],image=null;
c.fillRect=(...a)=>{if(a[0]===0&&a[1]===0&&a[2]===can.width&&a[3]===can.height){text=[];image=null;}return originalFill(...a)};
c.fillText=(...a)=>{text.push(String(a[0]));return originalText(...a)};
c.drawImage=(im,...a)=>{originalImage(im,...a);if(im instanceof HTMLImageElement){
  const [x,y,w,h]=a,px=(u,v)=>Array.from(c.getImageData(Math.floor(x+u*w),Math.floor(y+v*h),1,1).data).slice(0,3);
  image={uri:im.currentSrc,source:[im.naturalWidth,im.naturalHeight],destination:[w,h],corners:[px(.07,.07),px(.93,.07),px(.07,.93),px(.93,.93)]};
}};
function read(){renderer.render(scene,camera);return {text,image,fixtures:scene.getObjectByName('showcase-exhibit-props:yiplabs').children.map(m=>m.visible),colliders:decor.colliders.length};}
window.roomQA={read,decoded(rev){return [...loaded].some(url=>url.endsWith(encodeURIComponent(rev)))},
 async sync(){const res=await fetch('/api/studio/profiles/yiplabs',{cache:'no-store'});if(!res.ok)throw Error('Public profile '+res.status);
 const publicRoom=await res.json();decor.setRooms([publicRoom]);show.setRooms([publicRoom]);return read();},
 preview(proposal){const draft=proposal?{house:'yiplabs',proposal}:undefined;decor.setPreview(draft);show.setPreview(draft);return read();},
 next(){
   const feet=new T.Vector3(room.x,room.y+.05,room.z-room.front*1.77),eye=feet.clone().add(new T.Vector3(0,1.64,0));
   const dir=new T.Vector3(room.x,room.y+2.16,room.z-room.front*(room.depth/2-.46)).sub(eye).normalize();
   const target=show.target(room,feet,eye,eye,dir,decor.colliders);
   if(!target)throw Error('Approved display cannot be reached from the aisle');
   show.activate(target,false,false);return read();
 }};
`;

const created = new Game({ vibeTribe: true }),
  account = created.join('Curator Fixture');
created.profiles.forEach((p) => {
  if (p.id === account.player.id)
    p.account = {
      username: 'gallery_fixture',
      passwordHash: 'scrypt$32768$8$3$' + '0'.repeat(32) + '$' + '0'.repeat(64),
    };
});
const game = new Game({ vibeTribe: true, adminProfileId: account.player.id, world: created.exportWorld() });
const curator = game.join('Curator Fixture', account.token).player;
let app, browser, waitingRelease;
const editor = randomBytes(30).toString('hex');
const persist = async () => {
  const res = await fetch(app.base + '/api/admin/world', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + editor },
    body: JSON.stringify(game.exportWorld()),
  });
  assert.ok(res.ok, 'Disposable world import HTTP ' + res.status);
};
function save(title, desc, image) {
  const original = SHOWCASE_INTERIORS[house];
  const proposal = {
    ...original,
    title,
    description: desc,
    layout: [
      ...original.layout.slice(1),
      { x: -3.3, y: 0.32, z: -2.58, w: 0.9, h: 0.5, d: 1.23, color: '#428477' },
    ],
  };
  game.studio.saveDraft(curator.id, house, proposal, { forReview: true, image });
  return proposal;
}
function approve() {
  const r = game.studio.view(curator.id).review.find((v) => v.house === house);
  assert.ok(r);
  game.studio.handle(curator, {
    type: 'studio',
    action: 'review',
    house,
    approve: true,
    revision: r.revision,
  });
  assert.equal(game.studio.published(house).revision, r.revision);
  return r.revision;
}
const paletteA = ['#b74642', '#25836e', '#54548e', '#deb64e'];
const paletteB = ['#326c95', '#a65b82', '#c28f43', '#4b8a57'];
const rgb = (cols) => cols.map((x) => [1, 3, 5].map((n) => parseInt(x.slice(n, n + 2), 16)));
const png = async (page, colors) => {
  const url = await page.evaluate((cols) => {
    const c = document.createElement('canvas');
    c.width = 144;
    c.height = 88;
    const g = c.getContext('2d');
    g.fillStyle = '#eee3c4';
    g.fillRect(0, 0, 144, 88);
    for (const [i, color] of cols.entries()) {
      g.fillStyle = color;
      g.fillRect((i % 2) * 72, Math.floor(i / 2) * 44, 72, 44);
    }
    g.fillStyle = '#fbefce';
    g.beginPath();
    g.arc(72, 44, 23, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = '#364f4e';
    g.fillRect(62, 41, 20, 13);
    g.fillStyle = '#ad684c';
    g.beginPath();
    g.moveTo(57, 41);
    g.lineTo(72, 26);
    g.lineTo(87, 41);
    g.fill();
    g.clearRect(71, 68, 2, 3);
    return c.toDataURL('image/png');
  }, colors);
  return studioImage(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
};
const textOf = (v) => v.text.join(' ');
const waitArt = async (page, revision) => {
  await page.waitForFunction(
    (rev) => window.roomQA.read().image?.uri.endsWith(encodeURIComponent(rev)),
    revision,
    { timeout: 12000 },
  );
  return page.evaluate(() => window.roomQA.read());
};
try {
  const out = await build({
    stdin: { contents: client, resolveDir: root },
    define: { 'import.meta.env.VITE_GAME_ORIGIN': '""' },
    bundle: true,
    minify: true,
    format: 'iife',
    write: false,
  });
  await writeFile(path.join(scratch, 'scene.js'), out.outputFiles[0].contents);
  await writeFile(
    path.join(scratch, 'gallery.html'),
    '<!doctype html><style>*{margin:0;overflow:hidden}</style><script src="/scene.js" defer></script>',
  );
  app = await startLocalWorker({
    assetDirectory: scratch,
    vars: { VIBE_TRIBE: '1', ADMIN_TOKEN: editor, DISTRICT_ADMIN_PROFILE: curator.id },
  });
  assert.equal(new URL(app.base).hostname, '127.0.0.1');
  await persist();
  browser = await chromium.launch({
    ...(values.chrome ? { executablePath: values.chrome } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  const contexts = await Promise.all([
    browser.newContext({ viewport: { width: 1040, height: 640 } }),
    browser.newContext({ viewport: { width: 1040, height: 640 } }),
  ]);
  const [owner, guest] = await Promise.all(contexts.map((c) => c.newPage()));
  const errors = [];
  for (const p of [owner, guest]) {
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(app.base + '/gallery.html');
    await p.waitForFunction(() => Boolean(window.roomQA));
    await p.evaluate(() => window.roomQA.sync());
  }
  const A = await png(owner, paletteA),
    B = await png(owner, paletteB);
  const descr =
    'A small collection of woodblock studies. Visitors can compare four ink colours at the proofing table.';
  const proposal = save('Ink at the Harbour', descr, A);
  await persist();
  assert.equal((await fetch(app.base + profile + '/image')).status, 404, 'Unapproved PNG must stay private');
  assert.notEqual((await (await fetch(app.base + profile)).json()).proposal.title, proposal.title);
  const preview = await owner.evaluate((p) => window.roomQA.preview(p), proposal);
  assert.deepEqual(preview.fixtures, [false, true, true]);
  assert.ok(textOf(preview).includes(proposal.title));
  const visitorBefore = await guest.evaluate(() => window.roomQA.sync());
  assert.deepEqual(visitorBefore.fixtures, [true, true, true]);
  assert.ok(!textOf(visitorBefore).includes(proposal.title));
  const revisionA = approve();
  await persist();
  await guest.evaluate(() => window.roomQA.sync());
  const thumb = await waitArt(guest, revisionA);
  assert.deepEqual(thumb.fixtures, [false, true, true]);
  assert.ok(textOf(thumb).includes(proposal.title));
  assert.ok(textOf(thumb).includes(descr));
  assert.deepEqual(thumb.image.corners, rgb(paletteA));
  assert.equal(thumb.colliders, 3, 'Two original station colliders plus the new custom solid');
  await guest.screenshot({ path: path.join(output, 'visitor-approved-notes.jpg'), quality: 90 });
  const whole = await guest.evaluate(() => window.roomQA.next());
  assert.ok(textOf(whole).includes('Featured artwork'));
  assert.deepEqual(whole.image.corners, rgb(paletteA));
  assert.ok(whole.image.destination[0] > thumb.image.destination[0]);
  assert.deepEqual(whole.image.source, [144, 88]);
  assert.ok(Math.abs(whole.image.destination[0] / whole.image.destination[1] - 144 / 88) < 0.001);
  await guest.screenshot({ path: path.join(output, 'visitor-approved-artwork.jpg'), quality: 90 });
  // Block an old, real HTTP response until the next revision is already visible.
  const revBTitle = 'Harbour: second edition';
  save(revBTitle, descr, A);
  const revisionB = approve();
  await persist();
  let resolveOld;
  const oldCaptured = new Promise((resolve) => {
    resolveOld = resolve;
  });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  waitingRelease = release;
  const reqPattern = (url) =>
    url.pathname === profile + '/image' && url.searchParams.get('revision') === revisionB;
  await guest.route(reqPattern, async (route) => {
    const response = await route.fetch();
    resolveOld();
    await gate;
    await route.fulfill({ response });
  });
  await guest.evaluate(() => window.roomQA.sync());
  let limit;
  try {
    await Promise.race([
      oldCaptured,
      new Promise((_, reject) => {
        limit = setTimeout(() => reject(Error('Old PNG request did not arrive')), 12000);
      }),
    ]);
  } finally {
    clearTimeout(limit);
  }
  const revCTitle = 'Harbour: twilight proofs';
  save(revCTitle, descr, B);
  const revisionC = approve();
  await persist();
  assert.equal(
    (await fetch(app.base + profile + '/image?revision=' + encodeURIComponent(revisionB))).status,
    404,
  );
  assert.equal((await fetch(app.base + profile + '/image')).headers.get('content-type'), 'image/png');
  await guest.evaluate(() => window.roomQA.sync());
  const next = await waitArt(guest, revisionC);
  assert.ok(textOf(next).includes(revCTitle));
  assert.deepEqual(next.image.corners, rgb(paletteB));
  release();
  await guest.waitForFunction((rev) => window.roomQA.decoded(rev), revisionB, { timeout: 12000 });
  const after = await guest.evaluate(() => window.roomQA.read());
  assert.equal(after.image.uri, next.image.uri);
  assert.deepEqual(after.image.corners, rgb(paletteB));
  assert.ok(!textOf(after).includes(revBTitle));
  assert.deepEqual(errors, []);
  console.log(
    'Passed: private preview isolation, curator approval, original PNG on two wall pages, replacement of one station, late image response. Evidence: ' +
      output,
  );
} finally {
  waitingRelease?.();
  try {
    await browser?.close();
  } finally {
    try {
      await app?.close();
    } finally {
      if (
        path.dirname(scratch) === tmpdir() &&
        path.basename(scratch).startsWith('vibe-exhibit-publication-')
      )
        await rm(scratch, { recursive: true, force: true });
    }
  }
}
