/**
 * The paywall must never advertise something the user cannot reach after
 * subscribing. Catalog visibility follows the feature flags.
 */
jest.mock('../lib/featureFlags', () => ({
    areOffThesisFeaturesEnabled: () => false,
    isBankLinkingEnabled: () => false,
    isStripeFcEnabled: () => false,
    isUnprovenNavEnabled: () => false,
}));

import {
    FREE_VS_PRO,
    GATE_COPY,
    PRO_FEATURES,
    getFreeVsPro,
    getProFeatures,
    readVisibilityFlags,
} from '../lib/proFeatures';

const ALL_ON = { bankLinking: true, offThesis: true, unprovenNav: true };
const ALL_OFF = { bankLinking: false, offThesis: false, unprovenNav: false };

describe('getProFeatures', () => {
    it('hides bank sync, off-thesis and unproven features while their flags are off', () => {
        const keys = getProFeatures(ALL_OFF).map(f => f.key);
        for (const hidden of ['banking', 'tax', 'debtPlanner', 'familyChores', 'familyMonitoring', 'moneyPersonality']) {
            expect(keys).not.toContain(hidden);
        }
    });

    it('leads with the student thesis: runway history and score breakdown first', () => {
        const keys = getProFeatures(ALL_OFF).map(f => f.key);
        expect(keys.slice(0, 2)).toEqual(['runwayHistory', 'scoreBreakdown']);
        expect(keys).toContain('atlasUnlimited');
        expect(keys).toContain('scanReceipts');
        expect(keys).toContain('cashflow');
        // Split bills are force-live in lib/featureGates.ts, so the receipt-split gate stays advertised.
        expect(keys).toContain('scanReceipt');
    });

    it('family follows the unprovenNav flag (nav-hidden tier), not offThesis', () => {
        expect(getProFeatures({ ...ALL_OFF, offThesis: true }).map(f => f.key)).not.toContain('familyChores');
        expect(getProFeatures({ ...ALL_OFF, unprovenNav: true }).map(f => f.key)).toContain('familyChores');
    });

    it('shows everything when every flag is on', () => {
        expect(getProFeatures(ALL_ON)).toHaveLength(PRO_FEATURES.length);
    });

    it('shows bank sync only once bank linking is live', () => {
        expect(getProFeatures({ ...ALL_OFF, bankLinking: true }).map(f => f.key)).toContain('banking');
    });

    it('reads the production flags by default (all off today)', () => {
        expect(readVisibilityFlags()).toEqual(ALL_OFF);
        expect(getProFeatures().map(f => f.key)).not.toContain('banking');
    });

    it('every catalog entry has lock-screen copy or is a paywall-only headline', () => {
        // Keys used as ProGate featureKeys must have GATE_COPY; headline-only
        // keys (no gate anywhere) are listed here so a new gate cannot ship
        // without copy by accident.
        const headlineOnly = new Set(['atlasUnlimited', 'voice', 'solonCall', 'insights', 'sharedGoals', 'unlimited']);
        for (const f of PRO_FEATURES) {
            if (headlineOnly.has(f.key)) continue;
            expect(GATE_COPY[f.key]).toBeDefined();
        }
    });
});

describe('getFreeVsPro', () => {
    it('drops the rows for hidden features and keeps the runway rows', () => {
        const labels = getFreeVsPro(ALL_OFF).map(r => r.label);
        expect(labels).toContain('Start a runway');
        expect(labels).toContain('Runway history & leak analysis');
        expect(labels).not.toContain('Bank sync & multiple accounts');
        expect(labels).not.toContain('AI tax assistant + scenarios');
        expect(labels).not.toContain('Family chores & rewards');
    });

    it('keeps every row when all flags are on', () => {
        expect(getFreeVsPro(ALL_ON)).toHaveLength(FREE_VS_PRO.length);
    });
});
