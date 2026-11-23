// Production readiness R5-5 / R7-9: a HEIC photo is decoded in a worker thread (media/heicWorker.ts), one at a time, with a time and
// memory limit, and a picture over 25 million pixels is not decoded at all. These prove the worker runs from source (this file runs under
// vitest, so heic.ts starts heicWorker.ts) AND from the compiled build (dist/media/heicWorker.js beside heic.js, plain node), the way the
// Docker image runs it (test/dockerBuild.spec.ts pins the rest of that build).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { HEIC_MAX_PIXELS, HEIC_TIMEOUT_MS, heicToPng, heicWorkerUrl, inWorker } from '../src/media/heic';
import { decodeHeicToPng } from '../src/media/heicWorker';
import { sniffImageType } from '../src/media/fetch';

const ROOT = join(__dirname, '..');
const HEIC_FILE = join(__dirname, 'fixtures', 'media', 'two-colour.heic');
const HEIC = new Uint8Array(readFileSync(HEIC_FILE));
const dir = mkdtempSync(join(tmpdir(), 'stash-heic-dist-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('R5-5: HEIC decode off the main thread', () => {
  it('from source, the worker is the .ts beside heic.ts (there is no .js there)', () => {
    expect(heicWorkerUrl().pathname.endsWith('/src/media/heicWorker.ts')).toBe(true);
  });

  it('converts in the worker, and the event loop keeps turning while it does', async () => {
    let ticks = 0;
    const timer = setInterval(() => { ticks += 1; }, 1);
    const t0 = Date.now();
    const png = await heicToPng(HEIC, { maxBytes: 5 * 1024 * 1024 });
    const took = Date.now() - t0;
    clearInterval(timer);
    expect(png).not.toBeNull();
    expect(sniffImageType(png!)).toBe('image/png');
    // The worker's start and libheif's load take tens of ms; on the main thread they blocked every timer. Here the loop ran throughout.
    expect(ticks).toBeGreaterThanOrEqual(Math.max(3, Math.floor(took / 25)));
  });

  it('several at once are decoded one after another, each answered', async () => {
    const out = await Promise.all([1, 2, 3].map(() => heicToPng(HEIC, { maxBytes: 5 * 1024 * 1024, maxSide: 32 })));
    expect(out.every((p) => p !== null && sniffImageType(p) === 'image/png')).toBe(true);
  });

  it('a decode past its time limit is stopped and refused (null), never left running', async () => {
    expect(HEIC_TIMEOUT_MS).toBeGreaterThan(0);
    const job = { bytes: HEIC.slice(), maxBytes: 5 * 1024 * 1024, maxSide: 2000, maxPixels: HEIC_MAX_PIXELS };
    expect(await inWorker(job, 1)).toBeNull();
  });

  it('the pixel cap is about 25 MP (a 24 MP iPhone photo passes, 48 MP does not), and a picture over the cap is not decoded', async () => {
    expect(HEIC_MAX_PIXELS).toBe(25_000_000);
    expect(5712 * 4284).toBeLessThanOrEqual(HEIC_MAX_PIXELS);
    expect(8064 * 6048).toBeGreaterThan(HEIC_MAX_PIXELS);
    // The fixture is 64 x 40 = 2,560 pixels: with a cap below that it is refused before any pixel is decoded.
    expect(await decodeHeicToPng({ bytes: HEIC.slice(), maxBytes: 5_000_000, maxSide: 2000, maxPixels: 2_559 })).toBeNull();
    expect(await decodeHeicToPng({ bytes: HEIC.slice(), maxBytes: 5_000_000, maxSide: 2000, maxPixels: 2_560 })).not.toBeNull();
  });

  it('compiled (tsc + fix-dist-imports, as npm run build): heic.js starts heicWorker.js and converts with plain node', () => {
    const out = join(dir, 'dist');
    execFileSync(process.execPath, [
      join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), '--outDir', out, '--rootDir', join(ROOT, 'src'),
      '--module', 'esnext', '--target', 'es2023', '--moduleResolution', 'bundler', '--skipLibCheck', '--types', 'node', '--removeComments',
      join(ROOT, 'src', 'media', 'heic.ts'), join(ROOT, 'src', 'media', 'heicWorker.ts'),
    ], { cwd: ROOT, stdio: 'pipe' });
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'fix-dist-imports.mjs'), out], { stdio: 'pipe' });
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}\n');
    const probe = join(dir, 'probe.mjs');
    writeFileSync(probe, [
      "import { readFileSync } from 'node:fs';",
      "import { heicToPng, heicWorkerUrl } from './dist/media/heic.js';",
      'const png = await heicToPng(new Uint8Array(readFileSync(process.argv[2])), { maxBytes: 5 * 1024 * 1024 });',
      "console.log(JSON.stringify({ worker: heicWorkerUrl().pathname.split('/').slice(-2).join('/'), png: png ? [...png.subarray(0, 4)] : null }));",
    ].join('\n'));
    // libheif-js is found from this project's node_modules (the build is in a temp folder; NODE_PATH is how CommonJS require finds it).
    const r = spawnSync(process.execPath, [probe, HEIC_FILE], { cwd: dir, encoding: 'utf8', env: { ...process.env, NODE_PATH: join(ROOT, 'node_modules') } });
    expect(r.status, r.stderr).toBe(0);
    const res = JSON.parse(r.stdout.trim().split('\n').pop()!) as { worker: string; png: number[] | null };
    expect(res.worker).toBe('media/heicWorker.js');
    expect(res.png).toEqual([0x89, 0x50, 0x4e, 0x47]);
  }, 60_000);
});
