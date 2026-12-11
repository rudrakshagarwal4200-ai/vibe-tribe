import assert from 'node:assert/strict';
import { test } from 'node:test';
import { showcaseDisplayHit } from '../client/showcase-visit.ts';
import { chooseExhibitWall, showcaseDisplayFace } from '../client/showcase-mount.ts';
import { BRAND_ROOMS } from '../shared/showcase.ts';
import { showcaseKit, SHOWCASE_INTERIORS } from '../shared/showcase-interiors.ts';
import { showcaseExhibitColliders } from '../shared/showcase-exhibit-footprints.ts';
import { studioProposalColliders } from '../shared/vibe-studio.ts';

test('both pavilion rows have a reachable wall, real clickable tabs and a clear entrance', () => {
  for (const room of BRAND_ROOMS) {
    const f = showcaseDisplayFace(room),
      dir = { x: 0, y: 0, z: -room.front };
    const eye = { x: f.x, y: f.y, z: f.z + room.front * 3 };
    const feet = { ...eye, y: room.y };
    const obstacles = studioProposalColliders(room.id, SHOWCASE_INTERIORS[room.id]);
    assert.deepEqual(showcaseDisplayHit(room, feet, eye, eye, dir, obstacles), { u: 0.5, v: 0.5 }, room.name);
    for (const u of [1 / 6, 1 / 2, 5 / 6]) {
      const clicked = { ...eye, x: eye.x + (u - 0.5) * f.width * f.front, y: f.y - 0.42 * f.height };
      const hit = showcaseDisplayHit(room, { ...clicked, y: room.y }, clicked, clicked, dir, []);
      assert.ok(hit && Math.abs(hit.u - u) < 1e-6 && hit.v > 300 / 352, room.name);
    }
    const door = { ...feet, z: room.z + (room.front * room.depth) / 2 };
    assert.equal(showcaseDisplayHit(room, door, eye, eye, dir, []), undefined);
    assert.equal(showcaseDisplayHit(room, feet, eye, eye, { ...dir, z: room.front }, []), undefined);
    const cabinet = { x: f.x, y: f.y, z: f.z + room.front, w: 4, h: 2, d: 0.6 };
    assert.equal(showcaseDisplayHit(room, feet, eye, eye, dir, [cabinet]), undefined);
    const clearer = chooseExhibitWall(room, [cabinet]);
    assert.notEqual(clearer, 'rear');
    const s = showcaseDisplayFace(room, clearer);
    const reader = { x: s.x + s.nx * 2, y: s.y, z: s.z };
    assert.deepEqual(
      showcaseDisplayHit(
        room,
        { ...reader, y: room.y },
        reader,
        reader,
        { x: -s.nx, y: 0, z: 0 },
        [cabinet],
        clearer,
      ),
      { u: 0.5, v: 0.5 },
    );
  }
});

test('replacing one station preserves the models and walkable bounds of the other stations', () => {
  for (const room of BRAND_ROOMS) {
    const [first, , third] = SHOWCASE_INTERIORS[room.id].layout!;
    const custom = { x: -1.9, y: 0.6, z: 0, w: 0.8, h: 1, d: 0.65, color: '#457891' };
    const layout = [third, custom, first];
    assert.deepEqual(showcaseKit(room.id, layout), { fixtures: [2, 0], extra: [custom] });
    const boxes = studioProposalColliders(room.id, { title: '', description: '', decor: [], layout });
    const native = showcaseExhibitColliders(room.id);
    assert.deepEqual(boxes.slice(1), [native[2], native[0]]);
    assert.equal(boxes[0].material, custom.color);
  }
});
