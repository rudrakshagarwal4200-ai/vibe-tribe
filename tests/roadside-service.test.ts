import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { GAS_STATIONS, gasStationAt } from '../shared/roadside.ts';

for (const [label, heading, offset] of [
  ['leaves room for a parallel parked car', 0, -2.8],
  ['keeps the center free for delivery when a perpendicular car clears it', Math.PI / 2, 0],
] as const) test(`tow drop-off ${label}`, () => {
  let now = 10_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  function summonCar(name: string, x: number, z: number) {
    const { player } = game.join(name);
    game.handle(player.id, {
      type: 'economy', action: 'buy-npc', product: 'car', revision: game.economy.view(player.id)!.revision,
    });
    Object.assign(player, { x, y: 0, z, yaw: Math.PI, grounded: true });
    game.handle(player.id, { type: 'action', action: 'vehicle-summon', target: 'npc-car' });
    assert.ok(player.vehicle);
    return { player, vehicle: player.vehicle };
  }

  const station = GAS_STATIONS[1];
  const parked = summonCar('Parked driver', station.x, station.z + 3.2);
  parked.vehicle.heading = heading;
  const stalled = summonCar('Stranded driver', -4, 63);
  stalled.vehicle.fuel = 0;
  now += 100;
  game.handle(stalled.player.id, { type: 'action', action: 'vehicle-tow' });
  assert.equal(stalled.vehicle.service, 'tow-attach');

  now += 4500;
  game.step();
  assert.equal(stalled.vehicle.service, undefined);
  assert.equal(gasStationAt(stalled.player.x, stalled.player.z), station);
  assert.equal(stalled.player.z, station.z + offset);
  assert.equal(parked.player.z, station.z + 3.2);
});
