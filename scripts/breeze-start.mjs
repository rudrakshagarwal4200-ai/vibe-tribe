import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const settings = [
  'ALLOWED_ORIGINS',
  'DISTRICT_ADMIN_PROFILE',
  'DISTRICT_ADMIN_USERNAME',
  'DISTRICT_ADMIN_PASSWORD_HASH',
  'ADMIN_TOKEN',
  'SERVER_PASSWORD',
  'STUDIO_MCP_ENDPOINTS',
];
const bindings = settings.flatMap((key) =>
  process.env[key] ? [key + '=' + JSON.stringify(process.env[key])] : [],
);
writeFileSync('.dev.vars', bindings.join('\n') + '\n', { mode: 0o600 });

const child = spawn(process.execPath, [
  'node_modules/wrangler/bin/wrangler.js',
  'dev',
  '--local',
  '--ip', '0.0.0.0',
  '--port', process.env.PORT || '8080',
  '--persist-to', process.env.BREEZE_DATA_DIR || './data',
], { stdio: 'inherit', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => { process.exitCode = code ?? 1; });
