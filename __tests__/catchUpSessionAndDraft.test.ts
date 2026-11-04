/**
 * The catch-up visit (lib/catchUpSession) and the scanner's saved review (lib/catchUpDraft).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    CATCHUP_DRAFT_CHANGED_EVENT,
    clearCatchUpDraft,
    draftUnsavedCount,
    parseCatchUpDraft,
    readCatchUpDraft,
    writeCatchUpDraft,
    type DraftRow,
} from '../lib/catchUpDraft';
import {
    SESSION_FRESH_MS,
    beginCatchUpMethod,
    clearAwaitingMethod,
    closeCatchUpSession,
    endCatchUpSession,
    getCatchUpSession,
    openCatchUpSession,
    patchCatchUpOutcome,
    resetCatchUpSessionForTests,
    setCatchUpOutcome,
    startNextRound,
    type CatchUpOutcome,
} from '../lib/catchUpSession';
import { DeviceEventEmitter } from 'react-native';

const U = 'user-1';
const outcome = (over: Partial<CatchUpOutcome> = {}): CatchUpOutcome => ({
    kind: 'reviewed_import', savedRows: 2, queuedRows: 0, unresolvedRows: 0, operationId: 'catchup:x-00001',
    factSynced: true, factFailed: false, txnId: null, noSpendDate: null, at: 1, ...over,
});

beforeEach(() => resetCatchUpSessionForTests());

describe('the visit', () => {
    it('opens with a write id minted once, and reopening within the window keeps it', () => {
        const a = openCatchUpSession(U, 1000);
        closeCatchUpSession(U);
        const b = openCatchUpSession(U, 2000);
        expect(a.operationId).toBe(b.operationId);
        expect(b.open).toBe(true);
    });

    it('a stale visit starts fresh, with a new write id and no old result', () => {
        const a = openCatchUpSession(U, 1000);
        setCatchUpOutcome(U, outcome(), 1500);
        closeCatchUpSession(U);
        const b = openCatchUpSession(U, 1000 + SESSION_FRESH_MS + 1);
        expect(b.operationId).not.toBe(a.operationId);
        expect(b.outcome).toBeNull();
    });

    it('choosing a way in closes the sheet and awaits the result', () => {
        openCatchUpSession(U, 1000);
        beginCatchUpMethod(U, 'scan');
        expect(getCatchUpSession(U)).toMatchObject({ open: false, awaiting: 'scan', outcome: null });
    });

    it('a result while awaiting reopens the sheet on it', () => {
        openCatchUpSession(U, 1000);
        beginCatchUpMethod(U, 'scan');
        expect(setCatchUpOutcome(U, outcome(), 1200)).toBe(true);
        expect(getCatchUpSession(U)).toMatchObject({ open: true, awaiting: null, outcome: { savedRows: 2 } });
    });

    it('a save with no visit in progress (a plain Add expense) opens nothing', () => {
        expect(setCatchUpOutcome(U, outcome(), 1200)).toBe(false);
        openCatchUpSession(U, 1000);
        closeCatchUpSession(U);
        expect(setCatchUpOutcome(U, outcome(), 1200)).toBe(false);
        expect(getCatchUpSession(U)?.open).toBe(false);
    });

    it('a result long after the visit began does not pop the sheet open', () => {
        openCatchUpSession(U, 1000);
        beginCatchUpMethod(U, 'scan');
        expect(setCatchUpOutcome(U, outcome(), 1000 + SESSION_FRESH_MS + 5)).toBe(false);
    });

    it('Add more gives a new write id and clears the result', () => {
        const a = openCatchUpSession(U, 1000);
        setCatchUpOutcome(U, outcome(), 1100);
        startNextRound(U, 1200);
        const s = getCatchUpSession(U);
        expect(s?.operationId).not.toBe(a.operationId);
        expect(s).toMatchObject({ open: true, outcome: null });
    });

    it('a way in that ended without a result stops being awaited', () => {
        openCatchUpSession(U, 1000);
        beginCatchUpMethod(U, 'type');
        clearAwaitingMethod(U);
        expect(getCatchUpSession(U)?.awaiting).toBeNull();
    });

    it('patches the shown result when the fact later syncs', () => {
        openCatchUpSession(U, 1000);
        setCatchUpOutcome(U, outcome({ factSynced: false }), 1100);
        patchCatchUpOutcome(U, { factSynced: true });
        expect(getCatchUpSession(U)?.outcome?.factSynced).toBe(true);
    });

    it("a different login never sees the previous account's visit", () => {
        openCatchUpSession(U, 1000);
        expect(getCatchUpSession('someone-else')).toBeNull();
        expect(getCatchUpSession(null)).toBeNull();
        endCatchUpSession(U);
        expect(getCatchUpSession(U)).toBeNull();
    });
});

describe('the saved review', () => {
    const row = (id: string, included = true): DraftRow => ({ id, merchant: 'Tesco', amount: 4.2, dateISO: '2026-11-03', included, category: 'Food' });

    beforeEach(async () => { await AsyncStorage.clear(); });

    it('keeps the rows and edits, and counts what is still ticked', async () => {
        await writeCatchUpDraft(U, [row('a'), row('b'), row('c', false)]);
        const draft = await readCatchUpDraft(U);
        expect(draft?.rows).toHaveLength(3);
        expect(draftUnsavedCount(draft)).toBe(2);
        expect(draft?.rows[0]).toMatchObject({ merchant: 'Tesco', amount: 4.2, dateISO: '2026-11-03', category: 'Food' });
    });

    it('a review with nothing ticked is no draft', async () => {
        await writeCatchUpDraft(U, [row('a')]);
        await writeCatchUpDraft(U, [row('a', false)]);
        expect(await readCatchUpDraft(U)).toBeNull();
    });

    it('an explicit discard clears it, and tells Home to re-read', async () => {
        const seen: unknown[] = [];
        const sub = DeviceEventEmitter.addListener(CATCHUP_DRAFT_CHANGED_EVENT, (e) => seen.push(e));
        await writeCatchUpDraft(U, [row('a')]);
        await clearCatchUpDraft(U);
        sub.remove();
        expect(await readCatchUpDraft(U)).toBeNull();
        expect(seen).toEqual([{ userId: U }, { userId: U }]);
    });

    it("is per account: another login finds none of it", async () => {
        await writeCatchUpDraft(U, [row('a')]);
        expect(await readCatchUpDraft('user-2')).toBeNull();
    });

    it('ignores malformed storage instead of throwing', () => {
        for (const raw of [null, '', 'nope', '{}', '{"v":2}', JSON.stringify({ v: 1, savedAt: 'x', rows: 'no' }), JSON.stringify({ v: 1, savedAt: 'x', rows: [{ id: 1 }] })]) {
            expect(parseCatchUpDraft(raw)).toBeNull();
        }
    });

    it('stores no image and no field outside the review rows', async () => {
        await writeCatchUpDraft(U, [row('a')]);
        const raw = (await AsyncStorage.getItem(`@stashai_catchup_draft_v1:${U}`)) ?? '';
        expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['rows', 'savedAt', 'v']);
    });
});
