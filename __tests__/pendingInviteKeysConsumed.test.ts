// The split invite key was written by app/_layout.tsx but never read anywhere,
// so a split invite opened while signed out was silently lost after sign-in.
// This guards every pending-invite key: app/_layout.tsx must write it, and a
// file other than the key's own route screen must read it back with
// AsyncStorage.getItem (the route screens also read it, only to clear it, which
// must not count as redeeming it).
//
// Source-text only: the route modules pull in React Native, so they are read,
// not imported.

import fs from 'fs';
import path from 'path';

const APP_DIR = path.resolve(__dirname, '..', 'app');
const LAYOUT = path.join(APP_DIR, '_layout.tsx');

const KEYS = [
    'PENDING_SPLIT_INVITE_KEY',
    'PENDING_CHALLENGE_INVITE_KEY',
    'PENDING_INVITE_KEY',
] as const;

function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(full);
        return /\.tsx?$/.test(entry.name) ? [full] : [];
    });
}

const readers = sourceFiles(APP_DIR)
    .filter((file) => file !== LAYOUT)
    .map((file) => ({ file, text: fs.readFileSync(file, 'utf8') }));

describe('pending invite keys', () => {
    const layoutText = fs.readFileSync(LAYOUT, 'utf8');

    it.each(KEYS)('app/_layout.tsx writes %s', (key) => {
        expect(layoutText).toContain(key);
    });

    it.each(KEYS)('%s is redeemed with AsyncStorage.getItem outside its own route screen', (key) => {
        const reader = new RegExp(`AsyncStorage\\.getItem\\(\\s*${key}\\s*\\)`);
        const declaration = new RegExp(`export const ${key}\\b`);
        const hits = readers
            .filter(({ text }) => reader.test(text) && !declaration.test(text))
            .map(({ file }) => path.relative(APP_DIR, file));
        expect(hits).not.toEqual([]);
    });

    // Builds before the dashboard consumer existed wrote 'pending_split_invite_code'
    // on every split link and never cleared it; reusing that name would replay stale bills.
    it('the split key is not the legacy name that shipped builds left stale codes under', () => {
        const routeText = fs.readFileSync(path.join(APP_DIR, 'join-split', '[code].tsx'), 'utf8');
        const value = routeText.match(/export const PENDING_SPLIT_INVITE_KEY\s*=\s*'([^']*)'/)?.[1];
        expect(value).toBeDefined();
        expect(value).not.toBe('pending_split_invite_code');
    });
});

// The dashboard can mount for a moment before the auth guard sends a
// half-onboarded account back to onboarding. A split invite consumed then
// (key removed, /join-split pushed over a screen about to be replaced) is lost,
// so its effect must hold until the account is an onboarded, real one, exactly
// like the web-audit claim next to it.
describe('the dashboard split-invite effect', () => {
    const dashboard = fs.readFileSync(path.join(APP_DIR, '(tabs)', 'index.tsx'), 'utf8');
    const readAt = dashboard.indexOf('AsyncStorage.getItem(PENDING_SPLIT_INVITE_KEY)');
    const effectStart = dashboard.lastIndexOf('useEffect(() => {', readAt);
    const depsEnd = dashboard.indexOf('}, [', readAt);
    const effect = dashboard.slice(effectStart, dashboard.indexOf(']);', depsEnd) + 3);
    const beforeRead = effect.slice(0, effect.indexOf('AsyncStorage.getItem(PENDING_SPLIT_INVITE_KEY)'));

    it('finds the effect', () => {
        expect(readAt).toBeGreaterThan(-1);
        expect(effect).toContain('AsyncStorage.removeItem(PENDING_SPLIT_INVITE_KEY)');
        expect(effect).toContain('/join-split/');
    });

    it('returns before reading or removing the key unless the account is a real, onboarded one', () => {
        expect(beforeRead).toContain('if (!realUserId || hasCompletedOnboarding !== true) return;');
        expect(beforeRead).not.toContain('removeItem');
    });

    it('is keyed on the account id and onboarding flag, never the user object', () => {
        expect(effect).toContain('}, [realUserId, hasCompletedOnboarding, router]);');
        expect(effect).not.toContain('user?.id');
        expect(effect).not.toMatch(/\[\s*user\s*[,\]]/);
    });

    it('reads realUserId only after declaring it', () => {
        expect(dashboard.indexOf('const realUserId = user && user.is_anonymous !== true')).toBeGreaterThan(-1);
        expect(dashboard.indexOf('const realUserId = user && user.is_anonymous !== true')).toBeLessThan(effectStart);
    });
});

