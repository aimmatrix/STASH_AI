/**
 * __tests__/analyticsFeatures.test.ts
 *
 * Guards the feature registry (lib/analyticsFeatures.json) that PostHog usage
 * dashboards depend on. Fails when:
 *   - a `track('...')` / `emit('...')` / `posthog.capture('...')` event name in
 *     the app has no feature mapping (new event added without registering it)
 *   - a screen route under app/ resolves to no feature
 *   - a mapping points at a feature/area that doesn't exist
 * and checks that track() / screen() actually stamp `feature` + `feature_area`.
 */

import fs from 'fs';
import path from 'path';

jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), screen: jest.fn(), identify: jest.fn(), reset: jest.fn() },
}));

import registry from '../lib/analyticsFeatures.json';
import {
    FEATURE_IDS,
    areaForFeature,
    featureForEvent,
    featureForScreen,
} from '../lib/analyticsFeatures';
import { track, screen } from '../lib/analytics';
import { CANONICAL_EVENTS } from '../lib/analyticsCatalogue';

const { posthog: mockPosthog } = require('../lib/posthog') as {
    posthog: { capture: jest.Mock; screen: jest.Mock };
};

const ROOT = path.join(__dirname, '..');

const SCAN_DIRS = ['lib', 'app', 'components', 'hooks'];

function sourceFiles(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
                walk(full);
            } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)) {
                out.push(full);
            }
        }
    };
    for (const d of SCAN_DIRS) walk(path.join(ROOT, d));
    return out;
}

// `emit('…'` is the typed canonical wrapper (a free function; `.emit(` on an
// event emitter is not an analytics call). Same pattern as analyticsCatalogue.test.ts.
const EVENT_CALL = /(?:\btrack|(?<![\w.])emit|posthog\.capture)\(\s*(['"])([a-z0-9_]+)\1/g;

const CANONICAL_NAMES = Object.keys(CANONICAL_EVENTS);

/**
 * Every literal event name captured anywhere in the app (both quote styles).
 * `canonicalInSource`: canonical names written as a string literal anywhere
 * outside the catalogue itself. Canonical events may go through a typed helper
 * (lib/expenseJourney.ts `send(name, …)`), so a fixed call pattern cannot see
 * them; the literal is the evidence they are still emitted.
 */
function eventNamesInSource(): { names: string[]; directCaptureOutsideWrapper: string[]; canonicalInSource: string[] } {
    const names = new Set<string>();
    const direct: string[] = [];
    const canonical = new Set<string>();
    for (const file of sourceFiles()) {
        const src = fs.readFileSync(file, 'utf8');
        for (const m of src.matchAll(EVENT_CALL)) names.add(m[2]);
        const rel = path.relative(ROOT, file);
        if (rel !== 'lib/analytics.ts' && /posthog\.capture\(/.test(src)) direct.push(rel);
        if (rel !== 'lib/analyticsCatalogue.ts') {
            for (const name of CANONICAL_NAMES) {
                if (src.includes(`'${name}'`) || src.includes(`"${name}"`)) canonical.add(name);
            }
        }
    }
    return { names: [...names].sort(), directCaptureOutsideWrapper: direct.sort(), canonicalInSource: [...canonical].sort() };
}

/**
 * Mirror Expo Router's runtime pathname: app/(tabs)/goals/[id].tsx → /goals/[id]
 * (group segments in parentheses are stripped, index.tsx → parent dir).
 */
function routesInAppDir(): string[] {
    const out: string[] = [];
    const walk = (dir: string, prefix: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.isDirectory()) {
                const isGroup = entry.name.startsWith('(') && entry.name.endsWith(')');
                walk(path.join(dir, entry.name), isGroup ? prefix : `${prefix}/${entry.name}`);
            } else if (entry.name.endsWith('.tsx') && !entry.name.startsWith('_layout')) {
                const base = entry.name.replace(/\.tsx$/, '');
                out.push(base === 'index' ? (prefix || '/') : `${prefix}/${base}`);
            }
        }
    };
    walk(path.join(ROOT, 'app'), '');
    return [...new Set(out)].sort();
}

describe('feature registry integrity', () => {
    it('every feature belongs to a declared area', () => {
        for (const feature of FEATURE_IDS) {
            expect(Object.keys(registry.areas)).toContain(areaForFeature(feature));
        }
    });

    it('every event mapping points at a declared feature', () => {
        for (const [event, feature] of Object.entries(registry.events)) {
            expect({ event, feature: FEATURE_IDS.includes(feature as never) }).toEqual({ event, feature: true });
        }
    });

    it('every screen rule points at a declared feature', () => {
        for (const [prefix, feature] of registry.screens) {
            expect({ prefix, ok: FEATURE_IDS.includes(feature as never) }).toEqual({ prefix, ok: true });
        }
    });

    it('every event captured anywhere in the app is registered', () => {
        const unmapped = eventNamesInSource().names.filter((e) => featureForEvent(e) === 'other');
        expect(unmapped).toEqual([]);
    });

    // Emitted by the posthog-react-native SDK itself (app lifecycle autocapture),
    // never by a literal track()/capture() call in our source — so the source
    // scan below can never find them. Registered anyway so they get their own
    // `platform` bucket instead of polluting `other`/"unmapped events".
    const SDK_EMITTED_EVENTS = new Set([
        'Application Became Active',
        'Application Backgrounded',
        'Application Opened',
        'Application Installed',
        'Application Updated',
    ]);

    // Built from a suffix appended to a dynamic `analyticsEvent` base prop
    // (app/assistant/[id].tsx), so the literal names never appear in source.
    const DYNAMIC_EVENTS = new Set([
        'atlas_persona_coachmark_shown',
        'atlas_persona_coachmark_completed',
        'atlas_persona_coachmark_skipped',
        'atlas_history_coachmark_shown',
        'atlas_history_coachmark_completed',
        'atlas_history_coachmark_skipped',
        // Emitted with a dynamic prefix the source scanner can't resolve either.
        'feature_nudge_shown',
    ]);

    it('every registered event is still captured somewhere (no stale mappings)', () => {
        const scan = eventNamesInSource();
        const live = new Set([...scan.names, ...scan.canonicalInSource]);
        const stale = Object.keys(registry.events).filter(
            (e) => !live.has(e) && !SDK_EMITTED_EVENTS.has(e) && !DYNAMIC_EVENTS.has(e),
        );
        expect(stale).toEqual([]);
    });

    it('nothing calls posthog.capture() directly outside lib/analytics.ts (stamp would be skipped)', () => {
        expect(eventNamesInSource().directCaptureOutsideWrapper).toEqual([]);
    });

    it('no Analytics builder passes its own `feature` prop (reserved for the stamp)', () => {
        const src = fs.readFileSync(path.join(ROOT, 'lib/analytics.ts'), 'utf8');
        expect(src.match(/\bfeature:\s*(string|props\.feature)/g) ?? []).toEqual([]);
    });

    it('every app/ route resolves to a feature', () => {
        const ignored = new Set(registry.screensIgnored);
        const unmapped = routesInAppDir().filter((r) => !ignored.has(r) && featureForScreen(r) === 'other');
        expect(unmapped).toEqual([]);
    });
});

describe('featureForScreen precedence', () => {
    it.each([
        ['/', 'dashboard'],
        ['/goals', 'goals'],
        ['/goals/abc-123', 'goals'],
        ['/goals/new-event', 'goals'],
        ['/chat', 'atlas_chat'],
        ['/login', 'auth'],
        ['/onboarding', 'onboarding'],
        ['/(tabs)/goals', 'other'],
        ['/join/CODE', 'referral'],
        ['/join-goal/CODE', 'goals'],
        ['/join-split/CODE', 'split_bill'],
        ['/plaid-connect', 'bank_linking'],
        ['/solon-call', 'solon_voice'],
        ['/split-bill/edit/9', 'split_bill'],
        ['/summer/leaderboard', 'summer_challenge'],
        ['/nonexistent-screen', 'other'],
        [null, 'other'],
    ])('%s → %s', (pathname, expected) => {
        expect(featureForScreen(pathname)).toBe(expected);
    });
});

describe('stamping', () => {
    beforeEach(() => {
        mockPosthog.capture.mockClear();
        mockPosthog.screen.mockClear();
    });

    it('the scan pattern sees track, emit and posthog.capture but not emitter.emit', () => {
        const names = (src: string) => [...src.matchAll(EVENT_CALL)].map((m) => m[2]);
        expect(names("track('a', {}); emit(\"b\", {}); posthog.capture('c'); bus.emit('d'); DeviceEventEmitter.emit('e')")).toEqual([
            'a',
            'b',
            'c',
        ]);
    });

    it('track() stamps feature + feature_area and keeps caller props', () => {
        track('pot_created', { foo: 'bar' });
        expect(mockPosthog.capture).toHaveBeenCalledWith('pot_created', {
            feature: 'pots',
            feature_area: 'save',
            foo: 'bar',
        });
    });

    it('caller props cannot override the stamped feature (registry is canonical)', () => {
        track('pot_created', { feature: 'hacked' });
        expect(mockPosthog.capture.mock.calls[0][1].feature).toBe('pots');
    });

    it('screen() stamps the screen feature and ships param KEYS only, never values', () => {
        screen('/verify-email', { previous_screen: '/signup', params: { email: 'a@b.com', id: '42' } });
        expect(mockPosthog.screen).toHaveBeenCalledWith('/verify-email', {
            feature: 'auth',
            feature_area: 'activation',
            previous_screen: '/signup',
            param_keys: ['email', 'id'],
        });
        const payload = JSON.stringify(mockPosthog.screen.mock.calls[0]);
        expect(payload).not.toContain('a@b.com');
        expect(payload).not.toContain('42');
    });

    it('screen() tolerates missing options', () => {
        screen('/runway');
        expect(mockPosthog.screen).toHaveBeenCalledWith('/runway', {
            feature: 'runway',
            feature_area: 'save',
            previous_screen: null,
            param_keys: [],
        });
    });
});
