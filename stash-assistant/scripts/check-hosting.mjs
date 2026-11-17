// Offline container checks. Build first: docker build -t stash-assistant:readiness .
// Run: node scripts/check-hosting.mjs [image]. Uses only disposable synthetic data.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const image = process.argv[2] || 'stash-assistant:readiness';
const name = `stash-hosting-check-${process.pid}`;
const volume = `${name}-data`;
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const key = randomBytes(32).toString('hex');
const healthSecret = 'check-hosting-health-secret';
const base = ['--user', '0', '-e', `STORE_KEY=${key}`, '-e', 'PORT=8080', '-e', 'WAITLIST_MODE=1', '-e', 'PUBLIC_BASE_URL=https://stash.example.test', '-e', `HEALTH_SECRET=${healthSecret}`];

function refused(env, pattern) {
  let output = '';
  try { output = docker('run', '--rm', ...base, ...env, image); }
  catch (error) { output = `${error.stdout}\n${error.stderr}`; }
  assert.match(output, pattern);
}
async function health() {
  for (let i = 0; i < 50; i++) {
    try {
      return JSON.parse(docker('exec', name, 'node', '-e', "fetch('http://127.0.0.1:8080/api/health',{headers:{'x-health-secret':process.env.HEALTH_SECRET}}).then(r=>r.text()).then(t=>process.stdout.write(t)).catch(()=>process.exit(1))"));
    } catch { await new Promise((resolve) => setTimeout(resolve, 100)); }
  }
  throw new Error('Container did not become healthy');
}

try {
  refused(['-e', 'RAILWAY_ENVIRONMENT_NAME=test'], /mount a Railway volume/);
  refused(['-e', 'RUN_BEFORE_START=exit 7'], /RUN_BEFORE_START failed \(exit code 7/);
  refused(['-e', 'RUN_BEFORE_START=sleep 5', '-e', 'RUN_BEFORE_START_SECONDS=1'], /RUN_BEFORE_START failed \(exit code 124/);
  docker('volume', 'create', volume);
  docker('run', '-d', '--name', name, ...base, '-v', `${volume}:/app/data`, '-e', 'RAILWAY_ENVIRONMENT_NAME=test', '-e', 'RAILWAY_VOLUME_MOUNT_PATH=/app/data', image);
  const initial = await health();
  assert.equal(initial.status, 'ok');
  assert.equal(initial.clock, 'real');
  assert.equal(initial.ticker.on, true);
  for (const provider of ['whatsapp', 'imessage', 'stripe']) assert.equal(initial[provider].configured, false);
  assert.match(docker('exec', name, 'cat', '/proc/1/status'), /Uid:\s+1000\s+1000/);
  const before = docker('exec', name, 'stat', '-c', '%i', '/app/data/stash.sqlite');
  docker('stop', '-t', '10', name);
  assert.equal(docker('inspect', name, '--format', '{{.State.ExitCode}}'), '0');
  docker('start', name);
  assert.equal((await health()).store.ok, true);
  assert.equal(docker('exec', name, 'stat', '-c', '%i', '/app/data/stash.sqlite'), before);
  console.log('Hosting checks passed: volume required, maintenance failures stop startup, node UID, health, graceful stop, database survives restart.');
} finally {
  try { docker('rm', '-f', name); } catch { /* may not have started */ }
  try { docker('volume', 'rm', volume); } catch { /* may not have been created */ }
}
