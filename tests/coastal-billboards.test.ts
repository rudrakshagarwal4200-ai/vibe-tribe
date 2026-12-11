import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import {
  BILLBOARD_BLOCKS,
  BILLBOARD_SITES,
  BILLBOARD_MAX_DAYS,
  makeBillboardCampaign,
  sampleBillboard,
} from '../shared/billboards.ts';
import { deckAt, BRIDGES } from '../shared/sky-district.ts';
import { VIBE_BLOCKS } from '../shared/map.ts';
import { onShowcase } from '../shared/showcase.ts';

const now = 1_797_000_000_000;
const draft = { brand: 'Coast Coffee', line: 'Take the scenic route.', theme: 'lagoon', days: 3 };
const first = BILLBOARD_SITES[0].id;
const day = 86_400_000;

test('billboards have fixed inventory and stay off bridge roadways', () => {
  assert.equal(new Set(BILLBOARD_SITES.map(({ id }) => id)).size, 7);
  for (const slot of BILLBOARD_SITES) {
    assert.ok(slot.base ? onShowcase(slot.x, slot.base, slot.z) : deckAt(slot.x, slot.z));
    assert.ok(
      !BRIDGES.some((bridge) => {
        const [forward, lateral] = bridge.axis === 'x' ? [slot.x, slot.z] : [slot.z, slot.x];
        return (
          forward > bridge.start - 0.5 && forward < bridge.end + 0.5 && Math.abs(lateral) < bridge.width / 2
        );
      }),
    );
  }
  assert.equal(BILLBOARD_BLOCKS.length, BILLBOARD_SITES.length * 2);
  for (const block of BILLBOARD_BLOCKS) {
    assert.ok(VIBE_BLOCKS.includes(block));
    assert.ok(block.y > 50 ? onShowcase(block.x, block.y, block.z) : deckAt(block.x, block.z));
    const intersections = VIBE_BLOCKS.filter(
      (other) =>
        other !== block &&
        !BILLBOARD_BLOCKS.includes(other) &&
        Math.abs(block.x - other.x) < (block.w + other.w) / 2 &&
        Math.abs(block.z - other.z) < (block.d + other.d) / 2 &&
        Math.abs(block.y - other.y) < (block.h + other.h) / 2 - 0.01,
    );
    assert.deepEqual(
      intersections,
      [],
      'post must be clear of existing walls and fixtures: ' + JSON.stringify(block),
    );
  }
  assert.equal(sampleBillboard(first, now), sampleBillboard(first, now));
  assert.notEqual(sampleBillboard(first, now), sampleBillboard(first, now + 38_000));
});

test('sponsor drafts require valid copy, theme and whole days', () => {
  assert.deepEqual(makeBillboardCampaign(first, draft, now), {
    site: first,
    brand: draft.brand,
    line: draft.line,
    theme: draft.theme,
    expiresAt: now + 3 * day,
  });
  for (const input of [
    { brand: ' ' },
    { line: '<i>hello</i>' },
    { line: 'Hello\nthere' },
    { brand: 'x'.repeat(37) },
    { theme: 'cyan' },
    { days: 0 },
    { days: '4' },
    { days: 2.5 },
    { days: BILLBOARD_MAX_DAYS + 1 },
  ])
    assert.equal(makeBillboardCampaign(first, { ...draft, ...input }, now), undefined);
});

test('only account admins can schedule, persist, renew, clear and expire campaigns', () => {
  let time = now;
  const base = new Game({ vibeTribe: true, now: () => time });
  const staff = base.join('Coastal Operator');
  const save = base.exportWorld();
  save.profiles.find((p) => p.id === staff.player.id)!.account = {
    username: 'coastal operator',
    passwordHash: 'scrypt$32768$8$3$' + '0'.repeat(32) + '$' + '0'.repeat(64),
  };
  const game = new Game({ vibeTribe: true, now: () => time, adminProfileId: staff.player.id, world: save });
  const admin = game.join('Coastal Operator', staff.token).player;
  const guest = game.join('Coastal Resident').player;
  const events: unknown[] = [];
  game.onEvent = (event, recipient) => events.push({ event, recipient });
  let checkpoints = 0;
  game.onHouseClaim = () => {
    checkpoints++;
  };
  const publish = {
    type: 'action',
    action: 'billboard-publish',
    target: first,
    value: JSON.stringify(draft),
  } as const;
  game.handle(guest.id, publish);
  assert.equal(checkpoints, 0);
  assert.match(JSON.stringify(events), /Only a district admin/);
  game.handle(admin.id, publish);
  assert.equal(checkpoints, 1);
  assert.match(JSON.stringify(events), /"type":"billboard-state"/);
  assert.deepEqual(game.exportWorld().billboards, [makeBillboardCampaign(first, draft, now)]);

  const saved = parseWorld(serializeWorld(game.exportWorld()));
  const restored = new Game({ vibeTribe: true, now: () => time, world: saved });
  assert.deepEqual(restored.exportWorld().billboards, game.exportWorld().billboards);
  assert.throws(
    () => serializeWorld({ ...saved, billboards: [...saved.billboards!, ...saved.billboards!] }),
    /Invalid saved billboard/,
  );

  time += 200;
  const renewal = { ...draft, line: 'A fresh pot every morning.', days: 5 };
  game.handle(admin.id, { ...publish, value: JSON.stringify(renewal) });
  assert.deepEqual(game.exportWorld().billboards, [makeBillboardCampaign(first, renewal, time)]);
  assert.equal(checkpoints, 2);
  time += 200;
  game.onHouseClaim = () => {
    throw new Error('fixture failure');
  };
  game.handle(admin.id, { ...publish, action: 'billboard-clear' });
  assert.equal(game.exportWorld().billboards?.length, 1);
  assert.match(JSON.stringify(events), /Try again/);
  time += 200;
  game.onHouseClaim = () => {
    checkpoints++;
  };
  game.handle(admin.id, { ...publish, action: 'billboard-clear' });
  assert.equal(game.exportWorld().billboards?.length, 0);
  assert.equal(checkpoints, 3);
  time = now + 3 * day;
  assert.equal(restored.exportWorld().billboards?.length, 0);
});
