import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { startLocalWorker } from './worker-local.ts';

const port = Number(process.env.PORT || 8841);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
process.env.WRANGLER_LOG_PATH ??= resolve('.wrangler/district-preview.log');
const vars: Record<string, string> = { VIBE_TRIBE: '1', SERVER_NAME: 'Vibe Tribe · District preview' };
// Only explicitly selected local settings are forwarded. The disposable MCP verifier uses its own identity.
const curator = ['PROFILE', 'USERNAME', 'PASSWORD_HASH'] as const;
if (curator.some(key => process.env['VIBE_PREVIEW_ADMIN_' + key])) {
  for (const key of curator) {
    const value = process.env['VIBE_PREVIEW_ADMIN_' + key];
    if (!value) throw new Error('Set all three VIBE_PREVIEW_ADMIN values to enable a district curator.');
    vars['DISTRICT_ADMIN_' + key] = value;
  }
}
if (process.env.VIBE_PREVIEW_MCP_ENDPOINTS) vars.STUDIO_MCP_ENDPOINTS = process.env.VIBE_PREVIEW_MCP_ENDPOINTS;
// Vite replaces dist during a rebuild. Give each running preview its own complete client.
const scratch = resolve('.wrangler');
await mkdir(scratch, { recursive: true });
const client = await mkdtemp(join(scratch, 'district-client-'));
let worker: Awaited<ReturnType<typeof startLocalWorker>> | undefined;
try {
  await cp(resolve('dist'), client, { recursive: true });
  const html = await readFile(join(client, 'index.html'), 'utf8');
  const entry = html.match(/src="(\/assets\/main-[\w-]+\.js)"/)?.[1];
  if (!entry) throw new Error('Build the district client before starting the preview.');
  worker = await startLocalWorker({ port, persistTo: resolve(scratch, 'district-preview'), vars, assetDirectory: client });
  const page = await fetch(worker.base);
  if (!page.ok || !(await page.text()).includes(entry) ||
      !(await fetch(worker.base + entry, { method: 'HEAD' })).ok) throw new Error('The preview did not serve its built client.');
  console.log('Vibe Tribe district preview: ' + worker.base);
  await new Promise<void>(done => {
    const stop = () => done();
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
} finally {
  try { await worker?.close(); }
  finally { if (dirname(client) === scratch) await rm(client, { recursive: true, force: true }); }
}
