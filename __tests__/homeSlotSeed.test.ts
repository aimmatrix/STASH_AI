/**
 * Focused Home's "Loan just landed?" card: drawn from first paint when it held the slot last
 * visit, instead of 5-10 s later once three higher candidates have resolved one by one. The
 * seed only moves the card earlier; it never shows it when its own rule says no.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    readRunwaySetupSeed,
    runwaySetupSeedToStore,
    showSeededRunwaySetup,
    writeRunwaySetupSeed,
    type SeededRunwaySetupInput,
} from '../lib/homeSlotSeed';

const base: SeededRunwaySetupInput = {
    seeded: true,
    slotEnabled: true,
    slotBlocked: false,
    slotWinner: null,
    runwaySetupEligible: true,
    quietDayAllowed: true,
};

describe('showSeededRunwaySetup', () => {
    it('draws the card while the slot is still deciding, when it won last visit and its own rule holds', () => {
        expect(showSeededRunwaySetup(base)).toBe(true);
    });

    it('never widens when the card shows', () => {
        expect(showSeededRunwaySetup({ ...base, seeded: false })).toBe(false);
        expect(showSeededRunwaySetup({ ...base, runwaySetupEligible: false })).toBe(false);
        expect(showSeededRunwaySetup({ ...base, slotEnabled: false })).toBe(false);
        expect(showSeededRunwaySetup({ ...base, slotBlocked: true })).toBe(false);
        expect(showSeededRunwaySetup({ ...base, quietDayAllowed: false })).toBe(false);
    });

    it('stands aside once the slot has picked (the real pick decides, as before)', () => {
        expect(showSeededRunwaySetup({ ...base, slotWinner: 'income_question' })).toBe(false);
        // Won for real: Home draws it through the normal path, not the seed.
        expect(showSeededRunwaySetup({ ...base, slotWinner: 'runway_setup' })).toBe(false);
    });
});

describe('runwaySetupSeedToStore', () => {
    const decided = { slotEnabled: true, slotBlocked: false, slotDecided: true };
    it('remembers whether the setup card won, once the slot has decided', () => {
        expect(runwaySetupSeedToStore({ ...decided, slotWinner: 'runway_setup' })).toBe(true);
        expect(runwaySetupSeedToStore({ ...decided, slotWinner: 'friend_request' })).toBe(false);
        expect(runwaySetupSeedToStore({ ...decided, slotWinner: null })).toBe(false);
    });

    it('writes nothing while deciding, after a dismissal, or off focused Home', () => {
        expect(runwaySetupSeedToStore({ ...decided, slotDecided: false, slotWinner: null })).toBeNull();
        expect(runwaySetupSeedToStore({ ...decided, slotBlocked: true, slotWinner: null })).toBeNull();
        expect(runwaySetupSeedToStore({ ...decided, slotEnabled: false, slotWinner: null })).toBeNull();
    });
});

describe('the seed is per user', () => {
    beforeEach(async () => { await AsyncStorage.clear(); });

    it('round-trips for one account and is absent for another', async () => {
        writeRunwaySetupSeed('user-a', true);
        expect(await readRunwaySetupSeed('user-a')).toBe(true);
        expect(await readRunwaySetupSeed('user-b')).toBe(false);
        writeRunwaySetupSeed('user-a', false);
        expect(await readRunwaySetupSeed('user-a')).toBe(false);
    });
});
