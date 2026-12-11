import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, BoxGeometry, Color, Group, InstancedMesh, Mesh, Scene } from 'three';
import { StudioDecorScene } from '../client/studio-decor.ts';
import { RoomChatInput } from '../client/room-chat-input.ts';
import { generateStudioProposal } from '../server/studio-integrations.ts';
import { HOUSES } from '../shared/map.ts';
import type { StudioProposal } from '../shared/vibe-studio.ts';
import { STUDIO_SLOTS, studioProposalColliders, studioPlacement } from '../shared/vibe-studio.ts';
import { studioTemplate } from '../server/studio-integrations.ts';

const house = HOUSES[0].id;
test('a failed design request keeps its room prompt for retry; success clears only the submitted text', () => {
  const input = new RoomChatInput();
  const other = HOUSES[1].id;
  input.edit(house, '  Add a walnut desk  ');
  input.edit(other, 'A different house');
  input.sent(house, 'Add a walnut desk');
  assert.equal(input.finish(false, other), undefined);
  assert.equal(input.pending?.house, house);
  assert.equal(input.finish(false, house), house);
  assert.equal(input.pending, undefined);
  assert.equal(input.value(house), '  Add a walnut desk  ');
  input.sent(house, input.value(house).trim());
  input.edit(house, 'Move the bed next');
  assert.equal(input.finish(true, house), house);
  assert.equal(input.value(house), 'Move the bed next');
  input.sent(house, 'Move the bed next');
  input.finish(true, house);
  assert.equal(input.value(house), '');
  assert.equal(input.value(other), 'A different house');
  input.clear();
  assert.equal(input.value(other), '', 'sign-out clears the composer');
});

const published: StudioProposal = {
  title: 'Garden office',
  description: 'A desk for meeting visitors.',
  decor: [],
  layout: [{ x: -3, y: 0.6, z: 0, w: 1, h: 1, d: 1, color: '#52674f' }],
  projectUrl: 'https://example.org/garden',
};
const edited: StudioProposal = {
  ...published,
  description: 'A blue desk for meeting visitors.',
  layout: published.layout!.map((block) => ({ ...block, color: '#235b85' })),
};

test('follow-up design requests use the current layout and keep project websites out of the provider context', async () => {
  const { projectUrl: _, ...answer } = edited;
  const provider: typeof fetch = async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    assert.equal(request.messages[1].content, 'Make the desk blue');
    const template = JSON.parse(request.messages[0].content);
    assert.deepEqual(template.currentDraft.layout, published.layout);
    assert.equal(template.currentDraft.projectUrl, undefined);
    assert.match(template.followUp, /complete room proposal/);
    return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
  };
  assert.deepEqual(
    await generateStudioProposal({ kind: 'openai', apiKey: 'fixture-only' }, 'Make the desk blue', '', provider, undefined, house, published),
    answer,
  );
});

test('a private AI draft replaces the visible room and keeps public collision geometry', () => {
  const scene = new Scene();
  const renderer = new StudioDecorScene(scene);
  renderer.setRooms([{ house, houseName: 'Home', ownerName: 'Resident', revision: 'published', proposal: published }]);
  const collisionBefore = structuredClone(renderer.colliders);
  assert.equal(collisionBefore.length, 1);
  const color = () => {
    const mesh = (scene.children.find((child): child is Group => child instanceof Group)?.children[0]) as InstancedMesh;
    assert.ok(mesh instanceof InstancedMesh && mesh.geometry instanceof BoxGeometry);
    const result = new Color();
    mesh.getColorAt(0, result);
    return result.getHexString();
  };
  assert.equal(color(), '52674f');
  renderer.setPreview({ house, proposal: edited });
  assert.equal(color(), '235b85');
  assert.deepEqual(renderer.colliders, collisionBefore);
  renderer.setPreview();
  assert.equal(color(), '52674f');
});

test('each catalog furnishing is a detailed, colored single mesh in the same slot for owners and visitors', () => {
  const scene = new Scene(), renderer = new StudioDecorScene(scene);
  for (const [index, kind] of (['sofa', 'armchair', 'bed', 'dining-table', 'desk'] as const).entries()) {
    const slot = STUDIO_SLOTS[index % STUDIO_SLOTS.length];
    const proposal: StudioProposal = { title: 'Lived in', description: '', layout: [],
      decor: [{ kind, slot, color: '#72c6bd', label: '' }] };
    assert.ok(studioTemplate(house).kinds.includes(kind));
    renderer.setRooms([]);
    renderer.setPreview({ house, proposal });
    const model = scene.getObjectByName('studio-furniture:' + kind);
    assert.ok(model instanceof Mesh);
    assert.equal(model.parent!.children.length, 1);
    assert.ok(model.geometry.getAttribute('position').count > 500);
    assert.ok(model.geometry.getAttribute('color').count === model.geometry.getAttribute('position').count);
    scene.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(model), placement = studioPlacement(house, slot)!;
    assert.ok(Math.abs(bounds.min.y - placement.y) < .025 && bounds.max.y > placement.y + .7, kind + ' should stand on the room floor');
    assert.equal(renderer.colliders.length, 0, 'private furniture cannot change the public walkable world');
    renderer.setPreview();
    assert.equal(scene.getObjectByName(model.name), undefined);
    renderer.setRooms([{ house, houseName: 'Home', ownerName: 'Resident', revision: 'approved', proposal }]);
    scene.updateMatrixWorld(true);
    const visible = scene.getObjectByName(model.name);
    assert.ok(visible instanceof Mesh && new Box3().setFromObject(visible).equals(bounds));
    assert.deepEqual(renderer.colliders, studioProposalColliders(house, proposal));
    assert.equal(renderer.colliders.length, 1);
  }
});
