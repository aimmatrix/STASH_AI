/**
 * __tests__/dashboardHandoffWiring.test.ts
 *
 * Source guards for the dashboard handoff (lib/dashboardHandoff.ts). The
 * dashboard is a 3000-line screen that cannot be rendered here, and each rule
 * below is one careless edit away from putting the bug back: an invite key
 * erased by the dashboard before its join screen has handled the invite (so a
 * killed app or a replaced navigation loses the invite for good), or a second
 * effect opening a destination next to the one the module chose (Money Scan
 * pushed over a join screen). The behaviour itself is in dashboardHandoff.test.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function read(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

/** From `start` to the next occurrence of `end` after it. */
function block(src: string, start: string, end: string): string {
    const from = src.indexOf(start);
    expect({ start, found: from >= 0 }).toEqual({ start, found: true });
    const to = src.indexOf(end, from + start.length);
    expect({ end, found: to >= 0 }).toEqual({ end, found: true });
    return src.slice(from, to);
}

function count(src: string, needle: string | RegExp): number {
    return typeof needle === 'string' ? src.split(needle).length - 1 : (src.match(needle) ?? []).length;
}

describe('the dashboard hands everything to lib/dashboardHandoff and erases no invite key', () => {
    const dash = read('app/(tabs)/index.tsx');
    const effect = block(dash, 'const realUserId = user && user.is_anonymous !== true', 'Cold-start hydration');

    it('imports the module and calls it from the one handoff effect', () => {
        expect(dash).toContain("from '../../lib/dashboardHandoff'");
        expect(count(dash, 'runDashboardHandoff(')).toBe(1);
        expect(effect).toContain('runDashboardHandoff(');
        // The one effect between the realUserId declaration and the next section.
        expect(count(effect, 'useEffect(() => {')).toBe(1);
    });

    it('never removes an invite key: the join screen does that once the invite is handled', () => {
        expect(dash).not.toMatch(/removeItem\(\s*PENDING_(SPLIT|CHALLENGE)_INVITE_KEY/);
        expect(dash).not.toMatch(/AsyncStorage\.removeItem\(\s*PENDING_/);
        // Nor reads them itself any more: the module does, from the keys it is handed.
        expect(dash).not.toMatch(/AsyncStorage\.getItem\(\s*PENDING_(SPLIT|CHALLENGE)_INVITE_KEY/);
        expect(effect).toContain('keys: { split: PENDING_SPLIT_INVITE_KEY, challenge: PENDING_CHALLENGE_INVITE_KEY }');
    });

    it('pushes a join screen from nowhere but that call', () => {
        // (The imports of the key constants also contain 'join-split/', hence the template.)
        expect(count(dash, '`/join-split/${')).toBe(1);
        expect(count(dash, '`/join-challenge/${')).toBe(1);
        expect(effect).toContain('`/join-split/${');
        expect(effect).toContain('`/join-challenge/${');
    });

    it('opens Money Scan only through the module: the claim is the webAudit opener, nothing else', () => {
        expect(count(dash, 'consumePendingWebAudit(')).toBe(1);
        expect(count(dash, 'openWebAuditInMoneyScan(')).toBe(1);
        expect(effect).toMatch(/webAudit:\s*\(\)\s*=>\s*consumePendingWebAudit\(/);
        // Unchanged web-audit behaviour: the not-found alert stays.
        expect(effect).toContain("outcome.kind === 'not_found'");
    });

    it('keeps the guards: real onboarded account only, keyed on ids and flags, never the user object', () => {
        expect(effect).toContain('if (!realUserId || hasCompletedOnboarding !== true) return;');
        expect(effect).toContain('}, [realUserId, hasCompletedOnboarding, router]);');
        expect(effect).not.toMatch(/\[\s*user\s*[,\]]/);
        expect(effect).not.toContain('user?.id');
    });

    it('checks the effect is still alive before an invite is pushed', () => {
        expect(effect).toContain('isCancelled: () => cancelled');
        expect(effect).toContain('return () => { cancelled = true; };');
    });
});

describe('lib/dashboardHandoff.ts cannot erase a key, and stays free of the heavy modules', () => {
    const lib = read('lib/dashboardHandoff.ts');
    const code = lib.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

    it('has no way to remove or rewrite anything in storage', () => {
        expect(code).not.toMatch(/removeItem|setItem|multiRemove|multiSet|AsyncStorage\.clear/);
        // The only storage call is the read.
        expect(count(code, /AsyncStorage\./g)).toBe(1);
        expect(code).toContain('AsyncStorage.getItem(deps.keys[invite])');
    });

    it('imports only AsyncStorage (no route screens, no supabase, no webAudit)', () => {
        const imports = code.match(/^import .* from '.*';$/gm) ?? [];
        expect(imports).toEqual(["import AsyncStorage from '@react-native-async-storage/async-storage';"]);
    });

    it('opens a split invite before a challenge invite, and the audit last', () => {
        expect(lib).toContain("INVITE_PRIORITY: readonly HandoffInvite[] = ['split', 'challenge']");
        const audit = code.indexOf('deps.open.webAudit()');
        const invite = code.indexOf('deps.open[next.invite](next.code)');
        expect(audit).toBeGreaterThan(-1);
        expect(invite).toBeGreaterThan(audit); // the audit branch returns before an invite is reached
        expect(code.slice(0, audit)).toContain('if (waiting.length === 0)');
    });

    it('sets the latch only after the push, and before the next await (there is none)', () => {
        const push = code.indexOf('deps.open[next.invite](next.code)');
        const latch = code.indexOf('pushedThisSession.add(');
        expect(latch).toBeGreaterThan(push);
        expect(code.slice(code.indexOf('const alreadyOut')).includes('await')).toBe(false);
    });
});

describe('the join screens clear their own key once the invite is handled', () => {
    const split = read('app/join-split/[code].tsx');
    const challenge = read('app/join-challenge/[code].tsx');

    it('compare-then-remove: a different invite stashed since must survive', () => {
        expect(block(split, 'function clearPendingSplitInvite', 'const C = {')).toContain('pending === upper');
        expect(block(challenge, 'function clearPendingChallengeInvite', 'const COLORS = {')).toContain('pending === upper');
    });

    it('split: cleared when accepted, declined, claimed, already in, or the server has no such bill', () => {
        expect(count(split, /respondToSplitBill\(\{[^}]*\}\);\s*clearPendingSplitInvite\(String\(code\)\);/g)).toBe(2);
        expect(count(split, /submitSelfClaim\(\{[\s\S]*?\}\);\s*clearPendingSplitInvite\(String\(code\)\);/g)).toBe(1);
        expect(split).toMatch(/clearPendingSplitInvite\(upper\);\s*setRedirecting\(true\);/);
        // A failed call keeps it for the next launch; an answer that says "no such bill" does not.
        expect(split).toContain('if (!previewRes.error) clearPendingSplitInvite(upper);');
    });

    it('challenge: cleared when joined, "Not now", already in, or the server has no such challenge', () => {
        expect(count(challenge, 'clearPendingChallengeInvite(String(code));')).toBe(4);
        expect(challenge).toContain("if (result.code === 'challenge_not_found') clearPendingChallengeInvite(String(code));");
    });

    it('neither screen clears on mount just because it appeared', () => {
        // The comment on each helper: a half-onboarded account can mount a join
        // screen for a moment before the auth guard moves it on, keeping the invite.
        expect(split).not.toMatch(/useEffect\(\(\) => \{\s*clearPendingSplitInvite/);
        expect(challenge).not.toMatch(/useEffect\(\(\) => \{\s*clearPendingChallengeInvite/);
    });
});
