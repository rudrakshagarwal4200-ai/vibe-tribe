// Build this checkout, then: node --import tsx docs/qa/check-coastal-release.mjs https://your-worker.workers.dev
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { WebSocket } from 'ws';
import { PROTOCOL } from '../../shared/catalog.ts';

const origin = new URL(process.argv[2]).origin;
const base = new URL(origin);
assert.ok(base.protocol === 'https:' || ['127.0.0.1','localhost'].includes(base.hostname));
const get = async pathname => {
  const result = await fetch(new URL(pathname, base), {redirect:'error',signal:AbortSignal.timeout(25_000)});
  assert.equal(result.status,200,pathname);
  return result;
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const html = await (await get('/')).text();
const expected = await readFile('dist/index.html','utf8');
const entry = expected.match(/\/assets\/main-[\w-]+\.js/)[0];
assert.ok(html.includes(entry), 'Serving a different client build');
assert.equal(await (await get('/health')).text(),'ok');
const assets = [...expected.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:css|js))"/g)].map(m=>m[1]);
assets.push('/meme-coin.png', ...['marin','nia','rei','rory','sol'].map(name => '/coastal/people/' + name + '.glb'));
for (const pathname of new Set(assets)) {
  const local = await readFile('dist' + pathname), deployed = await get(pathname);
  assert.equal(digest(Buffer.from(await deployed.arrayBuffer())),digest(local),pathname);
}
const socketURL = new URL('/ws', base);
socketURL.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
const socket = new WebSocket(socketURL, { origin, handshakeTimeout:20_000 });
try {
  const received = new Set();
  const ready = new Promise((resolve,reject) => {
    const timer = setTimeout(() => reject(Error('Missing gameplay handshake: ' + [...received].join(', '))),25_000);
    socket.on('error',e=>{clearTimeout(timer);reject(e);});
    socket.on('message',raw=>{
      try {
        const m=JSON.parse(raw);
        if (m.type === 'welcome') { assert.match(m.phoneNumber,/^555\d{4}$/); assert.ok(m.voiceTicket); received.add('phone'); }
        if (m.type === 'quest-journal') { assert.ok(Number.isInteger(m.coins)); received.add('journal'); }
        if (m.type === 'billboard-state') { assert.ok(Array.isArray(m.campaigns)); received.add('billboards'); }
        if (received.size === 3) {clearTimeout(timer);resolve();}
      } catch (e) {clearTimeout(timer);reject(e);}
    });
  });
  const join = once(socket,'open').then(() => socket.send(JSON.stringify({type:'join',name:'Coastal Release Check',protocol:PROTOCOL})));
  await Promise.all([join,ready]);
  console.log('Verified',origin,entry,':',new Set(assets).size,'asset hashes, health, live join, phone, quest journal and billboard inventory.');
} finally {
  if (socket.readyState === WebSocket.OPEN) socket.close(1000,'Check complete');
  else socket.terminate();
}
