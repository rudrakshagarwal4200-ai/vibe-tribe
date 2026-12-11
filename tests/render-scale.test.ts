import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DistrictRenderScale } from '../client/render-scale.ts';

function feed(scale: DistrictRenderScale, ms: number, count: number) {
  let resizes = 0;
  for (let i = 0; i < count; i++) if (scale.sample(ms)) resizes++;
  return resizes;
}

test('low graphics scales only after sustained slow frames and never below its floor', () => {
  const scale = new DistrictRenderScale();
  assert.equal(scale.pixelRatio(2), 1);
  assert.equal(feed(scale, 40, 8), 0);
  scale.pause(); // A room form or map can stay open for any length of time.
  assert.equal(scale.sample(8000), false);
  assert.equal(feed(scale, 40, 37), 0);
  assert.equal(scale.sample(40), true);
  assert.equal(scale.pixelRatio(2), 0.85);
  assert.equal(feed(scale, 32, 47), 0);
  assert.equal(feed(scale, 32, 47), 1);
  assert.equal(feed(scale, 28, 54), 0);
  assert.equal(feed(scale, 28, 54), 1);
  assert.equal(feed(scale, 24, 400), 0);
  assert.equal(scale.pixelRatio(2), 0.62);
});

test('scaling without a frame-time benefit restores clarity and waits before retrying', () => {
  const scale = new DistrictRenderScale();
  assert.equal(feed(scale, 40, 38), 1);
  assert.equal(scale.pixelRatio(1), 0.85);
  assert.equal(feed(scale, 40, 38), 1);
  assert.equal(scale.pixelRatio(1), 1);
  assert.equal(feed(scale, 40, 450), 0);
});

test('quality recovers slowly and high quality ignores frame pacing', () => {
  const scale = new DistrictRenderScale();
  feed(scale, 40, 38);
  feed(scale, 32, 47);
  feed(scale, 32, 47);
  feed(scale, 28, 54);
  assert.equal(scale.pixelRatio(1), 0.72);
  assert.equal(feed(scale, 16, 470), 0);
  assert.ok(feed(scale, 16, 350) >= 1);
  assert.equal(scale.pixelRatio(1), 0.85);
  scale.setQuality('high');
  assert.equal(feed(scale, 80, 100), 0);
  assert.equal(scale.pixelRatio(2), 1.6);
  scale.setQuality('low');
  assert.equal(scale.pixelRatio(0.9), 0.9);
});
