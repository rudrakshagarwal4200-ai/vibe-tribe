// Run from the release checkout: node --import tsx docs/qa/district-performance.mjs [playwright-prefix]
// The optional prefix holds node_modules/playwright-core; Chrome must be installed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { startLocalWorker } from '../../scripts/worker-local.ts';

const { chromium } = createRequire(resolve(process.argv[2] ?? '.', 'package.json'))('playwright-core');
const assets = resolve(process.env.VIBE_QA_ASSET_DIR ?? 'dist');
const worker = await startLocalWorker({ vars: { VIBE_TRIBE: '1' }, assetDirectory: assets });
let browser;
try {
  browser = await chromium.launch({
    channel: 'chrome', headless: true,
    ...(process.env.VIBE_QA_CHROME ? { executablePath: process.env.VIBE_QA_CHROME } : {}),
    args: ['--enable-webgl', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
  // Count the submissions actually made by the world canvas, independently of app telemetry.
  await page.addInitScript(() => {
    const totals = { calls: 0, triangles: 0 };
    window.districtGpuSample = totals;
    const gl = WebGL2RenderingContext.prototype;
    for (const [key, index, instanceIndex] of [
      ['drawArrays', 2], ['drawElements', 1], ['drawArraysInstanced', 2, 3], ['drawElementsInstanced', 1, 4],
    ]) {
      const original = gl[key];
      gl[key] = function (...args) {
        if (this.canvas.parentElement?.id === 'viewport') {
          totals.calls++;
          if (args[0] === this.TRIANGLES) totals.triangles += args[index] / 3 * (instanceIndex ? args[instanceIndex] : 1);
        }
        return original.apply(this, args);
      };
    }
  });
  const resp = await page.goto(worker.base, { timeout: 90_000 });
  assert.equal(resp.status(), 200);
  const bundle = await page.locator('script[type=module][src]').first().getAttribute('src');
  assert.ok((await readFile(resolve(assets, 'index.html'), 'utf8')).includes(bundle));
  await page.getByRole('button', { name: 'Guest', exact: true }).click();
  await page.locator('#player-name').fill('Frame Sample');
  await page.getByRole('button', { name: /Enter as guest/ }).click();
  // This is always a new resident. The handbook overlays the regular pause menu.
  await page.getByRole('dialog', { name: 'Resident handbook' })
    .getByRole('button', { name: 'Skip tutorial', exact: true }).click({ timeout: 60000 });
  await page.waitForFunction(() => document.body.classList.contains('playing') &&
    !document.body.classList.contains('arriving') && !document.querySelector('#viewport canvas')?.hidden);
  // Keep identical spawn position, camera, viewport, default Low preset and no other residents.
  await page.waitForTimeout(9000);
  const sample = await page.evaluate(async () => {
    const canvas = document.querySelector('#viewport canvas');
    const gl = canvas.getContext('webgl2');
    const gpu = gl.getExtension('WEBGL_debug_renderer_info');
    const intervals = [], submits = [], triangles = [], totals = window.districtGpuSample;
    let previous, calls, tris;
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('No sustained animation frames')), 45_000);
      let start;
      const tick = (t) => {
        start ??= t;
        if (previous !== undefined) {
          intervals.push(t - previous);
          submits.push(totals.calls - calls);
          triangles.push(totals.triangles - tris);
        }
        previous = t; calls = totals.calls; tris = totals.triangles;
        if (t - start >= 10_000) { clearTimeout(timeout); resolve(); } else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const pct = (xs, p) => Math.round(xs.toSorted((a, b) => a - b)[Math.floor((xs.length - 1) * p)] * 10) / 10;
    return {
      renderer: gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      frames: intervals.length, cssViewport: [innerWidth, innerHeight], drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      fps: Math.round(10000 * intervals.length / intervals.reduce((a, b) => a + b, 0)) / 10,
      medianMs: pct(intervals, 0.5), p95Ms: pct(intervals, 0.95),
      medianDrawCalls: pct(submits, 0.5), medianTriangles: pct(triangles, 0.5),
    };
  });
  assert.ok(sample.frames && sample.medianTriangles && sample.medianDrawCalls, 'the district must actually render');
  console.log(JSON.stringify({ bundle, position: 'Union Square spawn, facing north, standing still', ...sample }, null, 2));
} finally {
  try { await browser?.close(); } finally { await worker.close(); }
}
