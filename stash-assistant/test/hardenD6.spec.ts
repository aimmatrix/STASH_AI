// Hardening D6 (OPS-8): a stray rejection no longer ends the process; an uncaught throw is logged and shuts down cleanly; Railway restarts
// the service every time it stops.
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { installCrashHandlers } from '../src/server/lifecycle';

const ROOT = join(__dirname, '..');

describe('D6 (OPS-8): crash handlers', () => {
  it('a rejection nobody handled is logged by name and the process carries on (a real child process)', () => {
    const script = [
      "import { installCrashHandlers } from './src/server/lifecycle.ts';",
      "installCrashHandlers(process, { log: (l) => console.log(l), onFatal: () => { console.log('fatal'); process.exit(1); } });",
      "void Promise.reject(new TypeError('the person typed: secret words'));",
      "setTimeout(() => { console.log('still up'); process.exit(0); }, 100);",
    ].join('\n');
    const out = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], { cwd: ROOT, encoding: 'utf8', timeout: 20_000 });
    expect(out.trim().split('\n')).toEqual(['unhandled rejection (TypeError); carrying on', 'still up']);
    expect(out).not.toContain('secret words');
  });

  it('an uncaught throw is logged by name and runs the shutdown once', () => {
    const p = new EventEmitter();
    const lines: string[] = [];
    let fatal = 0;
    installCrashHandlers(p, { log: (l) => lines.push(l), onFatal: () => { fatal += 1; } });
    p.emit('uncaughtException', new RangeError('Jay owes £20'));
    p.emit('uncaughtException', new Error('again'));
    expect(fatal).toBe(1);
    expect(lines).toEqual(['uncaught exception (RangeError); shutting down to restart', 'uncaught exception (Error); shutting down to restart']);
    expect(lines.join(' ')).not.toContain('Jay');
  });

  it('railway.json restarts the service whenever it stops, never giving up after a number of tries', () => {
    const cfg = JSON.parse(readFileSync(join(ROOT, 'railway.json'), 'utf8')) as { deploy: Record<string, unknown> };
    expect(cfg.deploy.restartPolicyType).toBe('ALWAYS');
    expect(cfg.deploy).not.toHaveProperty('restartPolicyMaxRetries');
  });
});
