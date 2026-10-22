// Stash Bot widget pictures: poses the real 3D bot and writes the widget's PNGs.
//
//   node scripts/widget-bot/render.mjs            all five moods, then exits
//   node scripts/widget-bot/render.mjs sleepy     one mood
//   node scripts/widget-bot/render.mjs --serve    serve only; open http://localhost:8918 yourself
//
// Serves robot-capture.html and the built scene (marketing-site/pet/scene.js), runs the page in
// headless Chrome (software WebGL), and writes each frame it posts as
// targets/widget/Assets.xcassets/bot_stashbot_<mood>.imageset (@3x as captured, @2x via `sips`).
// No dependencies: Node's http + fs, Google Chrome, and sips (ships with macOS).

import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS = join(ROOT, 'targets', 'widget', 'Assets.xcassets');
const MOODS = ['happy', 'neutral', 'concerned', 'shocked', 'sleepy'];
const PORT = Number(process.env.PORT) || 8918;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const AT3X = 480; // 160pt artboard
const AT2X = 320;
// The dashboard card frames the antenna tip at its top edge (stash-pet/scene.js frameWidget:
// `let span = 1.85 * anim.scale`). A Home Screen tile has no padding of its own, so the served
// copy (capture only; the app's scene is untouched) pulls the camera back a little.
const SPAN_FROM = 'let e=1.85*';
const SPAN_TO = 'let e=2.15*';

const args = process.argv.slice(2);
const serveOnly = args.includes('--serve');
const wanted = args.filter((a) => MOODS.includes(a));
const pending = new Set(wanted.length ? wanted : MOODS);

function servedScene() {
    const src = readFileSync(join(ROOT, 'marketing-site/pet/scene.js'), 'utf8');
    if (src.split(SPAN_FROM).length !== 2) throw new Error('widget span not found once in marketing-site/pet/scene.js; update SPAN_FROM after a scene rebuild');
    return src.replace(SPAN_FROM, SPAN_TO);
}

function save(mood, dataUrl) {
    const name = `bot_stashbot_${mood}`;
    const dir = join(ASSETS, `${name}.imageset`);
    mkdirSync(dir, { recursive: true });
    const at3 = join(dir, `${name}@3x.png`);
    const at2 = join(dir, `${name}@2x.png`);
    writeFileSync(at3, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
    execFileSync('sips', ['-z', String(AT3X), String(AT3X), at3], { stdio: 'ignore' });
    execFileSync('sips', ['-z', String(AT2X), String(AT2X), at3, '--out', at2], { stdio: 'ignore' });
    const images = [`${name}@2x.png`, `${name}@3x.png`].map((filename, i) => ({ filename, idiom: 'universal', scale: `${i + 2}x` }));
    writeFileSync(join(dir, 'Contents.json'), `${JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2)}\n`);
    console.log(`wrote ${name}`);
}

let chrome = null;
let profile = null;
let failed = false;
function finish() {
    // Chrome writes to its profile until it exits; remove it after that.
    const cleanUp = () => { if (profile) try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp dir; the OS clears it */ } };
    if (chrome && chrome.exitCode === null) { chrome.once('exit', cleanUp); chrome.kill(); } else cleanUp();
    server.close();
    process.exitCode = failed ? 1 : 0;
}

const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && url.pathname === '/save') {
        const mood = url.searchParams.get('mood');
        if (!MOODS.includes(mood)) { res.writeHead(400); return res.end('bad mood'); }
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
            try { save(mood, body); res.writeHead(200); res.end('ok'); } catch (e) { res.writeHead(500); res.end(String(e)); }
        });
        return;
    }
    if (url.pathname === '/log') {
        // "<mood> clean=<bool>": false = no frame with clear edges in the time allowed; check the picture.
        const m = url.searchParams.get('m') || '';
        console.log(m);
        if (m.endsWith('clean=false')) failed = true;
        pending.delete(m.split(' ')[0]);
        res.writeHead(204); res.end();
        if (!serveOnly && pending.size === 0) finish();
        return;
    }
    if (url.pathname === '/scene.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' });
        return res.end(servedScene());
    }
    if (url.pathname !== '/') { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(readFileSync(join(ROOT, 'scripts/widget-bot/robot-capture.html')));
});

server.listen(PORT, () => {
    const page = `http://localhost:${PORT}/${wanted.length === 1 ? `?only=${wanted[0]}` : ''}`;
    if (serveOnly) { console.log(`serving ${page}`); return; }
    profile = mkdtempSync(join(tmpdir(), 'stash-bot-capture-'));
    chrome = spawn(CHROME, [
        '--headless=new', `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--force-device-scale-factor=1', '--window-size=600,700', page,
    ], { stdio: 'ignore' });
    chrome.on('error', (e) => { console.error(`could not start Chrome (${CHROME}): ${e.message}`); failed = true; finish(); });
    setTimeout(() => { console.error(`timed out; still waiting for: ${[...pending].join(', ')}`); failed = true; finish(); }, 180_000).unref();
});
