import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RenderBudget, renderCeiling, graphicsMode, graphicsModes } from '../client/render-budget.ts';
import { TAU, cyclePerMetre, footTravel, walkStyle } from '../client/gait.ts';
import { StreetColliders } from '../client/street-colliders.ts';
import { VIBE_BLOCKS } from '../shared/map.ts';
import type { Box } from '../shared/types.ts';

test('street camera and predicted movement retain every nearby collider in authority order', () => {
  const lookup = new StreetColliders(VIBE_BLOCKS);
  for (const x of [-206,-63,-24.001,0,10,23.999,72,202]) for (const z of [-180,-58,0,24,54.6,130]) {
    const near = (b: Box) => Math.abs(x-b.x)<=12+b.w/2 && Math.abs(z-b.z)<=12+b.d/2;
    assert.deepEqual(lookup.around({x,z}).filter(near), VIBE_BLOCKS.filter(near));
  }
  assert.ok(lookup.around({x:10,z:54.6}).length < VIBE_BLOCKS.length/2);
});

test('native resolution reaches UHD and respects display, portrait and GPU limits', () => {
  for (const value of Object.keys(graphicsModes)) assert.equal(graphicsMode(value),value);
  assert.equal(graphicsMode(''), 'auto');
  assert.equal(renderCeiling('high',1920,1080,2),2);
  assert.equal(renderCeiling('native',1920,1080,2),2);
  assert.equal(renderCeiling('high',3840,2160,1),1);
  assert.equal(renderCeiling('high',7680,4320,1),0.5);
  assert.equal(renderCeiling('high',2160,3840,1),1);
  assert.equal(renderCeiling('high',3840,2160,1,2048),2048/3840);
  assert.equal(renderCeiling('low',1920,1080,2),1);
});
test('adaptive resolution ignores isolated pauses, lowers a slow scene, and recovers after sustained headroom', () => {
  const b = new RenderBudget();
  b.configure('auto',3840,2160,1);
  const start = b.ratio;
  for (let i=0;i<100;i++) b.sample(1/60);
  b.sample(0.08); b.sample(4);
  assert.equal(b.ratio,start);
  for (let i=0;i<300;i++) b.sample(1/25);
  assert.ok(b.ratio<start && b.ratio*3840>=960);
  const reduced = b.ratio;
  for (let i=0;i<9000;i++) b.sample(1/60);
  assert.ok(b.ratio>reduced); assert.equal(b.ratio,1);
  b.configure('high',1920,1080,2);
  for(let i=0;i<300;i++) b.sample(1/12);
  assert.equal(b.ratio,2);
});
test('walking styles are repeatable and have distinct cadences, with shorter crouched steps', () => {
  const ids = ['Rae','Ash','Lou','Jai','Ken'];
  assert.ok(new Set(ids.map(id => walkStyle(id).pace)).size > 1);
  for (const id of ids) {
    const style = walkStyle(id);
    assert.deepEqual(style,walkStyle(id));
    assert.ok(cyclePerMetre(3,1,style)>cyclePerMetre(3,0,style));
    assert.ok(cyclePerMetre(6.7,0,style)<cyclePerMetre(2,0,style));
  }
  for(let n=0;n<20;n++) assert.ok(Math.abs(footTravel(n*.17)+footTravel(n*.17+TAU/2))<1e-12);
});
