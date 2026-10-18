#!/usr/bin/env node
// Renders the Stash Bot widget pictures from the app's avatar art.
//
//   node scripts/widget-bot/render.mjs
//
// Writes targets/widget/Assets.xcassets/bot_<character>_<mood>.imageset
// (@2x + @3x, transparent PNG, 160pt square) and a contact sheet at
// docs/verification/<today>-bot-widget-art.png, then prints the asset sizes.
// See README.md in this folder.
//
// The renderer (esbuild, react-dom, resvg, sharp) is not a repo dependency: it
// is installed on first run into WIDGET_BOT_RENDERER (default
// ~/.cache/stash-widget-bot-renderer).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const ASSETS = join(ROOT, 'targets/widget/Assets.xcassets');
const RENDERER = process.env.WIDGET_BOT_RENDERER ?? join(homedir(), '.cache/stash-widget-bot-renderer');
const RENDERER_DEPS = ['esbuild@0.25.10', 'react@19.1.0', 'react-dom@19.1.0', '@resvg/resvg-js@2.6.2', 'sharp@0.34.4'];

/** The widget shows the bot on a 160pt square. */
const POINTS = 160;
const SCALES = [2, 3];
/** Colours per PNG. Plenty for the soft gradients; keeps each file small. */
const PALETTE_COLOURS = 256;
/** The neutral picture must match the in-app still avatar this closely (0-255 per channel). */
const PARITY_TOLERANCE = 2;

function ensureRenderer() {
    const missing = RENDERER_DEPS.some((spec) => {
        const name = spec.slice(0, spec.lastIndexOf('@'));
        return !existsSync(join(RENDERER, 'node_modules', name, 'package.json'));
    });
    if (!missing) return;
    console.log(`Installing the renderer into ${RENDERER} (outside the repo)…`);
    mkdirSync(RENDERER, { recursive: true });
    if (!existsSync(join(RENDERER, 'package.json'))) {
        writeFileSync(join(RENDERER, 'package.json'), '{"name":"stash-widget-bot-renderer","private":true}\n');
    }
    execFileSync('npm', ['install', '--no-audit', '--no-fund', '--prefix', RENDERER, ...RENDERER_DEPS], { stdio: 'inherit' });
}

ensureRenderer();
const requireRenderer = createRequire(join(RENDERER, 'package.json'));
const esbuild = requireRenderer('esbuild');
const { Resvg } = requireRenderer('@resvg/resvg-js');
const sharp = requireRenderer('sharp');

// ── Bundle the app's art for Node ─────────────────────────────────────────
// react-native, react-native-svg and reanimated become the stand-ins in
// ./shims; React always comes from the renderer so there is one copy.
const SHIMS = {
    'react-native': join(HERE, 'shims/react-native.jsx'),
    'react-native-svg': join(HERE, 'shims/react-native-svg.jsx'),
    'react-native-reanimated': join(HERE, 'shims/react-native-reanimated.jsx'),
};
const fromRenderer = /^(react|react-dom)(\/.*)?$/;

async function loadScene() {
    const out = join(RENDERER, '.scene.cjs');
    await esbuild.build({
        entryPoints: [join(HERE, 'scene.jsx')],
        outfile: out,
        bundle: true,
        platform: 'node',
        format: 'cjs',
        define: { 'process.env.NODE_ENV': '"production"' },
        jsx: 'automatic',
        tsconfigRaw: {},
        logLevel: 'warning',
        plugins: [{
            name: 'widget-bot-shims',
            setup(build) {
                build.onResolve({ filter: /^react-native(-svg|-reanimated)?$/ }, (args) => ({ path: SHIMS[args.path] }));
                build.onResolve({ filter: fromRenderer }, (args) => ({ path: requireRenderer.resolve(args.path) }));
            },
        }],
    });
    return requireRenderer(out);
}

// ── Rasterise ──────────────────────────────────────────────────────────────
// The sleep z's are SVG text with no family set; on iOS react-native-svg
// draws them in the system font. resvg can't read macOS's variable SF font
// (text silently comes out empty), so use Helvetica Neue, the closest static
// face; assertTextRenders() stops the run if text ever draws nothing again.
const fontOptions = { loadSystemFonts: true, defaultFontFamily: 'Helvetica Neue' };

function assertTextRenders() {
    const probe = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><text x="4" y="32" font-size="30" font-weight="700">z</text></svg>';
    const { pixels } = new Resvg(probe, { font: fontOptions }).render();
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) return;
    throw new Error('widget-bot: resvg drew no text (no usable font), so the sleepy z\'s would be missing.');
}

function rasterise(svg, px) {
    return new Resvg(svg, { fitTo: { mode: 'width', value: px }, font: fontOptions, shapeRendering: 2 }).render().asPng();
}

const toPalettePng = (png) =>
    sharp(png).png({ palette: true, colours: PALETTE_COLOURS, dither: 1, effort: 10, compressionLevel: 9 }).toBuffer();

async function rawPixels(png) {
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
}

/** Largest per-channel difference and how many pixels differ at all. */
async function compare(a, b) {
    const [pa, pb] = await Promise.all([rawPixels(a), rawPixels(b)]);
    if (pa.width !== pb.width || pa.height !== pb.height) return { max: 255, changed: pa.width * pa.height };
    let max = 0;
    let changed = 0;
    for (let i = 0; i < pa.data.length; i += 4) {
        let pixel = 0;
        for (let c = 0; c < 4; c += 1) pixel = Math.max(pixel, Math.abs(pa.data[i + c] - pb.data[i + c]));
        if (pixel > 0) changed += 1;
        max = Math.max(max, pixel);
    }
    return { max, changed };
}

// ── Write ──────────────────────────────────────────────────────────────────
const imageName = (character, mood) => `bot_${character}_${mood}`;

function contentsJson(name) {
    return `${JSON.stringify({
        images: SCALES.map((scale) => ({ filename: `${name}@${scale}x.png`, idiom: 'universal', scale: `${scale}x` })),
        info: { author: 'xcode', version: 1 },
    }, null, 2)}\n`;
}

function localDate() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Characters across, moods down, on the widget's dark background. */
function contactSheetSvg(scene, pictures) {
    const cell = 200;
    const left = 120;
    const top = 56;
    const cols = scene.CHARACTERS.length;
    const rows = scene.MOODS.length;
    const width = left + cols * cell + 24;
    const height = top + rows * cell + 24;
    const parts = [
        `<rect width="${width}" height="${height}" fill="#111827"/>`,
        // A light strip under the top row shows the edges are transparent.
        `<rect x="${left}" y="${top}" width="${cols * cell}" height="${cell}" fill="#F3F4F6"/>`,
    ];
    scene.CHARACTERS.forEach((character, c) => {
        parts.push(`<text x="${left + c * cell + cell / 2}" y="34" fill="#E5E7EB" font-size="17" font-weight="600" text-anchor="middle">${escapeXml(character)}</text>`);
    });
    scene.MOODS.forEach((mood, r) => {
        parts.push(`<text x="${left - 16}" y="${top + r * cell + cell / 2 + 6}" fill="#E5E7EB" font-size="17" font-weight="600" text-anchor="end">${escapeXml(mood)}</text>`);
        scene.CHARACTERS.forEach((character, c) => {
            const png = pictures.get(imageName(character, mood)).get(3);
            const pad = 12;
            parts.push(`<image x="${left + c * cell + pad}" y="${top + r * cell + pad}" width="${cell - pad * 2}" height="${cell - pad * 2}" href="data:image/png;base64,${png.toString('base64')}"/>`);
        });
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join('')}</svg>`;
}

async function main() {
    assertTextRenders();
    const scene = await loadScene();

    // 1. The neutral picture must be the in-app still avatar, exactly.
    for (const character of scene.CHARACTERS) {
        const px = POINTS * 3;
        const diff = await compare(rasterise(scene.widgetSvg(character, 'neutral'), px), rasterise(scene.appStillSvg(character), px));
        if (diff.max > PARITY_TOLERANCE) {
            throw new Error(`${character}: the neutral widget picture no longer matches SolonCharacterAvatar (still): `
                + `${diff.changed} pixels differ, by up to ${diff.max}. Update scene.jsx to follow the component's layers.`);
        }
        console.log(`parity ${character.padEnd(13)} neutral vs in-app still: ${diff.changed} px differ (max ${diff.max})`);
    }

    // 2. Render every character × mood.
    const wanted = new Set();
    const pictures = new Map();
    const sizes = [];
    for (const character of scene.CHARACTERS) {
        for (const mood of scene.MOODS) {
            const name = imageName(character, mood);
            wanted.add(`${name}.imageset`);
            const dir = join(ASSETS, `${name}.imageset`);
            mkdirSync(dir, { recursive: true });
            const svg = scene.widgetSvg(character, mood);
            const byScale = new Map();
            for (const scale of SCALES) {
                const png = await toPalettePng(rasterise(svg, POINTS * scale));
                writeFileSync(join(dir, `${name}@${scale}x.png`), png);
                byScale.set(scale, png);
                sizes.push({ file: `${name}@${scale}x.png`, bytes: png.length });
            }
            writeFileSync(join(dir, 'Contents.json'), contentsJson(name));
            pictures.set(name, byScale);
        }
    }
    // Pictures for a character or mood that left the list.
    for (const entry of readdirSync(ASSETS)) {
        if (entry.startsWith('bot_') && entry.endsWith('.imageset') && !wanted.has(entry)) {
            rmSync(join(ASSETS, entry), { recursive: true });
            console.log(`removed stale ${entry}`);
        }
    }

    // 3. Contact sheet, built from the PNGs that ship.
    const sheetDir = join(ROOT, 'docs/verification');
    mkdirSync(sheetDir, { recursive: true });
    const sheet = join(sheetDir, `${localDate()}-bot-widget-art.png`);
    writeFileSync(sheet, await toPalettePng(rasterise(contactSheetSvg(scene, pictures), 2 * (120 + scene.CHARACTERS.length * 200 + 24))));

    // 4. Sizes.
    const total = sizes.reduce((sum, s) => sum + s.bytes, 0);
    const largest = [...sizes].sort((a, b) => b.bytes - a.bytes)[0];
    const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
    for (const scale of SCALES) {
        const files = sizes.filter((s) => s.file.endsWith(`@${scale}x.png`));
        const sum = files.reduce((t, s) => t + s.bytes, 0);
        console.log(`@${scale}x: ${files.length} files, ${kb(sum)} (avg ${kb(sum / files.length)}), ${POINTS * scale}×${POINTS * scale}px, `
            + `${kb(POINTS * scale * POINTS * scale * 4)} each once decoded`);
    }
    console.log(`total on disk: ${kb(total)} across ${sizes.length} PNGs; largest ${largest.file} ${kb(largest.bytes)}`);
    console.log(`contact sheet: ${sheet.replace(`${ROOT}/`, '')} (${kb(statSync(sheet).size)})`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
