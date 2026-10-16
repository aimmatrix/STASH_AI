/**
 * Stash's 3D scene is built from stash-pet/scene.js by scripts/build-stash-pet-scene.mjs
 * into two committed files. If someone edits the source and forgets to rebuild, the app
 * and the playground ship an old Stash, so the source hash is checked here.
 */
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { STASH_SCENE_HTML, STASH_SCENE_SOURCE_HASH } from '../lib/stashPet/sceneHtml.generated';

const root = join(__dirname, '..');
const source = readFileSync(join(root, 'stash-pet/scene.js'), 'utf8');
const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);

describe('Stash 3D scene build', () => {
    it('is rebuilt from the current source (node scripts/build-stash-pet-scene.mjs)', () => {
        expect(STASH_SCENE_SOURCE_HASH).toBe(hash);
        expect(readFileSync(join(root, 'marketing-site/pet/scene.js'), 'utf8').split('\n')[0]).toContain(`(${hash})`);
    });

    it('runs offline: nothing loaded from the network', () => {
        expect(STASH_SCENE_HTML).not.toMatch(/<script[^>]+src=|<link[^>]+href=|importmap|cdn\.jsdelivr|fonts\.googleapis/);
        expect(STASH_SCENE_HTML).toContain('window.StashScene');
    });

    it('talks to the app only through the bridge, and stores nothing', () => {
        expect(source).toContain('window.ReactNativeWebView.postMessage');
        expect(source).not.toMatch(/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest/);
    });

    it('serves the playground the same scene, without Halloween', () => {
        const page = readFileSync(join(root, 'marketing-site/pet/index.html'), 'utf8');
        expect(page).toContain('<script src="scene.js"></script>');
        expect(page).not.toMatch(/halloween|pumpkin|costume|importmap/i);
    });
});
