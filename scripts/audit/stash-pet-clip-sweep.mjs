// Clipping sweep for Stash's 3D scene: every wearable, every stage, slim/round/strong bodies, every mood and battery pose,
// sampled all the way through every action and workout (StashScene.debug.clipSweep in stash-pet/scene.js). Exits 1 on any clip.
// It runs the built playground (marketing-site/pet) in headless Chrome, so rebuild the scene first. puppeteer-core is not a
// dependency of the app:
//   npm i --no-save --ignore-scripts puppeteer-core@23.11.1
//   node scripts/audit/stash-pet-clip-sweep.mjs [--quick] [--chrome /path/to/chrome]
// --quick: Grown only, slim and round (a few minutes); the full sweep takes much longer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const chrome = args.includes('--chrome') ? args[args.indexOf('--chrome') + 1] : process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = new URL('../../marketing-site/', import.meta.url).pathname;
let puppeteer;
try { puppeteer = (await import('puppeteer-core')).default; } catch {
  console.error('puppeteer-core is missing. Run: npm i --no-save --ignore-scripts puppeteer-core@23.11.1');
  process.exit(2);
}

// the playground, served from disk
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--enable-webgl', '--ignore-gpu-blocklist'], protocolTimeout: 0 });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/pet/?debug=clip`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.StashScene && window.StashScene.debug, { timeout: 30000 });
  const opts = quick ? { stages: ['grown'], bodies: ['slim', 'round'], actionBodies: ['slim', 'round'], outfits: 6 } : {};
  const t0 = Date.now();
  const r = await page.evaluate((o) => { window.StashScene.debug.pause(true); return window.StashScene.debug.clipSweep(o); }, opts);
  console.log(`${r.checks} checks in ${Math.round((Date.now() - t0) / 1000)}s: ${r.clips.length ? r.clips.length + ' kinds of clip' : 'no clips'}`);
  for (const c of r.clips) console.log(`${c.item} in ${c.part} by ${-c.depth} (x${c.n}), worst at`, JSON.stringify(c.at));
  process.exitCode = r.clips.length ? 1 : 0;
} finally {
  await browser.close(); server.close();
}
