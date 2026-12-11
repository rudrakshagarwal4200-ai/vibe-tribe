import { createHash } from 'node:crypto';
import { access, lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { WebSocket } from 'ws';
import { normalizeAccountUsername } from '../shared/account-name.ts';
import { ACCOUNT_PASSWORD_MIN } from '../shared/catalog.ts';
import { startLocalWorker } from './worker-local.ts';

const here = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(here));
const defaultDir = path.join(root, '.wrangler', 'owner-preview');
const markerName = '.vibe-tribe-owner-preview';
const markerText = 'Vibe Tribe local owner preview 1\n';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const usage = 'node --import tsx scripts/local-owner-preview.mjs [--setup-owner USERNAME] [--port 8786] [--state-dir DIRECTORY]';
class PreviewError extends Error {}
const fail = message => new PreviewError(message);

async function info(file) {
  try { return await lstat(file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
function listen(server, address) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(address, () => { server.off('error', reject); resolve(); });
  });
}
const closeServer = server => new Promise(resolve => server.close(resolve));

// The OS releases this lock even when a Windows background preview is killed.
async function lockDirectory(dir) {
  const canonical = await realpath(dir);
  const key = createHash('sha256').update(process.platform === 'win32' ? canonical.toLowerCase() : canonical).digest('hex').slice(0, 28);
  const name = 'vibe-tribe-owner-' + key;
  const address = process.platform === 'win32' ? '\\\\.\\pipe\\' + name
    : process.platform === 'linux' ? '\0' + name : path.join(tmpdir(), name + '.sock');
  const lock = createServer(socket => socket.destroy());
  try { await listen(lock, address); }
  catch { throw fail('This owner preview directory is already in use or could not be locked.'); }
  return () => closeServer(lock);
}

async function readConfig(dir, setup) {
  const names = await readdir(dir);
  const marker = path.join(dir, markerName);
  if (!names.includes(markerName)) {
    if (names.length) throw fail('Refusing to use a nonempty directory that was not created by this owner preview.');
    if (!setup) throw fail('No owner preview is configured here. Start with --setup-owner USERNAME.');
    await writeFile(marker, markerText, { flag: 'wx', mode: 0o600 });
  } else if (!(await lstat(marker)).isFile() || await readFile(marker, 'utf8') !== markerText) {
    throw fail('This directory does not have a valid owner preview marker.');
  }
  const file = path.join(dir, 'owner.json');
  const config = await info(file);
  if (config && setup) throw fail('This preview already has an owner. Start again without --setup-owner.');
  if (!config && !setup) throw fail('Owner setup is unfinished. Run --setup-owner with the original account.');
  const state = path.join(dir, 'state');
  const stateInfo = await info(state);
  if (stateInfo && !stateInfo.isDirectory()) throw fail('The preview state must be a regular directory.');
  if (!config) { await mkdir(state, { recursive: true, mode: 0o700 }); return; }
  if (!config.isFile() || config.size > 256) throw fail('The owner config is not a valid profile ID file.');
  if (!stateInfo || !(await readdir(state)).length) throw fail('The saved preview world is missing. Restore its matching state before starting.');
  let data;
  try { data = JSON.parse(await readFile(file, 'utf8')); } catch { /* reported without printing file contents */ }
  if (!data || Object.keys(data).length !== 1 || typeof data.ownerProfileId !== 'string' || !uuid.test(data.ownerProfileId)) throw fail('The owner config is not a valid profile ID file.');
  return data.ownerProfileId;
}

function hiddenPassword(input, signal) {
  signal.throwIfAborted();
  process.stderr.write('Owner account password (input hidden): ');
  // On a TTY readline handles editing in raw mode; its entire echo goes to a sink.
  // A pipe is also accepted so a parent can supply the secret through private stdin.
  const sink = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const rl = createInterface({ input, output: sink, terminal: input.isTTY === true, historySize: 0 });
  return new Promise((resolve, reject) => {
    const cancel = () => finish();
    const finish = value => {
      rl.off('close', cancel);
      signal.removeEventListener('abort', cancel);
      rl.close(); sink.end(); process.stderr.write('\n');
      if (typeof value !== 'string') reject(fail('Owner setup was cancelled before a password was entered.'));
      else if (value.length < ACCOUNT_PASSWORD_MIN || value.length > 128) reject(fail('Use a password of 8 to 128 characters.'));
      else resolve(value);
    };
    rl.once('line', finish);
    rl.once('close', cancel);
    rl.once('error', cancel);
    rl.once('SIGINT', cancel);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

async function session(base, username, password, register) {
  const post = action => fetch(base + '/api/account', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ action, username, password }), redirect: 'error', signal: AbortSignal.timeout(15_000),
  });
  let reply = await post(register ? 'register' : 'login');
  if (register && reply.status === 409) { await reply.body?.cancel(); reply = await post('login'); }
  if (!reply.ok) throw fail('Local account sign-in failed (HTTP ' + reply.status + '). Check the account name and password.');
  const data = await reply.json();
  if (data.username !== username || !/^[a-f0-9]{64}$/.test(data.token ?? '')) throw fail('The local account response could not be verified.');
  return data.token;
}

// Return only public identity and role, never a reconnect token or voice ticket.
function join(base, name, token) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(base.replace('http:', 'ws:') + '/ws', { origin: base, handshakeTimeout: 8_000 });
    let welcomed;
    const error = () => { clearTimeout(timeout); socket.terminate(); reject(fail('The local game did not confirm the sign-in.')); };
    const timeout = setTimeout(error, 12_000);
    socket.on('error', error);
    socket.once('open', () => socket.send(JSON.stringify({ type: 'join', name, ...(token ? { account: true, token } : {}) })));
    socket.on('message', raw => {
      let data;
      try { data = JSON.parse(raw.toString()); } catch { return error(); }
      if (data.type !== 'welcome' || welcomed) return;
      if (!uuid.test(data.id ?? '') || typeof data.name !== 'string') return error();
      welcomed = { id: data.id, name: data.name, username: data.username, admin: data.admin === true };
      socket.close(1000);
    });
    socket.once('close', () => {
      clearTimeout(timeout);
      if (welcomed) resolve(welcomed);
      else reject(fail('The local game closed before confirming the sign-in.'));
    });
  });
}

export async function startOwnerPreview({ setupOwner, port = 8786, stateDir = defaultDir, input = process.stdin, signal = new AbortController().signal } = {}) {
  const dir = path.resolve(stateDir);
  const name = setupOwner === undefined ? undefined : normalizeAccountUsername(setupOwner);
  if (setupOwner !== undefined && !name) throw fail('Enter a valid Vibe Tribe account name after --setup-owner.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw fail('Use a port number from 1 to 65535.');
  process.chdir(root);
  try { await access(path.join(root, 'dist', 'index.html')); }
  catch { throw fail('Build the client with npm run build before starting the preview.'); }
  if (name) await mkdir(dir, { recursive: true, mode: 0o700 });
  const dirInfo = await info(dir);
  if (!dirInfo) throw fail('No owner preview is configured yet. Start with --setup-owner USERNAME.');
  if (!dirInfo.isDirectory()) throw fail('Choose a dedicated owner preview directory, not a file or symlink.');
  const unlock = await lockDirectory(dir);
  let app;
  const stopWorker = async () => { if (app) { const current = app; app = undefined; await current.close(); } };
  const start = async (chosenPort, id) => {
    signal.throwIfAborted();
    app = await startLocalWorker({ persistTo: path.join(dir, 'state'), port: chosenPort, vars: { VIBE_TRIBE: '1', ...(id ? { DISTRICT_ADMIN_PROFILE: id } : {}) } });
    const expected = 'http://127.0.0.1:' + app.port;
    if (app.base !== expected || (chosenPort && chosenPort !== app.port)) throw fail('The Worker did not bind to the requested loopback address.');
    const health = await fetch(expected + '/health', { redirect: 'error', signal: AbortSignal.timeout(12_000) });
    if (!health.ok || (await health.text()) !== 'ok') throw fail('The local preview did not pass its health check.');
  };
  try {
    let id = await readConfig(dir, name !== undefined);
    const probe = createServer();
    try { await listen(probe, { host: '127.0.0.1', port, exclusive: true }); }
    catch { throw fail('Port ' + port + ' is unavailable. Choose another with --port.'); }
    await closeServer(probe);
    if (name !== undefined) {
      let password = await hiddenPassword(input, signal);
      await start(0);
      const first = await join(app.base, name, await session(app.base, name, password, true));
      if (first.username !== name || first.admin) throw fail('The new owner was not verified as an ordinary registered account.');
      id = first.id;
      await stopWorker();
      await start(port, id);
      const token = await session(app.base, name, password, false);
      password = undefined;
      const owner = await join(app.base, name, token);
      if (owner.id !== id || owner.username !== name || !owner.admin) throw fail('Owner access did not survive the local Worker restart.');
      const guest = await join(app.base, owner.name);
      if (guest.id === id || guest.username || guest.admin || guest.name !== owner.name.slice(0, 24).trim()) throw fail('The same-name guest did not remain an ordinary guest.');
      const logout = await fetch(app.base + '/api/account', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Origin: app.base },
        body: JSON.stringify({ action: 'logout', token }), redirect: 'error', signal: AbortSignal.timeout(12_000),
      });
      if (!logout.ok) throw fail('Could not close the setup session. Retry setup with the same account.');
      signal.throwIfAborted();
      await writeFile(path.join(dir, 'owner.json'), JSON.stringify({ ownerProfileId: id }) + '\n', { flag: 'wx', mode: 0o600 });
      console.log('Owner access verified. A guest using the same name remained an ordinary resident.');
    } else await start(port, id);
    signal.throwIfAborted();
    let closed;
    return { base: app.base, close: () => closed ??= stopWorker().finally(unlock) };
  } catch (error) {
    await stopWorker().finally(unlock);
    throw error;
  }
}

async function main() {
  let values;
  try {
    ({ values } = parseArgs({ options: { 'setup-owner': { type: 'string' }, 'state-dir': { type: 'string' }, port: { type: 'string' }, help: { type: 'boolean' } } }));
  } catch { throw fail('Usage: ' + usage); }
  if (values.help) { console.log(usage + '\nThe preview directory contains owner.json and its isolated state/ world.'); return; }
  const controller = new AbortController();
  const stop = () => controller.abort(fail('Preview stopped.'));
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  let preview;
  try {
    preview = await startOwnerPreview({ setupOwner: values['setup-owner'], stateDir: values['state-dir'], port: values.port === undefined ? 8786 : Number(values.port), signal: controller.signal });
    console.log('Owner preview ready at ' + preview.base + '. Sign in with the owner account and press F3. Ctrl+C stops the preview.');
    if (!controller.signal.aborted) await new Promise(done => controller.signal.addEventListener('abort', done, { once: true }));
  } finally {
    try { await preview?.close(); } finally { process.off('SIGINT', stop); process.off('SIGTERM', stop); }
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === here) main().catch(error => {
  console.error(error instanceof PreviewError ? error.message : 'Local owner preview failed. Confirm the local build, directory and port are available.');
  process.exitCode = 1;
});
