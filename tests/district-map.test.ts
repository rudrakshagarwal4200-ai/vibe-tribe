import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DistrictAtlas } from '../client/atlas.ts';
import { MAP_ASPECT, MAP_RADIUS, SHOWCASE_MAP_RADIUS, mapHeading, mapPosition, playerMapPose } from '../client/district-map.ts';
import { SHOWCASE_ISLAND, SHOWCASE_PAD } from '../shared/showcase.ts';
import { ISLAND_QUESTS } from '../shared/quest-island.ts';
import { DISTRICT_EVENTS } from '../shared/district-events.ts';

class AtlasNode extends EventTarget {
  readonly attributes = new Map<string, string>();
  readonly nodes: AtlasNode[] = [];
  readonly dataset: Record<string, string> = {};
  readonly selectors = new Map<string, AtlasNode>();
  readonly style = Object.assign(Object.create(null) as Record<string, string>, {
    setProperty: (name: string, value: string) => { this.style[name] = value; },
  });
  readonly context = {
    beginPath() {}, closePath() {}, drawImage() {}, fill() {}, fillRect() {}, lineTo() {}, moveTo() {}, stroke() {},
  };
  className = '';
  hidden = false;
  offsetWidth = 800;
  offsetHeight = 628;
  textContent = '';
  width = 1600;
  height = 1256;

  append(...nodes: AtlasNode[]) { this.nodes.push(...nodes); }
  getContext() { return this.context; }
  querySelector(selector: string) { return this.selectors.get(selector); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  click() { this.dispatchEvent(new Event('click')); }
  key(key: string) {
    const event = new Event('keydown', { cancelable: true });
    Object.defineProperty(event, 'key', { value: key });
    this.dispatchEvent(event);
    return event.defaultPrevented;
  }
}

function withAtlas(run: (fixture: {
  atlas: DistrictAtlas;
  root: AtlasNode;
  resize: (width: number, height: number) => void;
}) => void) {
  const previousDocument = globalThis.document;
  const previousObserver = globalThis.ResizeObserver;
  const root = new AtlasNode();
  for (const selector of [
    '.atlas-viewport', '.atlas-layer', '.atlas-player', '.atlas-directory',
    '.atlas-selection', '.atlas-position', '.atlas-scale', '.atlas-tools',
  ]) root.selectors.set(selector, new AtlasNode());
  const layer = root.querySelector('.atlas-layer')!;
  layer.selectors.set('canvas', new AtlasNode());

  let notifyResize: (() => void) | undefined;
  class AtlasResizeObserver {
    constructor(private readonly notify: () => void) {}
    observe() { notifyResize = this.notify; }
    disconnect() { notifyResize = undefined; }
  }
  globalThis.document = { createElement: () => new AtlasNode() } as unknown as Document;
  globalThis.ResizeObserver = AtlasResizeObserver as unknown as typeof ResizeObserver;
  try {
    const atlas = new DistrictAtlas(root as unknown as HTMLElement, new AtlasNode() as unknown as HTMLCanvasElement);
    run({ atlas, root, resize(width, height) {
      layer.offsetWidth = width;
      layer.offsetHeight = height;
      notifyResize?.();
    } });
  } finally {
    globalThis.document = previousDocument;
    globalThis.ResizeObserver = previousObserver;
  }
}

test('the open atlas rescales and keeps the same map center when the viewport changes', () => {
  withAtlas(({ atlas, root, resize }) => {
    const panel = root.querySelector('.atlas-viewport')!;
    const layer = root.querySelector('.atlas-layer')!;
    const scale = root.querySelector('.atlas-scale')!;
    assert.equal(parseFloat(scale.style.width), 50 / (2 * MAP_RADIUS) * 800);
    root.querySelector('.atlas-tools')!.nodes[1].click();
    assert.equal(panel.key('ArrowRight'), true);
    assert.match(layer.style.transform, /^translate3d\(-30px,/);

    resize(320, 251);
    assert.equal(parseFloat(scale.style.width), 50 / (2 * MAP_RADIUS) * 320 * 1.28);
    assert.match(layer.style.transform, /^translate3d\(-12px,/);

    atlas.dispose();
    resize(800, 628);
    assert.equal(parseFloat(scale.style.width), 50 / (2 * MAP_RADIUS) * 320 * 1.28);
  });
});

test('the atlas follows bridge and shuttle arrivals, with a marker only on the player level', () => {
  withAtlas(({ atlas, root }) => {
    const marker = root.querySelector('.atlas-player')!;
    const label = root.querySelector('.atlas-position')!;
    const level = root.querySelector('.atlas-tools')!.nodes[0];
    const update = (x: number, y: number, z: number) => atlas.update({ x, y, z, yaw: -Math.PI / 2 });
    const visiblePlaces = () => root.querySelector('.atlas-directory')!.nodes.filter((row) => row.style.display !== 'none');
    update(150, 0, 0);
    assert.equal(label.textContent, 'Lantern Bridge');
    const bridgeMarker = parseFloat(marker.style.left);
    update(180, 0, 0);
    assert.equal(label.textContent, 'Quest Island');
    assert.ok(parseFloat(marker.style.left) > bridgeMarker);
    assert.equal(marker.hidden, false);

    update(SHOWCASE_PAD.x, 0, SHOWCASE_PAD.z);
    level.click();
    assert.equal(marker.hidden, true);
    assert.equal(level.textContent, 'Mainland map');
    assert.equal(visiblePlaces().filter((row) => row.dataset.kind === 'Brand rooms').length, 10);
    update(SHOWCASE_PAD.x, SHOWCASE_ISLAND.y / 2, SHOWCASE_PAD.z);
    assert.equal(marker.hidden, true);
    update(SHOWCASE_PAD.x, SHOWCASE_ISLAND.y, SHOWCASE_PAD.z);
    assert.equal(label.textContent, SHOWCASE_ISLAND.name);
    assert.equal(marker.hidden, false);
    assert.equal(parseFloat(root.querySelector('.atlas-scale')!.style.width), 10 / (2 * SHOWCASE_MAP_RADIUS) * 800);

    update(SHOWCASE_PAD.x, 0, SHOWCASE_PAD.z);
    assert.equal(level.textContent, 'Showcase island');
    assert.equal(marker.hidden, false);
    assert.ok(!visiblePlaces().some((row) => row.dataset.kind === 'Brand rooms'));
  });
});

test('phone destinations select the matching guide, island contact or event on the ground map', () => {
  withAtlas(({ atlas, root }) => {
    atlas.update({ x: SHOWCASE_PAD.x, y: SHOWCASE_ISLAND.y, z: SHOWCASE_PAD.z, yaw: 0 });
    for (const destination of [...ISLAND_QUESTS.flatMap(({ giver, contact }) => [giver, contact]), ...DISTRICT_EVENTS]) {
      atlas.locate(destination.id);
      assert.ok(root.querySelector('.atlas-selection')!.textContent.startsWith(destination.name + ' ·'));
      const current = root.querySelector('.atlas-directory')!.nodes.filter(row => row.attributes.get('aria-current') === 'location');
      assert.equal(current.length, 1);
      assert.equal(current[0].style.display, '');
    }
  });
});

test('the map arrow follows all four road headings and returns to camera yaw on foot', () => {
  const camera = { x: 4, y: 0, z: 5, yaw: 0.2 };
  for (const { name, roadHeading, x, z } of [
    { name: 'south', roadHeading: 0, x: 0, z: 1 },
    { name: 'east', roadHeading: Math.PI / 2, x: 1, z: 0 },
    { name: 'north', roadHeading: Math.PI, x: 0, z: -1 },
    { name: 'west', roadHeading: -Math.PI / 2, x: -1, z: 0 },
  ]) {
    const pose = playerMapPose(camera, roadHeading);
    assert.deepEqual([pose.x, pose.y, pose.z], [camera.x, camera.y, camera.z]);
    const direction = mapPosition(x, z);
    const expected = Math.atan2(direction.x - 0.5, (0.5 - direction.y) / MAP_ASPECT);
    const angle = mapHeading(pose.yaw) - expected;
    assert.ok(Math.cos(angle) > 1 - 1e-12, `Map arrow should face ${name}`);
  }
  assert.deepEqual(playerMapPose(camera), camera);
  assert.equal(camera.yaw, 0.2);
});
