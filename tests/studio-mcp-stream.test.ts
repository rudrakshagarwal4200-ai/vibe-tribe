import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateStudioProposal } from '../server/studio-integrations.ts';

const endpoint = 'https://studio-tools.example.com/mcp';
const proposal = { title: 'Studio', description: 'A quiet room.', decor: [], layout: [] };

function streamedProposal(body: ReadableStream<Uint8Array>, signal?: AbortSignal) {
  const provider: typeof fetch = async (target, init) => {
    assert.equal(target, endpoint);
    const request = JSON.parse(String(init?.body));
    if (request.method === 'initialize')
      return Response.json({
        jsonrpc: '2.0',
        id: 1,
        result: { protocolVersion: '2025-06-18', capabilities: { tools: {} } },
      });
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202 });
    assert.equal(request.method, 'tools/call');
    assert.equal(request.params.name, 'vibe_room_proposal');
    return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
  };
  return generateStudioProposal({ kind: 'mcp', url: endpoint }, 'Design a room', endpoint, provider, signal);
}

test('MCP accepts SSE line endings independently of how the stream is chunked', async () => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of [
        ': keep-alive\r',
        '\n\r',
        '\n',
        'event: message\r',
        'data: {"jsonrpc":"2.0","id":2,\r',
        `data: "result":${JSON.stringify({ structuredContent: proposal })}}\r`,
        '\r',
      ])
        controller.enqueue(encoder.encode(part));
      controller.close();
    },
  });
  assert.deepEqual(await streamedProposal(stream), proposal);
});

test('disconnecting releases a pending MCP event stream', { timeout: 5000 }, async () => {
  const connection = new AbortController();
  let markReading!: () => void;
  const reading = new Promise<void>((resolve) => {
    markReading = resolve;
  });
  let canceled = false;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull() {
        markReading();
      },
      cancel() {
        canceled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const result = assert.rejects(
    streamedProposal(stream, connection.signal),
    /provider timed out or the connection closed/,
  );
  await reading;
  connection.abort();
  await result;
  assert.equal(canceled, true);
});
