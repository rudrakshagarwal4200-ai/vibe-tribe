// Verify the real, room-scoped MCP transport, including reconnecting after offline work.
// This always starts a disposable local Worker. It accepts no remote URL or credentials.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket, type RawData } from 'ws';
import { startLocalWorker } from './worker-local.ts';
import { BRAND_ROOMS, type ShowcaseRoomId } from '../shared/showcase.ts';
import { SHOWCASE_INTERIORS } from '../shared/showcase-interiors.ts';
import type { StudioProposal, StudioRoom, StudioView } from '../shared/vibe-studio.ts';

type Proposals = Record<ShowcaseRoomId, StudioProposal>;
type Event = {
  type: string;
  action?: string;
  ok?: boolean;
  message?: string;
  apiKey?: string;
  admin?: boolean;
  id?: string;
  studio?: StudioView;
};
type Draft = { house: string; status: string; proposal: StudioProposal; published: StudioRoom };
type Template = {
  house: string;
  template: {
    project: { url: string };
    layout: { volume: { width: number; depth: number }; maximumBlocks: number };
  };
};
const version = '2025-11-25',
  args = process.argv.slice(2);
const option = (key: string) => {
  const n = args.indexOf(key);
  return n === -1 ? undefined : args[n + 1];
};
const source = option('--input'),
  destination = option('--export');
const proposals: Proposals = source ? JSON.parse(await readFile(source, 'utf8')) : SHOWCASE_INTERIORS;
const username = 'showcase_fixture',
  identity = randomUUID(),
  password = randomBytes(24).toString('hex'),
  salt = randomBytes(16).toString('hex');
const passwordHash = [
  'scrypt',
  32768,
  8,
  3,
  salt,
  scryptSync(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }).toString('hex'),
].join('$');
const app = await startLocalWorker({
  vars: {
    VIBE_TRIBE: '1',
    DISTRICT_ADMIN_PROFILE: identity,
    DISTRICT_ADMIN_USERNAME: username,
    DISTRICT_ADMIN_PASSWORD_HASH: passwordHash,
  },
});
let ws: WebSocket | undefined, heartbeat: ReturnType<typeof setInterval> | undefined;
const disconnect = async () => {
  if (heartbeat) clearInterval(heartbeat);
  if (ws?.readyState === WebSocket.OPEN) {
    const closed = once(ws, 'close');
    ws.close();
    await closed;
  }
  ws = undefined;
};
try {
  const login = await fetch(app.base + '/api/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'login', username, password }),
  });
  assert.ok(login.ok, 'Local curator sign-in: HTTP ' + login.status);
  const { token } = (await login.json()) as { token: string };
  async function connect() {
    await disconnect();
    const sock = (ws = new WebSocket(app.base.replace('http:', 'ws:') + '/ws'));
    await once(sock, 'open');
    const wait = (kind: string, match: (e: Event) => boolean) =>
      new Promise<Event>((resolve, reject) => {
        if (sock.readyState !== WebSocket.OPEN) {
          reject(new Error('Curator disconnected before ' + kind));
          return;
        }
        const cleanup = () => {
          clearTimeout(timer);
          sock.off('message', read);
          sock.off('close', closed);
        };
        const closed = (code: number, r: Buffer) => {
          cleanup();
          reject(
            new Error('Curator disconnected during ' + kind + ': ' + code + ' ' + r.toString().slice(0, 100)),
          );
        };
        const read = (d: RawData) => {
          const e = JSON.parse(d.toString()) as Event;
          if (match(e)) {
            cleanup();
            resolve(e);
          }
        };
        const timer = setTimeout(() => {
          cleanup();
          reject(new Error('Timed out waiting for ' + kind));
        }, 60_000);
        sock.on('message', read);
        sock.on('close', closed);
      });
    const ready = Promise.all([
      wait('identity', (e) => e.type === 'welcome'),
      wait('fresh studio state', (e) => e.type === 'studio-state'),
    ]);
    sock.send(JSON.stringify({ type: 'join', account: true, name: username, token }));
    const ping = () => {
      if (sock.readyState === WebSocket.OPEN)
        sock.send(JSON.stringify({ type: 'ping', time: Date.now(), background: true }));
    };
    ping();
    heartbeat = setInterval(ping, 2500);
    const [welcome, state] = await ready;
    assert.ok(welcome.admin);
    assert.equal(welcome.id, identity);
    let ack = Date.now();
    return {
      view: state.studio!,
      async action(house: string, action: string, extra: object = {}) {
        // Pace from the previous acknowledgment to respect the game's 180 ms input cooldown.
        const gap = 320 - (Date.now() - ack);
        if (gap > 0) await delay(gap);
        const reading = wait(house + ' ' + action, (e) => e.type === 'studio-result' && e.action === action);
        sock.send(JSON.stringify({ type: 'studio', house, action, ...extra }));
        const e = await reading;
        ack = Date.now();
        assert.ok(e.ok, house + ' ' + action + ': ' + e.message);
        return e;
      },
    };
  }
  const endpoint = app.base + '/api/studio/mcp',
    keys = new Map<string, string>();
  let curator = await connect();
  for (const room of BRAND_ROOMS) {
    const key = (await curator.action(room.id, 'issue-key')).apiKey;
    assert.ok(key);
    keys.set(room.id, key);
  }
  await disconnect();
  console.log('10 scoped keys issued; gameplay disconnected. Editing through MCP only.');
  let id = 0;
  const post = (key: string, method: string, params: object, notify = false) =>
    fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': version,
      },
      body: JSON.stringify({ jsonrpc: '2.0', ...(!notify ? { id: ++id } : {}), method, params }),
    });
  const saved = {} as Proposals;
  for (const room of BRAND_ROOMS) {
    const key = keys.get(room.id)!;
    const rpc = async <T>(method: string, params: object): Promise<T> => {
      const res = await post(key, method, params);
      assert.ok(res.ok, room.id + ' ' + method + ': HTTP ' + res.status);
      const pkt = (await res.json()) as { id: number; result: T; error?: { message: string } };
      assert.equal(pkt.id, id);
      assert.ok(!pkt.error, pkt.error?.message);
      return pkt.result;
    };
    const tool = async <T>(name: string, args: object = {}): Promise<T> => {
      const result = await rpc<{ structuredContent: T; isError?: boolean; content: { text: string }[] }>(
        'tools/call',
        { name, arguments: args },
      );
      assert.ok(!result.isError, room.id + ' ' + name + ': ' + result.content[0]?.text);
      return result.structuredContent;
    };
    const negotiated = await rpc<{ protocolVersion: string }>('initialize', {
      protocolVersion: version,
      capabilities: {},
      clientInfo: { name: 'Vibe Tribe local exhibit builder', version: '1' },
    });
    assert.equal(negotiated.protocolVersion, version);
    assert.equal((await post(key, 'notifications/initialized', {}, true)).status, 202);
    const list = await rpc<{ tools: { name: string }[] }>('tools/list', {});
    for (const n of ['room_template', 'save_room_draft', 'get_room_draft'])
      assert.ok(list.tools.some((t) => t.name === n));
    const blueprint = await tool<Template>('room_template');
    assert.equal(blueprint.house, room.id);
    assert.equal(blueprint.template.project.url, room.url);
    assert.equal(blueprint.template.layout.volume.width, room.width - 0.8);
    assert.equal(blueprint.template.layout.volume.depth, room.depth - 0.8);
    const proposal = { ...proposals[room.id], projectUrl: blueprint.template.project.url };
    assert.ok(proposal.layout && proposal.layout.length <= blueprint.template.layout.maximumBlocks);
    const before = (await tool<Draft>('get_room_draft')).published;
    const submitted = await tool<{ house: string; status: string }>('save_room_draft', proposal);
    assert.equal(submitted.status, 'submitted');
    assert.equal(submitted.house, room.id);
    const readback = await tool<Draft>('get_room_draft');
    assert.equal(readback.status, 'submitted');
    assert.equal(readback.house, room.id);
    assert.deepEqual(readback.proposal, proposal);
    assert.deepEqual(readback.published, before);
    saved[room.id] = readback.proposal;
    console.log(room.id + ': private template/save/read-back OK (' + proposal.layout.length + ' solids)');
  }
  curator = await connect();
  const queue = new Map(curator.view.review.map((room) => [room.house, room]));
  assert.equal(queue.size, BRAND_ROOMS.length);
  for (const room of BRAND_ROOMS) {
    const submission = queue.get(room.id);
    assert.ok(submission);
    assert.deepEqual(submission.proposal, saved[room.id]);
    await curator.action(room.id, 'review', { revision: submission.revision, approve: true });
    await curator.action(room.id, 'revoke-key');
  }
  await disconnect();
  for (const room of BRAND_ROOMS) {
    const res = await fetch(app.base + '/api/studio/profiles/' + room.id);
    assert.ok(res.ok);
    const published = (await res.json()) as StudioRoom;
    assert.equal(published.revision, queue.get(room.id)!.revision);
    assert.deepEqual(published.proposal, saved[room.id]);
    assert.equal((await post(keys.get(room.id)!, 'tools/list', {})).status, 401);
    saved[room.id] = published.proposal;
  }
  if (destination) await writeFile(destination, JSON.stringify(saved, null, 2) + '\n', { flag: 'wx' });
  console.log(
    '10/10 MCP scopes: private save, offline read-back, same-user reconnect, exact-revision approval, public read-back and scoped revocation verified.',
  );
} finally {
  await disconnect();
  await app.close();
}
