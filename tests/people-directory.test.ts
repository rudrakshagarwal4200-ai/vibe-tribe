import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { vibePresence } from '../client/people.ts';
import { Game } from '../server/game.ts';
import { SHOWCASE_ISLAND, SHOWCASE_PAD, SHOWCASE_SHUTTLE } from '../shared/showcase.ts';
import type { Snapshot } from '../shared/types.ts';

// The menu imports its stylesheet. This fixture exercises its real markup and actions without a browser.
register('data:text/javascript,' + encodeURIComponent(
  "export const load = (url, ctx, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx);",
));
const { UI } = await import('../client/ui.ts');

function fixture(vibeTribe: boolean, run: (ui: InstanceType<typeof UI>, state: Snapshot) => void) {
  const game = new Game({ vibeTribe, now: () => 100_000 });
  game.join('Alex');
  game.join('Morgan');
  const state = game.snapshot();
  const nodes = new Map<string, { innerHTML: string; value: string; textContent: string; style: object }>();
  const field = (id: string) => {
    if (!nodes.has(id)) nodes.set(id, { innerHTML: '', value: '', textContent: '', style: {} });
    return nodes.get(id)!;
  };
  const priorDoc = globalThis.document, priorElement = globalThis.HTMLElement;
  globalThis.document = { activeElement: null, querySelectorAll: () => [] } as unknown as Document;
  globalThis.HTMLElement = class {} as unknown as typeof HTMLElement;
  try {
    const ui: InstanceType<typeof UI> = Object.assign(Object.create(UI.prototype), {
      menu: 'players', playing: true, state, player: state.players[0], serverName: 'District & guests',
      contracts: [], houseRequests: [], root: { querySelectorAll: () => [] },
      el: field, input: field, text: (id: string, value: string) => { field(id).textContent = value; },
      studio: { render() {} }, services: { render() {} }, renderNavigation() {}, refreshVoiceControls() {}, drawMap() {},
    });
    run(ui, state);
  } finally {
    globalThis.document = priorDoc;
    globalThis.HTMLElement = priorElement;
  }
}

test('the open Vibe People menu updates public travel, preserves its actions and hides legacy roles', () => {
  fixture(true, (ui, state) => {
    const [self, other] = state.players;
    Object.assign(other, { x: 150, y: 0, z: 0, name: 'Morgan <Builder>', job: 'police', admin: true,
      jobTitle: 'Private title', wantedUntil: 120_000, arrestedUntil: 120_000 });
    ui.houseRequests = [{ resident: other.id, residentName: 'Morgan', house: 'a', houseName: 'Sample home' }];
    const update = () => { ui.update(state, self, 5); return ui.el('menu-content').innerHTML; };
    let html = update();
    for (const value of ['AREA', 'TRAVEL', 'Lantern Bridge', 'On foot', 'Morgan &lt;Builder&gt;', 'District &amp; guests',
      'Y or Enter', '/ooc', 'Meetup stall', 'hold V', 'house-accept', 'house-decline', 'wave', 'cheer', 'salute',
      `data-action="resident" data-target="${other.id}"`, `data-action="voice-mute" data-target="${other.id}"`,
      `data-voice-speaker="${other.id}"`]) assert.ok(html.includes(value), value);
    assert.ok(!html.includes(`data-action="resident" data-target="${self.id}"`));
    assert.doesNotMatch(html, /OCCUPATION|Private title|police|admin|custody|wanted|\/g\b/i);
    const key = ui.lastMenuKey;
    other.x += 0.5;
    update();
    assert.equal(ui.lastMenuKey, key, 'moving within a public area keeps the current menu controls');
    other.x = 185;
    other.vehicle = { car: 'npc-bike', heading: 0, speed: 0, lights: false };
    html = update();
    assert.ok(html.includes('Quest Island') && html.includes('On a bicycle'));
    Object.assign(other, { x: SHOWCASE_PAD.x, y: SHOWCASE_ISLAND.y, z: SHOWCASE_PAD.z, vehicle: null });
    assert.ok(update().includes(SHOWCASE_ISLAND.name));

    const context = ui.residentHtml(other.id);
    assert.match(context, /data-action="direct-message"/);
    assert.doesNotMatch(context, /job|police|admin|custody|wanted/i);
    let muted: string | undefined;
    ui.onVoice = (action, id) => { if (action === 'mute') muted = id; };
    ui.clickAction('voice-mute', other.id);
    assert.equal(muted, other.id);

    ui.meetupGroup = { host: self.id, name: 'Book club', stall: 0 };
    ui.input('chat-input').value = `/pm ${other.id} Save a seat`;
    ui.updateChatChannel();
    assert.equal(ui.el('chat-channel').textContent, 'TO Morgan <Builder> · LOGGED');
    ui.input('chat-input').value = 'Hi everyone';
    ui.updateChatChannel();
    assert.equal(ui.el('chat-channel').textContent, 'Book club');
  });
});

test('shuttle boarding, expedition seats and road vehicles have public travel labels', () => {
  fixture(true, (_ui, state) => {
    const [resident, other] = state.players;
    Object.assign(resident, { x: 0, y: 0, z: 0 });
    const craft = { owner: resident.id, house: 'private-home', phase: 'returning' as const, destination: null, x: 0, y: 0, z: 0, heading: 0 };
    state.shuttles = [craft];
    const status = () => vibePresence(state, resident);
    assert.deepEqual(status(), ['Union District', 'On foot']);
    state.shuttles[0].phase = 'boarded';
    assert.deepEqual(status(), ['Union District', 'Aboard shuttle']);
    state.shuttles[0].phase = 'flying';
    assert.deepEqual(status(), ['District shuttle', 'In flight']);
    state.shuttles = [{ ...craft, house: SHOWCASE_SHUTTLE, owner: SHOWCASE_SHUTTLE, phase: 'flying', riders: [resident.id] }];
    assert.deepEqual(status(), ['Showcase shuttle', 'In flight']);
    assert.equal(vibePresence(state, other)[1], 'On foot');
    state.shuttles = [];
    for (const [car, label] of [['npc-scooter', 'On a scooter'], ['car', 'In a car']]) {
      resident.vehicle = { car, heading: 0, speed: 0, lights: false };
      assert.equal(status()[1], label);
    }
    state.expedition = { ...state.expedition!, mode: 'sea', destination: 'sea',
      crew: [{ id: resident.id, seat: 0 }, { id: other.id, seat: 1 }] };
    assert.deepEqual(status(), ['Sea expedition', 'Aboard submarine']);
    assert.deepEqual(status(), vibePresence(state, other), 'the directory does not identify the pilot');
    state.expedition.destination = 'space';
    assert.deepEqual(status(), ['Space expedition', 'Aboard spacecraft']);
  });
});

test('a legacy snapshot retains job titles, status, and its job group chat hint', () => {
  fixture(false, (ui, state) => {
    Object.assign(state.players[1], { jobTitle: 'Observer', arrestedUntil: 125_000 });
    ui.renderMenu();
    const html = ui.el('menu-content').innerHTML;
    for (const value of ['OCCUPATION', 'Observer', 'In custody', '/g for your job group']) assert.ok(html.includes(value));
    assert.doesNotMatch(html, /<span>TRAVEL<\/span>|On foot/);
  });
});
