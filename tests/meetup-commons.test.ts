import assert from 'node:assert/strict';
import { test } from 'node:test';
import { islandTarget } from '../client/island-venues.ts';
import { Game } from '../server/game.ts';
import { MEETUP, MEETUP_STALLS } from '../shared/island-venues.ts';

test('the Commons interaction prompt and the server agree on all four claim boundaries', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const host = game.join('Host').player;
  const guest = game.join('Guest').player;
  Object.assign(guest, { x: MEETUP_STALLS[0].x, y: 0, z: MEETUP_STALLS[0].z });

  for (const [axis, span] of [['x', MEETUP.width], ['z', MEETUP.depth]] as const) {
    for (const direction of [-1, 1]) {
      for (const offset of [0.3, 0]) {
        Object.assign(host, { x: MEETUP.x, y: 0, z: MEETUP.z });
        host[axis] += direction * (span / 2 + offset);
        const boundary = `${axis}=${host[axis]}`;
        const expected = offset === 0;
        assert.equal(islandTarget(host)?.id === MEETUP.id, expected, `prompt at ${boundary}`);
        game.handle(host.id, { type: 'island', action: 'claim', stall: 0, name: 'Board games' });
        assert.equal(game.islands.groupFor(guest.id)?.host === host.id, expected, `claim at ${boundary}`);
        now += 500;
        if (expected) {
          game.handle(host.id, { type: 'island', action: 'release', stall: 0 });
          assert.equal(game.islands.groupFor(guest.id), undefined);
          now += 500;
        }
      }
    }
  }
});
