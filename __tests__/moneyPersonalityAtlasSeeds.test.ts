/**
 * __tests__/moneyPersonalityAtlasSeeds.test.ts
 *
 * app/money-personality.tsx's 8 "Ask Atlas" deep-dive cards each build a
 * seed question via fill(ATLAS_SEED[section], vars) before router.push-ing it
 * to /assistant/atlas — a leftover `{token}` would leak straight into the
 * user's first Atlas message. This suite exercises fill() + every ATLAS_SEED
 * template (including the hero/pillars ones, which are gated on a non-null
 * money_form_score and so are NOT reachable in the demo-account simulator
 * verification for this feature) and asserts no `{...}` token survives.
 *
 * The screen pulls in expo-router, ProGate/ScoreRing, ProStatusContext,
 * financialPersonality, analytics (→ lib/posthog, which constructs a real
 * PostHog client at import time) and moneyFormPulseLoader (→ supabase) — all
 * mocked below purely so the module can load; none of them are exercised
 * here (the component itself is never rendered).
 */

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
    Stack: { Screen: () => null },
}));

jest.mock('react-native-safe-area-context', () => ({
    SafeAreaView: ({ children }: { children: unknown }) => children,
}));

jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true }),
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: null }),
}));

jest.mock('../components/ProGate', () => ({ ProGate: () => null }));
jest.mock('../components/ScoreRing', () => ({ ScoreRing: () => null }));

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/functionsErrorInfo', () => ({ isProRequiredError: jest.fn() }));
jest.mock('../lib/financialPersonality', () => {
    const actual = jest.requireActual('../lib/financialPersonality');
    return {
        ...actual,
        fetchFinancialPersonality: jest.fn(),
        refreshFinancialPersonality: jest.fn(),
        fetchPersonalityDrift: jest.fn(),
        getPersonalitySummaryAI: jest.fn(),
        clearAtlasPersonalityCache: jest.fn(),
    };
});
jest.mock('../lib/loggingStreak', () => ({ getLoggingStreak: jest.fn() }));
jest.mock('../lib/reviewQueue', () => ({ fetchReviewQueueTransactions: jest.fn() }));
jest.mock('../lib/moneyFormPulseLoader', () => ({
    loadDayPulseInputs: jest.fn(),
    loadGoalsForMomentum: jest.fn(),
}));
// lib/analytics.ts pulls in lib/posthog.ts, which constructs a real PostHog
// client at import time (native modules) — see repo memory: jest
// expo-modules-core load crash. Mocked here (both the direct import from
// money-personality.tsx and ProGate's transitive import).
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: () => jest.fn() }),
}));

// ---------- IMPORT under test (after mocks!) ----------
import { ATLAS_SEED, fill, pillarSeedToken } from '../app/money-personality';

const TOKEN_RE = /\{[a-zA-Z]+\}/;

describe('Ask Atlas seed templates fill to token-free strings', () => {
    test('hero', () => {
        const seed = fill(ATLAS_SEED.hero, { '{score}': '72', '{band}': 'Solid' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('72');
        expect(seed).toContain('Solid');
    });

    test('today — allowance reference', () => {
        const seed = fill(ATLAS_SEED.todayAllowance, { '{spent}': '£12', '{allowance}': '£40' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('£12');
        expect(seed).toContain('£40');
    });

    test('today — generic (no reference)', () => {
        const seed = fill(ATLAS_SEED.todayGeneric, { '{spent}': '£12' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('£12');
    });

    test('identity', () => {
        const seed = fill(ATLAS_SEED.identity, { '{archetype}': 'Balanced Builder' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('Balanced Builder');
    });

    test('pillars — all known values', () => {
        const seed = fill(ATLAS_SEED.pillars, {
            '{savings}': pillarSeedToken(70),
            '{stability}': pillarSeedToken(82),
            '{control}': pillarSeedToken(84),
        });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('70');
        expect(seed).toContain('82');
        expect(seed).toContain('84');
    });

    test('pillars — falls back to "unknown" for a null pillar value', () => {
        const seed = fill(ATLAS_SEED.pillars, {
            '{savings}': pillarSeedToken(null),
            '{stability}': pillarSeedToken(82),
            '{control}': pillarSeedToken(84),
        });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('unknown');
    });

    test('drift', () => {
        const seed = fill(ATLAS_SEED.drift, { '{changes}': 'Food is up 12%; Transport is down 8%' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('Food is up 12%');
    });

    test('triggers', () => {
        const seed = fill(ATLAS_SEED.triggers, { '{trigger}': 'Late-night takeaway' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('Late-night takeaway');
    });

    test('goals', () => {
        const seed = fill(ATLAS_SEED.goals, { '{saved}': '£500', '{target}': '£2,000', '{count}': '3' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('£500');
        expect(seed).toContain('£2,000');
        expect(seed).toContain('3');
    });

    test('baselines', () => {
        const seed = fill(ATLAS_SEED.baselines, { '{categories}': 'Food £420/mo, Transport £120/mo' });
        expect(seed).not.toMatch(TOKEN_RE);
        expect(seed).toContain('Food £420/mo');
    });
});
