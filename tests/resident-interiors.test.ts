import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh, Scene } from 'three';
import { ResidentHomeScene } from '../client/resident-interiors.ts';
import { HOUSES, toWorld } from '../shared/map.ts';
import { overlaps } from '../shared/movement.ts';
import { RESIDENT_HOMES, HOME_FLOOR, fixtureFits, homeSolids } from '../shared/resident-interiors.ts';
import { STUDIO_SLOTS, studioProposalColliders, type StudioProposal } from '../shared/vibe-studio.ts';

test('every resident house has a furnished living area, kitchen, bedroom and free door and Studio slots', () => {
  assert.equal(RESIDENT_HOMES.length, HOUSES.length);
  for (const plan of RESIDENT_HOMES) {
    const { building: b } = plan, solids = homeSolids(plan, []);
    for (const kind of ['sofa', 'bed', 'kitchen', 'desk', 'dining']) assert.ok(plan.fixtures.some((f) => f.kind === kind), b.id);
    for (let z = b.d / 2 + 0.6; z > -b.d / 2 + 1.30; z -= 0.3)
      for (const x of [-0.40, 0, 0.40]) {
        const at = toWorld(b, x, HOME_FLOOR, z);
        assert.ok(!solids.some((box) => overlaps(at, box, 1.76)), 'blocked central aisle in ' + b.id);
      }
    for (const kind of ['bed', 'sofa', 'desk', 'armchair', 'dining-table'] as const) {
      const proposal: StudioProposal = { title: 'Interior', description: '', decor: STUDIO_SLOTS.map((slot) =>
        ({ slot, kind, label: '', color: '#72c6bd' })) };
      const added = studioProposalColliders(b.id, proposal);
      assert.equal(added.length, 4);
      assert.ok(plan.fixtures.every((f) => fixtureFits(f, added)), 'starter furniture overlaps a Studio slot in ' + b.id);
    }
  }
});

test('all resident furnishings render on approach, clear overlapping drafts, and keep approved collisions on preview', () => {
  const scene = new Scene(), homes = new ResidentHomeScene(scene);
  for (const { building: b, fixtures } of RESIDENT_HOMES) {
    homes.update(toWorld(b, 0, 1.68, b.d / 2 - 1));
    const root = scene.getObjectByName('Resident interior: ' + b.id) as Group;
    assert.ok(root.visible);
    assert.ok(root.getObjectByName('Oak plank floor'));
    for (const f of fixtures) {
      const mesh = root.getObjectByName(f.kind) as Mesh;
      assert.ok(mesh.visible && mesh.geometry.index && mesh.geometry.attributes.color, f.kind);
    }
  }
  const plan = RESIDENT_HOMES[0], sofa = plan.fixtures.find((f) => f.kind === 'sofa')!;
  const root = scene.getObjectByName('Resident interior: ' + plan.building.id)!;
  const draft = { house: plan.building.id, proposal: { title: 'My changes', description: '', decor: [], layout: [
    { x: sofa.x, y: 0.48, z: sofa.z, w: 1.2, h: 0.8, d: 0.68, color: '#72c6bd' },
  ] } };
  const before = [...homes.colliders];
  homes.setPreview(draft);
  assert.equal(root.getObjectByName('sofa')!.visible, false);
  assert.equal(root.getObjectByName('bed')!.visible, true);
  assert.deepEqual(homes.colliders, before);
  homes.setPreview();
  assert.equal(root.getObjectByName('sofa')!.visible, true);
  homes.setPublished([draft]);
  assert.equal(root.getObjectByName('sofa')!.visible, false);
  assert.ok(!homes.colliders.includes(sofa.boxes[0]));
  homes.update({ x: 0, y: 95, z: 0 });
  assert.ok(scene.children.every((home) => !home.visible));
});
