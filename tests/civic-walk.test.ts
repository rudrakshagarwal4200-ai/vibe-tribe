import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TownLife } from '../client/town-life.ts';
import { Game } from '../server/game.ts';
import { AIRFIELDS } from '../shared/air-travel.ts';
import { TICK_RATE } from '../shared/catalog.ts';
import { ISLAND_STREETS } from '../shared/island-venues.ts';
import { BUILDINGS, INITIAL_DOORS, JAIL, SPAWNS, districtAt, getStaticColliders, toWorld } from '../shared/map.ts';
import { eyes, idleInput, movePlayer, overlaps } from '../shared/movement.ts';
import { findLanding, SHUTTLE_STOPS } from '../shared/shuttle.ts';
import { ISLAND_PATHS, worldDeckContains } from '../shared/sky-district.ts';
import { townNpcAimHeight, townNpcFor, townNpcPose } from '../shared/town-life.ts';
import type { Vec3 } from '../shared/types.ts';

const ground = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const building = (id: string) => BUILDINGS.find(b => b.id === id)!;
const hall = building('police'), hospital = building('clinic'), prison = building('prison');
const at = (b: typeof hall, x: number, z: number) => toWorld(b, x, 0.08, z);

function visit() {
  let time = 1_796_461_200_000;
  const game = new Game({ vibeTribe: true, now: () => time });
  const { player } = game.join('Civic visitor');
  const dialogs: string[] = [];
  game.onEvent = (event, id) => {
    if (event.type === 'town-dialog' && id === player.id) dialogs.push(event.name);
  };
  const boxes = () => getStaticColliders(game.doors);
  const act = (action: string, target: string) => {
    time += 100;
    game.handle(player.id, { type: 'action', action, target });
  };
  function walk(...waypoints: Vec3[]) {
    const colliders = boxes();
    for (const dest of waypoints) {
      const gap = () => Math.hypot(player.x - dest.x, player.z - dest.z);
      const limit = Math.ceil((gap() / 3 + 2) * TICK_RATE);
      for (let i = 0; i < limit && gap() > 0.16; i++) {
        const yaw = Math.atan2(player.x - dest.x, player.z - dest.z);
        movePlayer(player, { ...idleInput(), forward: 1, yaw }, 1 / TICK_RATE, colliders, true);
        time += 1000 / TICK_RATE;
      }
      assert.ok(gap() <= 0.16, `Walk to ${dest.x}, ${dest.z} stopped at ${player.x}, ${player.z}`);
    }
  }
  function open(id: string) {
    act('interact', id);
    assert.equal(game.doors.find(d => d.id === id)?.open, true, id);
  }
  function talk(id: string, expected = true) {
    const npc = townNpcFor(id)!;
    const pose = townNpcPose(npc, time);
    const from = eyes(player);
    const dx = pose.x - from.x, dy = pose.y + townNpcAimHeight(npc) - from.y, dz = pose.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    const look = { x: dx / len, y: dy / len, z: dz / len };
    const prompt = TownLife.prototype.target(player, look, time, boxes());
    assert.equal(prompt?.id === id, expected, 'Look-at prompt: ' + id);
    dialogs.length = 0;
    act('town-talk', id);
    assert.deepEqual(dialogs, expected ? [npc.name] : [], 'Server conversation: ' + id);
  }
  return { game, player, act, open, walk, talk };
}

test('a resident can walk from Union Square to Mayor Sable, hospital reception and the dental clinic', () => {
  const { game, player, act, open, walk, talk } = visit();
  act('interact', hall.id);
  assert.equal(game.doors.find(d => d.id === hall.id)?.open, false);
  walk(ground(-5.5, 21), ground(-5.5, -16), ground(0, -19), at(hall, 0, 11.5));
  open(hall.id);
  walk(at(hall, 0, 5), at(hall, 3.15, 1.1));
  assert.equal(districtAt(player.x, player.z), 'City Hall');
  talk('mayor');
  walk(at(hall, 0, 5), at(hall, 0, 12), ground(0, -15), at(hospital, 0, 12));
  open(hospital.id);
  walk(at(hospital, 0, 6), at(hospital, -3.2, 3.4));
  talk('hospital-guide');
  walk(at(hospital, -3.3, -1.4));
  talk('nurse-mira');
  walk(at(hospital, 0, -0.9), at(hospital, 4.5, -0.9), at(hospital, 8.6, -2.6));
  assert.equal(districtAt(player.x, player.z), 'Union Hospital · Dental Clinic');
  talk('dentist');
  assert.deepEqual(game.exportProfiles()[0].townQuests, { 'civic-dispatch': 2, 'clinic-supplies': 1 });
  for (const point of [at(hospital, 10.95, -4.7), at(hospital, 8.6, -1.6), toWorld(hospital, 8.6, 3.5, -4.7)]) {
    Object.assign(player, point);
    talk('dentist', false);
  }
});

test('the Southwatch aircraft, shuttle arrival and public prison entrance are separate', () => {
  const { game, player, act, open, walk, talk } = visit();
  const { gate, aircraft } = AIRFIELDS.find(field => field.id === 'prison')!;
  const stop = SHUTTLE_STOPS.find(stop => stop.id === 'island:prison')!;
  const boxes = getStaticColliders(INITIAL_DOORS);
  assert.deepEqual(findLanding(stop.anchor, boxes), gate);
  // The aircraft spans 6.8 m across the wings, including its navigation lights.
  const radius = 3.55;
  assert.ok(worldDeckContains(aircraft.x, aircraft.z, radius));
  assert.ok(!boxes.some(box => overlaps(aircraft, box, 2, radius)));
  assert.ok(![...ISLAND_STREETS, ...ISLAND_PATHS].some(([x, z, w, d]) =>
    Math.abs(aircraft.x - x) < w / 2 + radius && Math.abs(aircraft.z - z) < d / 2 + radius));
  Object.assign(player, gate);
  walk(ground(gate.x, 211.5), ground(prison.x, 211.5), at(prison, 0, 11));
  open(prison.id);
  walk(at(prison, 0, 5), at(prison, -6, 1), at(prison, -6, -0.9));
  assert.equal(districtAt(player.x, player.z), 'Southwatch Prison');
  act('interact', 'cell');
  const cell = game.doors.find(d => d.id === 'cell')!;
  assert.equal(districtAt(cell.x, cell.z), 'Southwatch Prison');
  assert.equal(cell.locked, true);
  assert.equal(cell.open, false);
  talk('mayor', false);
});

test('a Vibe resident returning from legacy custody starts free at Union Square', () => {
  const legacy = new Game();
  const { player, token } = legacy.join('Returning visitor');
  Object.assign(player, JAIL, { arrestedUntil: legacy.now() + 60_000 });
  legacy.disconnect(player.id);
  const vibe = new Game({ vibeTribe: true, profiles: legacy.exportProfiles() });
  const resumed = vibe.join(player.name, token).player;
  assert.equal(resumed.arrestedUntil, 0);
  assert.deepEqual({ x: resumed.x, y: resumed.y, z: resumed.z }, SPAWNS[0]);
  assert.equal(districtAt(resumed.x, resumed.z), 'Union Square');
});
