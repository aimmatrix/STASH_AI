// The split invite key was written by app/_layout.tsx but never read anywhere,
// so a split invite opened while signed out was silently lost after sign-in.
// This guards every pending-invite key: app/_layout.tsx must write it, and a
// file other than the key's own route screen must redeem it. The route screens
// also read it, only to clear it, which must not count as redeeming it. The goal
// invite key is read directly; the split key is handed by the dashboard to
// lib/dashboardHandoff.ts, which reads it (and, by design, never removes it: the
// join screen clears it once the invite is handled). Group challenges were
// removed, so no challenge invite key is written or read any more.
//
// Source-text only: the route modules pull in React Native, so they are read,
// not imported.

import fs from 'fs';
import path from 'path';

const APP_DIR = path.resolve(__dirname, '..', 'app');
const LAYOUT = path.join(APP_DIR, '_layout.tsx');

const KEYS = [
    'PENDING_SPLIT_INVITE_KEY',
    'PENDING_INVITE_KEY',
] as const;

// The keys the dashboard hands to lib/dashboardHandoff.ts instead of reading itself.
const HANDED_TO_DASHBOARD_HANDOFF = ['PENDING_SPLIT_INVITE_KEY'] as const;
const HANDOFF_LIB = path.resolve(__dirname, '..', 'lib', 'dashboardHandoff.ts');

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
        const handedOver = new RegExp(`keys:\\s*\\{[^}]*\\b${key}\\b[^}]*\\}`);
        const readsHandedKeys = /AsyncStorage\.getItem\(\s*deps\.keys\[/.test(fs.readFileSync(HANDOFF_LIB, 'utf8'));
        const hits = readers
            .filter(({ text }) => !declaration.test(text))
            .filter(({ text }) => reader.test(text) || (
                (HANDED_TO_DASHBOARD_HANDOFF as readonly string[]).includes(key)
                && readsHandedKeys
                && /runDashboardHandoff\(/.test(text)
                && handedOver.test(text)
            ))
            .map(({ file }) => path.relative(APP_DIR, file));
        expect(hits).not.toEqual([]);
    });

    it('no challenge invite key is written or read anywhere in app/ (group challenges were removed)', () => {
        expect(layoutText).not.toContain('PENDING_CHALLENGE_INVITE_KEY');
        const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        expect(readers.filter(({ text }) => code(text).includes('PENDING_CHALLENGE_INVITE_KEY')).map(({ file }) => file)).toEqual([]);
        expect(fs.existsSync(path.join(APP_DIR, 'join-challenge'))).toBe(false);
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
// half-onboarded account back to onboarding. An invite pushed then (over a screen
// about to be replaced) is remembered as offered for the session by
// lib/dashboardHandoff.ts, so the one handoff effect must hold until the account
// is an onboarded, real one, exactly like the web-audit claim it now shares an
// effect with. It runs on focus (so a destination that waited opens when Home is
// back) and must never remove an invite key: the join screen clears it once the
// invite is handled (see dashboardHandoffWiring.test.ts).
describe('the dashboard handoff effect', () => {
    const dashboard = fs.readFileSync(path.join(APP_DIR, '(tabs)', 'index.tsx'), 'utf8');
    const callAt = dashboard.indexOf('runDashboardHandoff({');
    const effectStart = dashboard.lastIndexOf('useFocusEffect(useCallback(() => {', callAt);
    const depsEnd = dashboard.indexOf('}, [', callAt);
    const effect = dashboard.slice(effectStart, dashboard.indexOf(']));', depsEnd) + 4);
    const beforeCall = effect.slice(0, effect.indexOf('runDashboardHandoff({'));

    it('finds the effect and the invites it hands over', () => {
        expect(callAt).toBeGreaterThan(-1);
        expect(effectStart).toBeGreaterThan(-1);
        expect(effect).toContain('/join-split/');
        expect(effect).toContain('PENDING_SPLIT_INVITE_KEY');
        // Group challenges were removed: the effect hands over no challenge invite.
        expect(effect).not.toContain('/join-challenge/');
        expect(effect).not.toContain('PENDING_CHALLENGE_INVITE_KEY');
    });

    it('returns before opening anything unless the account is a real, onboarded one', () => {
        expect(beforeCall).toContain('if (!realUserId || hasCompletedOnboarding !== true) return;');
        expect(beforeCall).not.toContain('removeItem');
    });

    it('is keyed on the account id and onboarding flag, never the user object', () => {
        expect(effect).toContain('}, [realUserId, hasCompletedOnboarding, router]));');
        expect(effect).not.toContain('user?.id');
        expect(effect).not.toMatch(/\[\s*user\s*[,\]]/);
    });

    it('reads realUserId only after declaring it', () => {
        expect(dashboard.indexOf('const realUserId = user && user.is_anonymous !== true')).toBeGreaterThan(-1);
        expect(dashboard.indexOf('const realUserId = user && user.is_anonymous !== true')).toBeLessThan(effectStart);
    });
});
