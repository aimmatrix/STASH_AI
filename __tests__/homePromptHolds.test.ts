/**
 * __tests__/homePromptHolds.test.ts
 *
 * Home's "who waits for whom" rules, as truth tables (F19). Home is too big to mount, so its two
 * auto-presented prompts used to be pinned only by regexes over its source. The decisions now live in
 * lib/access/homePromptHolds.ts (pure): the two prompts' predicates, the first-use card's hold
 * (firstUseHeldForPilot, re-exported by hooks/useFirstUse.ts) and the referral invitation's
 * (referralHeldForPilot). homeArrival.test.tsx pins that Home hands them the right facts.
 */
import {
    firstUseHeldForPilot,
    notifPrePromptMayQueue,
    notifPrePromptMayShow,
    referralHeldForPilot,
    scanGiftMayEvaluate,
} from '../lib/access/homePromptHolds';

const ALL = [true, false] as const;
const clear = { firstUseMayShow: false, holdUpsells: false };

describe('notifPrePromptMayQueue', () => {
    const open = { ...clear, alreadyQueued: false, waitsForFirstLog: false };

    it('queues when nothing holds it', () => {
        expect(notifPrePromptMayQueue(open)).toBe(true);
    });

    it.each([
        ['it was already queued in this mount', { alreadyQueued: true }],
        ['the account is in its quiet first days and has not logged yet', { waitsForFirstLog: true }],
        ['the first-use card is showing or may still show', { firstUseMayShow: true }],
        ['the free-Pro start is pending, armed or about to open', { holdUpsells: true }],
    ])('does not queue when %s', (_name, over) => {
        expect(notifPrePromptMayQueue({ ...open, ...over })).toBe(false);
    });

    it('is true for exactly one combination of the four facts', () => {
        let trues = 0;
        for (const alreadyQueued of ALL) for (const waitsForFirstLog of ALL) for (const firstUseMayShow of ALL) for (const holdUpsells of ALL) {
            if (notifPrePromptMayQueue({ alreadyQueued, waitsForFirstLog, firstUseMayShow, holdUpsells })) trues += 1;
        }
        expect(trues).toBe(1);
    });
});

describe('notifPrePromptMayShow (a queued ask is held, never dropped)', () => {
    it('shows only a pending ask with both holds off', () => {
        expect(notifPrePromptMayShow({ ...clear, pending: true })).toBe(true);
        expect(notifPrePromptMayShow({ ...clear, pending: false })).toBe(false);
        expect(notifPrePromptMayShow({ pending: true, firstUseMayShow: true, holdUpsells: false })).toBe(false);
        expect(notifPrePromptMayShow({ pending: true, firstUseMayShow: false, holdUpsells: true })).toBe(false);
        expect(notifPrePromptMayShow({ pending: true, firstUseMayShow: true, holdUpsells: true })).toBe(false);
    });
});

describe('scanGiftMayEvaluate', () => {
    const open = { ...clear, hasUser: true, dataLoaded: true, focused: true, hasVariant: true, alreadyAttempted: false };

    it('evaluates when the visit is ready and nothing holds it', () => {
        expect(scanGiftMayEvaluate(open)).toBe(true);
    });

    it.each([
        ['there is no signed-in user', { hasUser: false }],
        ['Home has not loaded its data', { dataLoaded: false }],
        ['Home is not focused', { focused: false }],
        ['the scan access has no announcement variant', { hasVariant: false }],
        ['it was already shown or acknowledged for this account', { alreadyAttempted: true }],
        ['the first-use card leads with the scan and states the allowance', { firstUseMayShow: true }],
        ['the free-Pro start is on its way ("3 free scans" would contradict "Every Pro feature is yours")', { holdUpsells: true }],
    ])('does not evaluate when %s', (_name, over) => {
        expect(scanGiftMayEvaluate({ ...open, ...over })).toBe(false);
    });
});

describe('firstUseHeldForPilot (F1)', () => {
    it.each(['eligible', 'not_started'])('holds the first-use card while the pilot has the account at %s', phase => {
        expect(firstUseHeldForPilot({ enabled: true, phase })).toBe(true);
    });

    it.each(['active', 'ending_soon', 'expired', 'subscribed', 'not_in_pilot', 'loading', 'unknown'])('does not hold it at %s', phase => {
        expect(firstUseHeldForPilot({ enabled: true, phase })).toBe(false);
    });

    it('never holds anything with the pilot off', () => {
        expect(firstUseHeldForPilot({ enabled: false, phase: 'eligible' })).toBe(false);
        expect(firstUseHeldForPilot({ enabled: false, phase: 'not_started' })).toBe(false);
    });
});

describe('referralHeldForPilot (F8)', () => {
    const base = { enabled: true, startPending: false, autoStartArmed: false };

    it.each(['loading', 'eligible', 'not_started', 'active', 'ending_soon'])('holds the card-backed invitation at %s', phase => {
        expect(referralHeldForPilot({ ...base, phase })).toBe(true);
    });

    it('releases it once the free Pro has expired, and outside the pilot', () => {
        expect(referralHeldForPilot({ ...base, phase: 'expired' })).toBe(false);
        expect(referralHeldForPilot({ ...base, phase: 'not_in_pilot' })).toBe(false);
        expect(referralHeldForPilot({ ...base, phase: 'subscribed' })).toBe(false);
        expect(referralHeldForPilot({ ...base, phase: 'unknown' })).toBe(false);
    });

    it('holds while a start is pending or armed, whatever the phase reads (legacy rules while it waits)', () => {
        expect(referralHeldForPilot({ ...base, phase: 'not_in_pilot', startPending: true })).toBe(true);
        expect(referralHeldForPilot({ ...base, phase: 'not_in_pilot', autoStartArmed: true })).toBe(true);
        // ...even on the expiry phase: a pending read may still turn into an active grant.
        expect(referralHeldForPilot({ ...base, phase: 'expired', startPending: true })).toBe(true);
    });

    it('holds nothing with the pilot off', () => {
        expect(referralHeldForPilot({ enabled: false, phase: 'active', startPending: true, autoStartArmed: true })).toBe(false);
    });
});
