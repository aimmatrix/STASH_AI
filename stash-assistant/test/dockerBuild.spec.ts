// Hardening R6 (OPS-16): the image runs precompiled JavaScript (npm run build) on an exact Node release. The Docker build itself was run by
// hand (see the R6 report); these pin the pieces a test can see: the import fixer, the Dockerfile's base and command, the entrypoint.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const FIX = join(ROOT, 'scripts', 'fix-dist-imports.mjs');
const dir = mkdtempSync(join(tmpdir(), 'stash-dist-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('scripts/fix-dist-imports.mjs', () => {
  it('gives every relative import and export its file (or index.js); leaves packages and full names alone', () => {
    const d = join(dir, 'ok');
    mkdirSync(join(d, 'server'), { recursive: true });
    mkdirSync(join(d, 'bank'), { recursive: true });
    writeFileSync(join(d, 'bank', 'index.js'), 'export const x = 1;\n');
    writeFileSync(join(d, 'log.js'), 'export const y = 2;\n');
    writeFileSync(join(d, 'server', 'index.js'), [
      "import { x } from '../bank';",
      'import { y } from "../log";',
      "export * from '../log';",
      "import fastify from 'fastify';",
      "import { z } from '../log.js';",
      "const m = await import('../log');",
    ].join('\n'));
    execFileSync(process.execPath, [FIX, d]);
    expect(readFileSync(join(d, 'server', 'index.js'), 'utf8')).toBe([
      "import { x } from '../bank/index.js';",
      'import { y } from "../log.js";',
      "export * from '../log.js';",
      "import fastify from 'fastify';",
      "import { z } from '../log.js';",
      "const m = await import('../log.js');",
    ].join('\n'));
  });

  it('stops the build (exit 1) when a relative import matches no file', () => {
    const d = join(dir, 'bad');
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'a.js'), "import { q } from './nothere';\n");
    const r = spawnSync(process.execPath, [FIX, d], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('a.js: ./nothere');
  });
});

describe('Dockerfile and entrypoint', () => {
  const docker = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
  const entry = readFileSync(join(ROOT, 'scripts', 'docker-entrypoint.sh'), 'utf8');
  it('an exact Node 22 release pinned by digest, built in a build stage, started with plain node from dist/', () => {
    expect(docker).toMatch(/^ARG NODE_IMAGE=node:22\.\d+\.\d+-slim@sha256:[0-9a-f]{64}$/m);
    expect(docker).not.toMatch(/FROM node:22-slim/);
    expect(docker).toMatch(/RUN npm run build/);
    expect(docker).toMatch(/COPY --from=build \/app\/dist \.\/dist/);
    expect(docker).toMatch(/^CMD \["node", "dist\/server\/index\.js"\]$/m);
    expect(docker).not.toMatch(/--import", "tsx"/);
  });
  it('the data folder is handed to node only when it is root-owned', () => {
    expect(entry).toMatch(/if \[ "\$\(stat -c %u "\$DATA_DIR"\)" = "0" \]; then\n\s+chown -R node:node "\$DATA_DIR"\n\s+fi/);
  });
  it('package.json has the build line', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts.build).toBe('tsc -p tsconfig.build.json && node scripts/fix-dist-imports.mjs dist');
  });
});
