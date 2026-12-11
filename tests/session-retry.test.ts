import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SessionRetry } from '../client/session-retry.ts';

function harness() {
  let next = 0;
  const active = new Map<number, () => void>(), delays: number[] = [];
  const retry = new SessionRetry((run, ms) => { delays.push(ms); active.set(++next, run); return next; }, id => { active.delete(id); });
  return { active, delays, retry };
}

test('established sessions keep a bounded retry rate through a long outage', () => {
  const { active, delays, retry } = harness();
  let attempts = 0;
  for (let i = 0; i < 24; i++) {
    retry.schedule(() => { attempts++; });
    assert.equal(active.size, 1);
    active.values().next().value!();
    assert.equal(active.size, 0);
  }
  assert.equal(attempts, 24);
  assert.deepEqual(delays.slice(0, 7), [500,1250,2500,5000,10000,18000,20000]);
  assert.ok(delays.slice(7).every(ms => ms === 20_000));
});

test('tab focus, network restoration, stale callbacks and sign-out cannot start duplicate or revoked retries', () => {
  const { active, delays, retry } = harness();
  let old = 0, current = 0;
  retry.schedule(() => { old++; });
  const stale = [...active.values()][0];
  retry.schedule(() => { current++; });
  const live = [...active.values()][0];
  stale(); retry.wake(); retry.wake(); live();
  assert.equal(old, 0); assert.equal(current, 1);
  retry.schedule(() => { current++; });
  const beforeLogout = [...active.values()][0];
  retry.reset(); retry.wake(); beforeLogout();
  assert.equal(active.size, 0); assert.equal(current, 1);
  retry.schedule(() => {});
  assert.equal(delays.at(-1), 500);
});
