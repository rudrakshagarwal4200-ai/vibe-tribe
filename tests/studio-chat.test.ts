import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Color, Group, InstancedMesh, Scene } from 'three';
import { StudioDecorScene } from '../client/studio-decor.ts';
import { generateStudioProposal } from '../server/studio-integrations.ts';
import { HOUSES } from '../shared/map.ts';
import type { StudioProposal } from '../shared/vibe-studio.ts';

const house = HOUSES[0].id;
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
