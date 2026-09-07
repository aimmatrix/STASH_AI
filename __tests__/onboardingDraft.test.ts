/**
 * __tests__/onboardingDraft.test.ts
 *
 * lib/onboardingDraft.ts (the v3 draft envelope) outlives the onboarding UI
 * that originally motivated it — AuthContext calls clearDraft/claimDraft on
 * every sign-in and sign-up, independent of which onboarding flow is live.
 * These are the safety contracts that must never regress:
 *
 *   1. DRAFT SAFETY — anonymous answers must never leak across accounts,
 *      and a stale v2 blob must never place anyone on a wrong step.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    claimDraft,
    clearDraft,
    migrateV2Draft,
    readDraft,
    writeDraft,
} from '../lib/onboardingDraft';

describe('onboarding draft (v3 envelope)', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
    });

    const envelope = (overrides: Record<string, unknown> = {}) => ({
        version: 3 as const,
        ownerUserId: null as string | null,
        stepId: 'standing',
        updatedAt: '2026-08-26T12:00:00.000Z',
        data: { current_balance: '840' },
        ...overrides,
    });

    it('anonymous draft is readable and claimable by the signing-up user', async () => {
        await writeDraft(envelope());
        expect(await readDraft(null)).not.toBeNull();
        await claimDraft('user-a');
        const claimed = await readDraft('user-a');
        expect(claimed?.ownerUserId).toBe('user-a');
    });

    it("a DIFFERENT user never reads someone else's draft (user A abandons, user B signs in)", async () => {
        await writeDraft(envelope({ ownerUserId: 'user-a' }));
        expect(await readDraft('user-b')).toBeNull();
        // …and B cannot steal it by claiming either.
        await claimDraft('user-b');
        const stillA = JSON.parse((await AsyncStorage.getItem('onboarding_draft_v3'))!);
        expect(stillA.ownerUserId).toBe('user-a');
    });

    it('v2 blobs are DELETED, never translated — a raw stepIndex is meaningless under the current step list', async () => {
        await AsyncStorage.setItem(
            'onboarding_saved_state_v2',
            JSON.stringify({ stepIndex: 7, savedFormData: { age: '19' } }),
        );
        await migrateV2Draft();
        expect(await AsyncStorage.getItem('onboarding_saved_state_v2')).toBeNull();
        expect(await readDraft(null)).toBeNull();
    });

    it('corrupt or non-v3 payloads read as null instead of throwing', async () => {
        await AsyncStorage.setItem('onboarding_draft_v3', '{not json');
        expect(await readDraft(null)).toBeNull();
        await AsyncStorage.setItem('onboarding_draft_v3', JSON.stringify({ version: 2, stepId: 'x' }));
        expect(await readDraft(null)).toBeNull();
    });

    it('clearDraft is the discard rule — nothing survives it', async () => {
        await writeDraft(envelope());
        await clearDraft();
        expect(await readDraft(null)).toBeNull();
    });
});
