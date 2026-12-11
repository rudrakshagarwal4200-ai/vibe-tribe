import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { crc32, deflateSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { Game } from '../server/game.ts';
import { serializeWorld, parseWorld } from '../server/persistence.ts';
import { generateStudioPart, generateStudioProposal } from '../server/studio-integrations.ts';
import { BUILDINGS, HOUSES, VIBE_BLOCKS, canEnterHouse, toWorld } from '../shared/map.ts';
import { rayBox } from '../shared/movement.ts';
import type { StudioClientMessage, StudioProposal, StudioServerMessage } from '../shared/vibe-studio.ts';
import {
  STUDIO_CAR_RECIPE,
  STUDIO_CRAFT_PARTS,
  STUDIO_PROJECT_URL_LIMIT,
  STUDIO_VEHICLE_RECIPES,
  studioVolume,
  type StudioVehicleCategory,
} from '../shared/vibe-studio.ts';
import { startTestWorker } from './support/worker.ts';

const studioFixture: StudioProposal = {
  title: 'Wren Workshop',
  description: 'A resident storefront.',
  decor: [
    {
      slot: 'front-right',
      kind: 'terminal',
      color: '#72c6bd',
      label: 'Welcome',
      app: { kind: 'note', text: 'Come on in.' },
    },
  ],
};
const account = {
  username: 'studio_admin',
  passwordHash: `scrypt$32768$8$3$${'0'.repeat(32)}$${'0'.repeat(64)}`,
};

function setup() {
  let time = 150_000;
  const adminToken = 'a'.repeat(64);
  const game = new Game({
    vibeTribe: true,
    now: () => time,
    adminProfileId: 'studio-admin',
    profiles: [
      {
        id: 'studio-admin',
        name: 'Admin',
        money: 1000,
        tokenHash: createHash('sha256').update(adminToken).digest('hex'),
        account,
      },
    ],
  });
  const admin = game.join('Admin', adminToken).player;
  const resident = game.join('Wren').player;
  const customer = game.join('Robin').player;
  const house = HOUSES[0].id;
  const door = game.doors.find((door) => door.id === house)!;
  door.owner = resident.id;
  door.coowners.push(customer.id);
  const events = new Map<string, StudioServerMessage[]>();
  game.onEvent = (event, recipient) => {
    if (!recipient || (event.type !== 'studio-state' && event.type !== 'studio-result')) return;
    const previous = events.get(recipient) ?? [];
    previous.push(structuredClone(event));
    events.set(recipient, previous);
  };
  const send = (
    id: string,
    action: Omit<Extract<StudioClientMessage, { action: 'state' }>, 'type'> | Record<string, unknown>,
  ) => {
    time += 200;
    events.set(id, []);
    game.handle(id, { type: 'studio', ...action } as StudioClientMessage);
    return events.get(id)?.findLast((event) => event.type === 'studio-result') as
      Extract<StudioServerMessage, { type: 'studio-result' }> | undefined;
  };
  return { game, resident, admin, customer, house, door, send, events, now: () => time };
}

test('opening Room Studio allows an immediate save, and rapid edits get a retry message without mutating the house', () => {
  const { game, resident, customer, events, house, send } = setup();
  const direct = (msg: StudioClientMessage) => {
    events.clear();
    game.handle(resident.id, msg);
    return events.get(resident.id) ?? [];
  };
  const refresh = { type: 'studio', action: 'state' } as const;
  assert.equal(direct(refresh)[0]?.type, 'studio-state');
  assert.deepEqual(direct(refresh), [], 'read refreshes are still bounded');
  const save = { type: 'studio', action: 'save-draft', house, proposal: studioFixture } as const;
  assert.ok(direct(save).some((event) => event.type === 'studio-result' && event.ok));
  const edited = { ...save, proposal: { ...studioFixture, title: 'An edited house' } };
  const refused = direct(edited);
  assert.equal(refused.length, 1);
  assert.ok(refused[0].type === 'studio-result' && !refused[0].ok && refused[0].action === 'save-draft');
  assert.match(refused[0].message, /try again/i);
  assert.equal(events.has(customer.id), false, 'only the writer gets the failure');
  assert.equal(game.studio.view(resident.id).owned?.draft?.title, studioFixture.title);
  assert.equal(send(resident.id, edited)?.ok, true);
  assert.equal(game.studio.view(resident.id).owned?.draft?.title, edited.proposal.title);
});

test('catalog furniture saved privately and via an external agent is visible to visitors only after admin approval', () => {
  const { game, resident, customer, admin, house, send } = setup();
  const proposal: StudioProposal = {
    title: 'Furnished home', description: '', layout: [],
    decor: [{ slot: 'front-left', kind: 'sofa', color: '#72c6bd', label: '' }],
  };
  assert.equal(send(resident.id, { action: 'save-draft', house, proposal })?.ok, true);
  assert.deepEqual(game.studio.view(resident.id).owned?.draft?.decor, proposal.decor);
  assert.equal(game.studio.view(customer.id).rooms.some((room) => room.house === house), false);
  proposal.decor.push({ slot: 'right-wall', kind: 'bed', color: '#a97798', label: '' });
  game.studio.saveDraft(resident.id, house, proposal, { forReview: true });
  assert.deepEqual(game.studio.view(resident.id).owned?.draft?.decor, proposal.decor);
  assert.equal(game.studio.view(customer.id).rooms.some((room) => room.house === house), false);
  const review = game.studio.view(admin.id).review[0];
  assert.equal(send(admin.id, { action: 'review', house, revision: review.revision, approve: true })?.ok, true);
  assert.deepEqual(game.studio.view(customer.id).rooms.find((room) => room.house === house)?.proposal.decor, proposal.decor);
});

test('studio enforces ownership and keeps the approved revision public through later review', () => {
  const { game, resident, customer, admin, house, send, events } = setup();
  const draft = { action: 'save-draft', house, proposal: studioFixture };
  assert.equal(send(customer.id, draft)?.ok, false);
  assert.equal(send(admin.id, draft)?.ok, false);
  assert.equal(send(resident.id, { ...draft, proposal: { ...studioFixture, execute: 'hello' } })?.ok, false);
  assert.equal(send(resident.id, draft)?.ok, true);
  assert.equal(game.studio.view(customer.id).rooms.some((room) => room.house === house), false);
  assert.equal(game.studio.view(admin.id).review.length, 0);
  assert.equal(send(resident.id, { action: 'submit', house })?.ok, true);
  const original = game.studio.view(admin.id).review[0];
  assert.equal(original.proposal.title, studioFixture.title);
  assert.equal(
    send(customer.id, { action: 'review', house, revision: original.revision, approve: true })?.ok,
    false,
  );
  assert.equal(
    send(admin.id, { action: 'review', house, revision: original.revision, approve: true })?.ok,
    true,
  );
  const key = send(resident.id, { action: 'issue-key', house })?.apiKey;
  assert.ok(key?.startsWith('vt_'));
  assert.equal(game.studio.keyOwner(key!)?.resident, resident.id);
  assert.equal(JSON.stringify(events.get(admin.id)).includes(key!), false);
  assert.equal(JSON.stringify(events.get(customer.id)).includes(key!), false);
  const save = serializeWorld(game.exportWorld());
  assert.equal(save.includes(key!), false);
  const restored = new Game({ vibeTribe: true, world: parseWorld(save) });
  assert.equal(restored.studio.keyOwner(key!)?.house, house);
  assert.equal(
    send(resident.id, { ...draft, proposal: { ...studioFixture, title: 'Private revision' } })?.ok,
    true,
  );
  assert.equal(game.studio.view(customer.id).rooms.find((room) => room.house === house)?.proposal.title, studioFixture.title);
  assert.equal(send(resident.id, { action: 'submit', house })?.ok, true);
  assert.equal(
    send(admin.id, { action: 'review', house, revision: original.revision, approve: true })?.ok,
    false,
  );
  const revision = game.studio.view(admin.id).review[0].revision;
  assert.equal(
    send(admin.id, { action: 'review', house, revision, approve: false, note: 'Revise the title.' })?.ok,
    true,
  );
  assert.equal(game.studio.view(resident.id).owned?.note, 'Revise the title.');
  assert.equal(send(resident.id, { action: 'revoke-key', house })?.ok, true);
  assert.equal(game.studio.keyOwner(key!), undefined);
});

test('the optional project link stays private until approval and persists across world restores', () => {
  const { game, resident, customer, admin, house, send } = setup();
  const save = (projectUrl: unknown) =>
    send(resident.id, { action: 'save-draft', house, proposal: { ...studioFixture, projectUrl } });
  for (const unsafe of [
    '', null, 42, 'http://example.org', 'javascript:void(0)', '//example.org',
    'https:///example.org', 'https://name:password@example.org', 'https://@example.org',
    'https://example.org/a b', 'https://example.org/a\nb', 'https://example.org\\another.org',
    'https://example.org/' + 'a'.repeat(STUDIO_PROJECT_URL_LIMIT),
  ]) {
    assert.equal(save(unsafe)?.ok, false, String(unsafe));
  }
  const projectUrl = 'HTTPS://example.org/workshop?demo=true#preview';
  assert.equal(save(projectUrl)?.ok, true);
  assert.equal(game.studio.view(resident.id).owned?.draft?.projectUrl, projectUrl);
  assert.equal(send(resident.id, { action: 'submit', house })?.ok, true);
  let revision = game.studio.view(admin.id).review[0];
  assert.equal(revision.proposal.projectUrl, projectUrl);
  assert.equal(game.studio.published(house), undefined);
  assert.equal(JSON.stringify(game.studio.view(customer.id)).includes(projectUrl), false);
  const restore = () => new Game({ vibeTribe: true, world: parseWorld(serializeWorld(game.exportWorld())) });
  assert.equal(restore().studio.view(resident.id).owned?.draft?.projectUrl, projectUrl);
  assert.equal(send(admin.id, { action: 'review', house, revision: revision.revision, approve: true })?.ok, true);
  assert.equal(restore().studio.published(house)?.proposal.projectUrl, projectUrl);
  assert.equal(send(resident.id, { action: 'save-draft', house, proposal: studioFixture })?.ok, true);
  assert.equal(send(resident.id, { action: 'submit', house })?.ok, true);
  assert.equal(game.studio.published(house)?.proposal.projectUrl, projectUrl);
  revision = game.studio.view(admin.id).review[0];
  assert.equal(revision.proposal.projectUrl, undefined);
  assert.equal(send(admin.id, { action: 'review', house, revision: revision.revision, approve: true })?.ok, true);
  assert.deepEqual(restore().studio.published(house)?.proposal, studioFixture);
});

test('houses are hollow to the roof and approved Studio layouts persist as solid geometry', () => {
  for (const house of HOUSES) {
    const building = BUILDINGS.find((item) => item.id === house.id)!;
    const volume = studioVolume(house.id)!;
    const head = toWorld(building, 0, 1.65, 0);
    const ceiling = Math.min(...VIBE_BLOCKS.map((box) => rayBox(head, { x: 0, y: 1, z: 0 }, box) ?? Infinity));
    assert.ok(ceiling + head.y > volume.roof.eave, house.name);
    assert.ok(ceiling + head.y < volume.roof.eave + volume.roof.rise + 0.1, house.name);
  }
  const { game, resident, admin, customer, house, send } = setup();
  const building = BUILDINGS.find((item) => item.id === house)!;
  const wall = { x: 0, y: 2.58, z: 0, w: 4, h: 5, d: 0.25, color: '#e6b67d' };
  const proposal: StudioProposal = { ...studioFixture, layout: [wall] };
  const from = toWorld(building, 0, 1.6, 2);
  const to = toWorld(building, 0, 1.6, -2);
  const facing = { x: (to.x - from.x) / 4, y: 0, z: (to.z - from.z) / 4 };
  const trace = () => game.trace(from, facing, 4);
  const draft = { action: 'save-draft', house, proposal };
  assert.equal(send(resident.id, { ...draft, proposal: { ...proposal, layout: [{ ...wall, y: 60 }] } })?.ok, false);
  assert.equal(send(resident.id, { ...draft, proposal: { ...proposal, layout: [{ ...wall, z: building.d / 2 - 1 }] } })?.ok, false);
  assert.equal(send(resident.id, draft)?.ok, true);
  assert.equal(trace().t, 4);
  assert.equal(send(resident.id, { action: 'submit', house })?.ok, true);
  const revision = game.studio.view(admin.id).review[0].revision;
  Object.assign(customer, toWorld(building, 0, 0.08, 0));
  assert.equal(send(admin.id, { action: 'review', house, revision, approve: true })?.ok, false);
  Object.assign(customer, toWorld(building, -3, 0.08, 2));
  assert.equal(send(admin.id, { action: 'review', house, revision, approve: true })?.ok, true);
  assert.ok(trace().t < 2.1);
  const restored = new Game({ vibeTribe: true, world: parseWorld(serializeWorld(game.exportWorld())) });
  assert.deepEqual(restored.studio.published(house)?.proposal.layout, [wall]);
  assert.equal(restored.trace(from, facing, 4).t, trace().t);
});

test('market checkpoints reserve listed parts, roll back both wallets, settle offline and expire paid access', () => {
  const { game, resident, customer, house, door, send, now } = setup();
  for (const part of ['engine', 'transmission', 'chassis', 'wheels'])
    assert.equal(send(resident.id, { action: 'buy-parts', part, quantity: 1 })?.ok, true);
  assert.equal(
    send(resident.id, {
      action: 'list-item',
      item: { kind: 'part', part: 'engine' },
      quantity: 1,
      price: 400,
    })?.ok,
    true,
  );
  assert.equal(send(resident.id, { action: 'craft-car', house, name: 'District Compact' })?.ok, false);
  const engineOffer = game.studio.view(resident.id).listings[0];
  assert.equal(send(resident.id, { action: 'cancel-listing', listing: engineOffer.id })?.ok, true);
  assert.equal(send(resident.id, { action: 'craft-car', house, name: 'District Compact' })?.ok, true);
  const car = game.studio.view(resident.id).inventory.cars[0];
  assert.equal(
    send(resident.id, { action: 'list-item', item: { kind: 'car', car: car.id }, price: 450 })?.ok,
    true,
  );
  const listing = game.studio.view(customer.id).listings[0].id;
  const prior = customer.money,
    income = resident.money;
  game.onHouseClaim = () => {
    serializeWorld(game.exportWorld());
    throw new Error('simulated checkpoint failure');
  };
  assert.equal(send(customer.id, { action: 'buy-listing', listing })?.ok, false);
  assert.equal(customer.money, prior);
  assert.equal(resident.money, income);
  assert.ok(game.studio.ownsCar(resident.id, car.id));
  game.onHouseClaim = () => {
    serializeWorld(game.exportWorld());
  };
  assert.equal(send(resident.id, { action: 'list-rental', house, price: 100, days: 2 })?.ok, true);
  const rental = game.studio.view(customer.id).listings.find(({ kind }) => kind === 'rental')!;
  door.coowners = [];
  game.disconnect(resident.id);
  assert.equal(send(customer.id, { action: 'buy-listing', listing })?.ok, true);
  assert.equal(send(customer.id, { action: 'buy-listing', listing })?.ok, false);
  assert.equal(send(customer.id, { action: 'buy-listing', listing: rental.id })?.ok, true);
  assert.ok(game.studio.ownsCar(customer.id, car.id));
  assert.equal(customer.money, prior - 550);
  assert.equal([...game.profiles.values()].find(({ id }) => id === resident.id)?.money, income + 550);
  assert.equal(canEnterHouse(customer, door, now()), true);
  assert.equal(canEnterHouse(customer, door, now() + 2 * 86_400_000), false);
  const restored = new Game({ vibeTribe: true, world: parseWorld(serializeWorld(game.exportWorld())), now });
  assert.equal(restored.studio.ownsCar(customer.id, car.id), true);
  assert.equal(restored.doors.find(({ id }) => id === house)?.renter, customer.id);
});

test('owner-provided integration credentials stay in fixed destination headers; outbound clients produce validated proposals', async () => {
  const key = 'test-owner-key';
  const openai: typeof fetch = async (target, options) => {
    assert.equal(target, 'https://api.openai.com/v1/chat/completions');
    assert.equal(options?.redirect, 'manual');
    assert.equal(new Headers(options.headers).get('Authorization'), `Bearer ${key}`);
    assert.equal(String(options.body).includes(key), false);
    return Response.json({ choices: [{ message: { content: JSON.stringify(studioFixture) } }] });
  };
  assert.deepEqual(
    await generateStudioProposal({ kind: 'openai', apiKey: key }, 'Design a studio', '', openai),
    studioFixture,
  );
  const endpoint = 'https://studio-tools.example.com/mcp';
  const seen: string[] = [];
  const mcp: typeof fetch = async (target, options) => {
    assert.equal(target, endpoint);
    assert.equal(options?.redirect, 'manual');
    const request = JSON.parse(String(options?.body));
    const headers = new Headers(options?.headers);
    assert.equal(headers.get('Authorization'), `Bearer ${key}`);
    seen.push(request.method);
    if (request.method === 'initialize')
      return Response.json(
        { jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} } } },
        { headers: { 'MCP-Session-Id': 'session-review' } },
      );
    assert.equal(headers.get('MCP-Session-Id'), 'session-review');
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202 });
    assert.equal(request.params.name, 'vibe_room_proposal');
    return new Response(
      `event: message\ndata: ${JSON.stringify({ id: 2, result: { structuredContent: studioFixture } })}\n\n`,
      { headers: { 'Content-Type': 'text/event-stream' } },
    );
  };
  assert.deepEqual(
    await generateStudioProposal(
      { kind: 'mcp', url: endpoint, apiKey: key },
      'Design a studio',
      endpoint,
      mcp,
    ),
    studioFixture,
  );
  assert.deepEqual(seen, ['initialize', 'notifications/initialized', 'tools/call']);
  for (const url of [
    'http://127.0.0.1/mcp',
    'https://169.254.169.254/mcp',
    'https://localhost/mcp',
    'https://studio-tools.example.com:444/mcp',
    'https://someone@studio-tools.example.com/mcp',
    endpoint + '?other=current',
  ])
    await assert.rejects(
      generateStudioProposal({ kind: 'mcp', url }, 'Design a studio', url, mcp),
      /HTTPS MCP endpoint/,
    );
  const echo: typeof fetch = async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify({ ...studioFixture, description: key }) } }],
    });
  await assert.rejects(
    generateStudioProposal({ kind: 'openai', apiKey: key }, 'Design a studio', '', echo),
    /valid room proposal/,
  );
});

test('workshops generate parts one at a time, consume material, and transfer assembled designs with the car', async () => {
  const { game, resident, customer, house, send } = setup();
  const engine = { label: 'Market V8', variant: 'V8', color: '#72c6bd' };
  const openai: typeof fetch = async (target, init) => {
    assert.equal(target, 'https://api.openai.com/v1/chat/completions');
    const template = JSON.parse(JSON.parse(String(init?.body)).messages[0].content);
    assert.equal(template.part, 'engine');
    assert.ok(template.variants.includes('V8'));
    return Response.json({ choices: [{ message: { content: JSON.stringify(engine) } }] });
  };
  assert.deepEqual(
    await generateStudioPart(
      'engine',
      { kind: 'openai', apiKey: 'fixture-only' },
      'Design a cosmetic engine',
      '',
      openai,
    ),
    engine,
  );
  const endpoint = 'https://studio-tools.example.com/mcp';
  const mcp: typeof fetch = async (target, init) => {
    assert.equal(target, endpoint);
    const request = JSON.parse(String(init?.body));
    if (request.method === 'initialize')
      return Response.json({ id: 1, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} } } });
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202 });
    assert.equal(request.params.name, 'vibe_vehicle_part');
    return Response.json({ id: 2, result: { structuredContent: engine } });
  };
  assert.deepEqual(
    await generateStudioPart(
      'engine',
      { kind: 'mcp', url: endpoint },
      'Design a cosmetic engine',
      endpoint,
      mcp,
    ),
    engine,
  );
  assert.throws(() => game.studio.partGenerationTicket(resident.id, house, 'engine'), /guidebook/);
  assert.throws(() => game.studio.partGenerationTicket(customer.id, house, 'engine'), /owner/);
  assert.equal(send(resident.id, { action: 'buy-material', quantity: 8 })?.ok, true);
  for (const part of STUDIO_CAR_RECIPE) {
    assert.equal(send(resident.id, { action: 'buy-guide', part })?.ok, true);
    const proposal = {
      label: STUDIO_CRAFT_PARTS[part].name,
      variant: STUDIO_CRAFT_PARTS[part].variants[0],
      color: '#72c6bd',
    };
    assert.throws(
      () => game.studio.savePartDesign(resident.id, house, part, { ...proposal, horsepower: 500 }),
      /guidebook/,
    );
    const draft = game.studio.savePartDesign(resident.id, house, part, proposal);
    assert.equal(send(resident.id, { action: 'craft-part', house, designId: draft.id })?.ok, true);
  }
  const workshop = game.studio.view(resident.id).inventory.workshop;
  const ids = workshop.components.map(({ id }) => id);
  assert.equal(workshop.material, 0);
  assert.equal(game.studio.view(customer.id).owned, null);
  const component = workshop.components[1];
  const list = { action: 'list-item', item: { kind: 'component', component: component.id }, price: 100 };
  game.options.requireSellerPass = true;
  assert.match(send(resident.id, list)?.message ?? '', /seller pass/);
  game.options.requireSellerPass = false;
  assert.equal(send(resident.id, list)?.ok, true);
  assert.equal(
    send(resident.id, { action: 'craft-car', house, name: 'Night Market', components: ids })?.ok,
    false,
  );
  const offer = game.studio.view(customer.id).listings[0];
  assert.equal(offer.kind === 'component' && offer.component.id, component.id);
  assert.equal(send(customer.id, { action: 'buy-listing', listing: offer.id })?.ok, true);
  assert.deepEqual(game.studio.view(customer.id).inventory.workshop.components[0], component);
  assert.equal(send(customer.id, list)?.ok, true);
  assert.equal(
    send(resident.id, { action: 'buy-listing', listing: game.studio.view(resident.id).listings[0].id })?.ok,
    true,
  );
  assert.equal(
    send(resident.id, { action: 'craft-car', house, name: 'Night Market', components: ids.slice().reverse() })
      ?.ok,
    false,
  );
  assert.equal(
    send(resident.id, { action: 'craft-car', house, name: 'Night Market', components: ids })?.ok,
    true,
  );
  const car = game.studio.view(resident.id).inventory.cars[0];
  assert.deepEqual(
    car.components?.map(({ id }) => id),
    ids,
  );
  assert.equal(game.studio.view(resident.id).inventory.workshop.components.length, 0);
  assert.equal(
    send(resident.id, { action: 'list-item', item: { kind: 'car', car: car.id }, price: 500 })?.ok,
    true,
  );
  const listing = game.studio.view(customer.id).listings[0];
  assert.equal(send(customer.id, { action: 'buy-listing', listing: listing.id })?.ok, true);
  const restored = new Game({ vibeTribe: true, world: parseWorld(serializeWorld(game.exportWorld())) });
  assert.deepEqual(restored.studio.view(customer.id).inventory.cars[0].components, car.components);
});

test('workshop assembles and transfers each vehicle category with category-compatible designs', async () => {
  const { game, resident, customer, house, send } = setup();
  resident.money = 5000;
  for (const part of STUDIO_CAR_RECIPE)
    assert.equal(send(resident.id, { action: 'buy-guide', part })?.ok, true);
  for (let purchase = 0; purchase < 2; purchase++)
    assert.equal(send(resident.id, { action: 'buy-material', quantity: 16 })?.ok, true);
  const categories = Object.keys(STUDIO_VEHICLE_RECIPES) as StudioVehicleCategory[];
  const components = new Map<StudioVehicleCategory, string[]>();
  for (const category of categories) {
    for (const part of STUDIO_CAR_RECIPE) {
      const specification = STUDIO_VEHICLE_RECIPES[category].parts[part];
      const draft = game.studio.savePartDesign(
        resident.id,
        house,
        part,
        { label: specification.name, variant: specification.variants[0], color: '#72c6bd' },
        category,
      );
      assert.equal(send(resident.id, { action: 'craft-part', house, designId: draft.id })?.ok, true);
    }
    const workshop = game.studio.view(resident.id).inventory.workshop;
    components.set(
      category,
      workshop.components.filter((component) => component.category === category).map(({ id }) => id),
    );
  }
  assert.equal(game.studio.view(resident.id).owned?.partDrafts.length, 16);
  assert.equal(
    send(resident.id, {
      action: 'craft-car',
      house,
      name: 'Mixed',
      category: 'bike',
      components: components.get('car'),
    })?.ok,
    false,
  );
  assert.equal(
    send(resident.id, { action: 'craft-car', house, name: 'Stock shuttle', category: 'shuttle' })?.ok,
    false,
  );
  const scooterMotor = { label: 'Lantern Motor', variant: 'pulse', color: '#72c6bd' };
  const mockedProvider: typeof fetch = async (_target, init) => {
    const template = JSON.parse(JSON.parse(String(init?.body)).messages[0].content);
    assert.equal(template.category, 'scooter');
    assert.equal(template.name, 'Motor');
    return Response.json({ choices: [{ message: { content: JSON.stringify(scooterMotor) } }] });
  };
  assert.deepEqual(
    await generateStudioPart(
      'engine',
      { kind: 'openai', apiKey: 'mock-only-key' },
      'A lantern motor',
      '',
      mockedProvider,
      undefined,
      'scooter',
    ),
    scooterMotor,
  );
  for (const category of categories) {
    const name = STUDIO_VEHICLE_RECIPES[category].name;
    assert.equal(
      send(resident.id, { action: 'craft-car', house, name, category, components: components.get(category) })
        ?.ok,
      true,
    );
    const vehicle = game.studio.view(resident.id).inventory.cars.find((item) => item.category === category)!;
    assert.equal(game.studio.vehicleCategory(resident.id, vehicle.id), category);
    assert.equal(game.studio.ownsCar(resident.id, vehicle.id), category === 'car');
    assert.equal(
      send(resident.id, { action: 'list-item', item: { kind: 'car', car: vehicle.id }, price: 100 })?.ok,
      true,
    );
    const listing = game.studio.view(customer.id).listings[0];
    assert.equal(listing.kind === 'car' && listing.car.category, category);
    assert.equal(send(customer.id, { action: 'buy-listing', listing: listing.id })?.ok, true);
    assert.equal(game.studio.vehicleCategory(resident.id, vehicle.id), undefined);
    assert.equal(game.studio.vehicleCategory(customer.id, vehicle.id), category);
  }
  assert.equal(game.studio.view(resident.id).inventory.workshop.components.length, 0);
  const restore = new Game({ vibeTribe: true, world: parseWorld(serializeWorld(game.exportWorld())) });
  assert.deepEqual(
    restore.studio.view(customer.id).inventory.cars.map(({ category }) => category),
    categories,
  );
  assert.equal(restore.studio.hasVehicleCategory(customer.id, 'shuttle'), true);
});

function testPng(transparent: boolean) {
  // CRCs are generated independently by Node's zlib.
  const part = (name: string, body: Buffer) => {
    const chunk = Buffer.alloc(body.length + 12);
    chunk.writeUInt32BE(body.length);
    chunk.write(name, 4);
    body.copy(chunk, 8);
    chunk.writeUInt32BE(crc32(chunk.subarray(4, chunk.length - 4)), chunk.length - 4);
    return chunk;
  };
  return Buffer.concat([
    Buffer.from('iVBORw0KGgo=', 'base64'),
    part('IHDR', Buffer.from([0, 0, 0, 2, 0, 0, 0, 1, 8, 6, 0, 0, 0])),
    part('IDAT', deflateSync(Buffer.from([0, 20, 0, 0, 255, 0, 0, 0, transparent ? 0 : 255]))),
    part('IEND', Buffer.alloc(0)),
  ]);
}

test(
  'real Worker exposes read-only source and queues MCP, REST and PNG drafts for private admin review',
  { timeout: 120_000 },
  async () => {
    const game = new Game({ vibeTribe: true });
    const owner = game.join('Studio Owner');
    const admin = game.join('Studio Admin');
    [...game.profiles.values()].find(({ id }) => id === admin.player.id)!.account = account;
    const stranger = game.join('Studio Visitor');
    const house = HOUSES[0].id;
    game.doors.find(({ id }) => id === house)!.owner = owner.player.id;
    const app = await startTestWorker({ vars: { VIBE_TRIBE: '1', DISTRICT_ADMIN_PROFILE: admin.player.id } });
    const sockets: WebSocket[] = [];
    const wait = <T>(ws: WebSocket, type: string, action?: string) =>
      new Promise<T>((resolve, reject) => {
        const message = (raw: Buffer) => {
          const data = JSON.parse(raw.toString());
          if (data.type !== type || (action && data.action !== action)) return;
          clearTimeout(timer);
          ws.off('message', message);
          resolve(data);
        };
        const timer = setTimeout(() => {
          ws.off('message', message);
          reject(new Error(`Timed out waiting for ${type}${action ? ' (' + action + ')' : ''}`));
        }, 7000);
        ws.on('message', message);
      });
    const join = async (resident: typeof owner) => {
      const ws = new WebSocket(app.base.replace('http:', 'ws:') + '/ws');
      sockets.push(ws);
      await once(ws, 'open');
      const welcome = wait(ws, 'welcome');
      ws.send(JSON.stringify({ type: 'join', token: resident.token, name: resident.player.name }));
      await welcome;
      return ws;
    };
    const lastReply = new WeakMap<WebSocket, number>();
    const send = async (ws: WebSocket, action: string, extra = {}) => {
      // The game rate-limits a resident's Studio writes less than 180 ms apart.
      // Pace repeated commands from the last acknowledgement so fast local HTTP is safe.
      const previous = lastReply.get(ws);
      if (previous !== undefined) {
        const remaining = 200 - (performance.now() - previous);
        if (remaining > 0) await delay(Math.ceil(remaining));
      }
      const result = wait<Extract<StudioServerMessage, { type: 'studio-result' }>>(
        ws,
        'studio-result',
        action,
      );
      ws.send(JSON.stringify({ type: 'studio', action, house, ...extra }));
      const reply = await result;
      lastReply.set(ws, performance.now());
      return reply;
    };
    const get = (path: string, token?: string, init?: RequestInit) =>
      fetch(app.base + path, {
        ...init,
        headers: {
          ...(init?.headers ?? {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    const profile = `/api/studio/profiles/${house}`;
    try {
      await app.restore(game.exportWorld());
      const ownerSocket = await join(owner);
      const adminSocket = await join(admin);
      const visitorSocket = await join(stranger);
      assert.equal((await get('/api/studio/source')).status, 401);
      assert.equal((await get('/server/.generated/studio-source.snapshot.txt')).status, 404);
      assert.equal((await get('/api/studio')).status, 401);
      assert.equal((await get('/vibe-tribe-room-template.pdf')).status, 401);
      assert.equal((await get(profile)).status, 404);
      assert.equal((await send(adminSocket, 'issue-key')).ok, false);
      const issued = await send(ownerSocket, 'issue-key');
      assert.equal(issued.ok, true);
      assert.ok(issued.apiKey);
      const key = issued.apiKey;
      const json = { 'Content-Type': 'application/json' };
      const mcp = (method: string, params: object = {}, id?: number) =>
        get('/api/studio/mcp', key, {
          method: 'POST',
          headers: { ...json, Accept: 'application/json, text/event-stream' },
          body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
        });
      const manifest = await (await get('/api/studio/source', key)).json();
      for (const path of ['client/ui.ts', 'server/worker.ts', 'shared/vibe-studio.ts', 'index.html'])
        assert.ok(manifest.files.includes(path));
      assert.ok(manifest.files.every((path: string) => !path.split('/').some((part) => part.startsWith('.'))));
      assert.equal((await get('/api/studio/source/.dev.vars', key)).status, 404);
      assert.equal((await get('/api/studio/source/server%2Fworker.ts', key, { method: 'PUT' })).status, 405);
      const workerCode = await get('/api/studio/source/server%2Fworker.ts', key);
      assert.match(workerCode.headers.get('Content-Type') ?? '', /^text\/plain/);
      assert.match(await workerCode.text(), /class World extends DurableObject/);
      const template = await (await get('/api/studio', key)).json();
      assert.match(template.rules, /read-only/);
      assert.match(template.rules, /projectUrl/);
      assert.equal(template.template.artSheet, '/vibe-tribe-room-template.pdf');
      const pdf = await get(template.template.artSheet, key);
      assert.equal(pdf.headers.get('Content-Type'), 'application/pdf');
      assert.match(pdf.headers.get('Content-Disposition') ?? '', /attachment/);
      assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
      assert.deepEqual(template.template.layout.volume, studioVolume(house));
      const negotiated = await (await mcp('initialize', { protocolVersion: '2025-06-18' }, 1)).json();
      assert.equal(negotiated.result.protocolVersion, '2025-06-18');
      assert.match(negotiated.result.instructions, /read-only reference/);
      assert.equal((await mcp('notifications/initialized')).status, 202);
      const tools = await (await mcp('tools/list', {}, 2)).json();
      const saveTool = tools.result.tools.find(({ name }: { name: string }) => name === 'save_room_draft');
      assert.equal(saveTool.inputSchema.properties.projectUrl.maxLength, STUDIO_PROJECT_URL_LIMIT);
      assert.equal(saveTool.inputSchema.required.includes('projectUrl'), false);
      assert.equal(tools.result.tools.find(({ name }: { name: string }) => name === 'read_project_file').annotations.readOnlyHint, true);
      const listed = await (await mcp('tools/call', { name: 'list_project_files' }, 3)).json();
      assert.deepEqual(listed.result.structuredContent.files, manifest.files);
      const source = await (await mcp('tools/call', {
        name: 'read_project_file', arguments: { path: 'client/ui.ts', startLine: 1, lineCount: 3 },
      }, 4)).json();
      assert.equal(source.result.structuredContent.endLine, 3);
      assert.match(source.result.structuredContent.text, /browserStorage/);
      const outside = await (await mcp('tools/call', {
        name: 'read_project_file', arguments: { path: '../.dev.vars' },
      }, 5)).json();
      assert.equal(outside.result.isError, true);
      const unknownTool = await (await mcp('tools/call', { name: 'write_project_file' }, 6)).json();
      assert.equal(unknownTool.error.code, -32602);
      const firstReview = wait<Extract<StudioServerMessage, { type: 'studio-state' }>>(adminSocket, 'studio-state');
      const adminNotice = wait<{ text: string }>(adminSocket, 'notice');
      const firstLink = 'https://example.org/wren';
      const saved = await (
        await mcp('tools/call', {
          name: 'save_room_draft',
          arguments: { ...studioFixture, projectUrl: firstLink },
        }, 7)
      ).json();
      assert.equal(saved.result.structuredContent.status, 'submitted');
      assert.match((await adminNotice).text, /awaiting your approval/);
      const firstDraft = (await firstReview).studio.review[0];
      assert.equal(firstDraft.proposal.projectUrl, firstLink);
      const first = firstDraft.revision;
      assert.equal((await get(profile)).status, 404);
      assert.equal((await send(visitorSocket, 'review', { approve: true, revision: first })).ok, false);
      assert.equal((await get('/api/studio', key, {
        method: 'POST', headers: json, body: JSON.stringify({ action: 'approve', revision: first }),
      })).status, 400);
      const revision = {
        ...studioFixture,
        title: 'Wren Motor Works',
        projectUrl: 'https://example.org/motor-works',
        layout: [{ x: -3, y: 2.08, z: 0, w: 2, h: 4, d: 0.25, color: '#766149' }],
      };
      const secondReview = wait<Extract<StudioServerMessage, { type: 'studio-state' }>>(adminSocket, 'studio-state');
      const rest = await get('/api/studio', key, {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ action: 'save-draft', proposal: revision }),
      });
      assert.equal(rest.status, 200);
      const { workspace } = await rest.json();
      assert.equal(workspace.status, 'submitted');
      assert.equal(workspace.draft.projectUrl, revision.projectUrl);
      const second = (await secondReview).studio.review[0].revision;
      assert.notEqual(second, first);
      const stale = await send(adminSocket, 'review', { approve: true, revision: first });
      assert.equal(stale.ok, false);
      assert.match(stale.message, /newer draft/);
      const image = (transparent: boolean) =>
        get('/api/studio/image', key, {
          method: 'POST',
          headers: { 'Content-Type': 'image/png' },
          body: Uint8Array.from(testPng(transparent)),
        });
      assert.equal((await image(false)).status, 400);
      const awaitingReview = wait<Extract<StudioServerMessage, { type: 'studio-state' }>>(adminSocket, 'studio-state');
      const upload = await image(true);
      assert.equal(upload.status, 200);
      assert.deepEqual(await upload.json(), { house, status: 'submitted', hasImage: true });
      const latest = (await awaitingReview).studio.review[0];
      assert.notEqual(latest.revision, second);
      assert.equal(latest.proposal.projectUrl, revision.projectUrl);
      assert.equal((await get(profile + '/image')).status, 404);
      const preview = `/api/studio/image/${house}`;
      assert.equal((await get(preview, stranger.token)).status, 404);
      assert.equal((await get(preview, owner.token)).status, 200);
      const submitted = await (await mcp('tools/call', { name: 'submit_room_draft' }, 8)).json();
      assert.equal(submitted.result.structuredContent.status, 'submitted');
      assert.equal((await get(preview, admin.token)).status, 200);
      assert.equal((await get(profile)).status, 404);
      assert.equal(
        (
          await send(adminSocket, 'review', {
            approve: true,
            revision: latest.revision,
          })
        ).ok,
        true,
      );
      const published = await (await get(profile)).json();
      assert.equal(published.proposal.title, revision.title);
      assert.equal(published.proposal.projectUrl, revision.projectUrl);
      assert.equal(published.profileUrl, `/profile.html?room=${house}`);
      assert.equal((await get(published.imageUrl)).headers.get('content-type'), 'image/png');
      assert.equal(JSON.stringify(await app.world()).includes(key), false);
      assert.equal((await send(ownerSocket, 'revoke-key')).ok, true);
      assert.equal((await get('/api/studio/source', key)).status, 401);
    } finally {
      sockets.forEach((ws) => ws.close());
      await app.close();
    }
  },
);
