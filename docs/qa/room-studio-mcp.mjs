// From the release checkout after npm ci and npm run build:
//   node --import tsx docs/qa/room-studio-mcp.mjs <sdk-prefix>
// sdk-prefix is a local folder with node_modules/@modelcontextprotocol/sdk (validated: 1.32.2).
// For the PDF, transparent PNG and exact-revision approval flow on a disposable Worker, also run:
//   node --import tsx --test --test-name-pattern="real Worker exposes" tests/vibe-studio.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { on, once } from 'node:events';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { Game } from '../../server/game.ts';
import { HOUSES } from '../../shared/map.ts';
import { startTestWorker } from '../../tests/support/worker.ts';

const requireSdk = createRequire(resolve(process.argv[2] ?? '.', 'package.json'));
const { Client } = requireSdk('@modelcontextprotocol/sdk/client');
const { StreamableHTTPClientTransport } = requireSdk('@modelcontextprotocol/sdk/client/streamableHttp.js');

async function exchange(socket, request, type) {
  const replies = on(socket, 'message', { signal: AbortSignal.timeout(15_000), close: ['close'] });
  socket.send(JSON.stringify(request));
  for await (const [raw] of replies) {
    const reply = JSON.parse(raw.toString());
    if (reply.type === type && (!request.action || reply.action === request.action)) return reply;
  }
  throw new Error(`Socket closed before receiving ${type}`);
}

const game = new Game({ vibeTribe: true });
const owner = game.join('SDK Resident');
const house = HOUSES[0].id;
game.doors.find((door) => door.id === house).owner = owner.player.id;
const client = new Client({ name: 'room-studio-local-check', version: '1' });
const app = await startTestWorker({ adminKey: randomUUID(), vars: { VIBE_TRIBE: '1' } });
let socket;
try {
  await app.restore(game.exportWorld());
  socket = new WebSocket(app.base.replace('http:', 'ws:') + '/ws');
  await once(socket, 'open', { signal: AbortSignal.timeout(15_000) });
  await exchange(socket, { type: 'join', name: owner.player.name, token: owner.token }, 'welcome');
  const roomAction = (action) => exchange(socket, { type: 'studio', action, house }, 'studio-result');
  const { ok, apiKey } = await roomAction('issue-key');
  assert.ok(ok && apiKey, 'Owner did not receive a room key');

  const transport = new StreamableHTTPClientTransport(new URL('/api/studio/mcp', app.base), {
    requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
  });
  await client.connect(transport);
  assert.equal(client.getServerVersion()?.name, 'Vibe Tribe Room Studio');
  const names = (await client.listTools()).tools.map((tool) => tool.name);
  for (const name of [
    'room_template',
    'get_room_draft',
    'save_room_draft',
    'submit_room_draft',
    'list_project_files',
    'read_project_file',
  ])
    assert.ok(names.includes(name), `Missing tool: ${name}`);
  const call = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError && result.structuredContent, `${name} did not return structured content`);
    return result.structuredContent;
  };
  const template = await call('room_template');
  assert.equal(template.house, house);
  assert.ok(template.template.layout.volume.width > 0);
  assert.ok((await call('list_project_files')).files.includes('server/worker.ts'));
  assert.equal(
    (await call('read_project_file', { path: 'server/worker.ts', startLine: 1, lineCount: 2 })).endLine,
    2,
  );

  const proposal = {
    title: 'SDK Reading Room',
    description: 'A quiet seat by the wall.',
    decor: [{ slot: 'front-left', kind: 'sofa', color: '#72c6bd', label: 'Reading corner' }],
  };
  assert.equal((await call('save_room_draft', proposal)).status, 'submitted');
  const draft = await call('get_room_draft');
  assert.equal(draft.proposal.title, proposal.title);
  assert.deepEqual(draft.proposal.decor, proposal.decor);
  assert.equal((await fetch(new URL(`/api/studio/profiles/${house}`, app.base))).status, 404);

  await delay(200); // Leave enough time between the owner's two in-game Studio actions.
  assert.ok((await roomAction('revoke-key')).ok);
  await assert.rejects(() => client.callTool({ name: 'get_room_draft', arguments: {} }), { code: 401 });
  console.log(
    `MCP ${transport.protocolVersion}: ${names.length} tools; template, source, private furniture draft and revocation passed.`,
  );
} finally {
  socket?.terminate();
  try {
    await client.close();
  } finally {
    await app.close();
  }
}
