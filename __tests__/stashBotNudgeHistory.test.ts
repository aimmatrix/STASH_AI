import AsyncStorage from '@react-native-async-storage/async-storage';
import { NUDGE_HISTORY_KEY, loadNudgeHistory, pruneNudgeHistory, recordNudge, withNudgeShown } from '../lib/stashBot/nudgeHistory';

const NOW = Date.UTC(2026, 9, 20, 12);
const DAY = 86_400_000;

beforeEach(() => AsyncStorage.clear());

describe('nudge history (device only)', () => {
    it('drops entries older than two days, from the future, or malformed', () => {
        const h = pruneNudgeHistory({
            shown: [{ id: 'old', at: NOW - 2 * DAY - 1 }, { id: 'ok', at: NOW - DAY }, { id: 'future', at: NOW + DAY }, { id: 3, at: NOW }, null, { id: 'nan', at: NaN }],
            tapped: 'nope',
        }, NOW);
        expect(h).toEqual({ shown: [{ id: 'ok', at: NOW - DAY }], tapped: [] });
    });

    it('keeps only the newest 40', () => {
        let h = pruneNudgeHistory(null, NOW);
        for (let i = 0; i < 50; i++) h = withNudgeShown(h, `n${i}`, NOW - (50 - i) * 1000);
        expect(h.shown).toHaveLength(40);
        expect(h.shown[39].id).toBe('n49');
    });

    it('records per user, and a show and a tap fired together both land', async () => {
        await Promise.all([recordNudge('u1', 'shown', 'hello', NOW), recordNudge('u1', 'tapped', 'hello', NOW + 1)]);
        expect(await loadNudgeHistory('u1', NOW + 2)).toEqual({ shown: [{ id: 'hello', at: NOW }], tapped: [{ id: 'hello', at: NOW + 1 }] });
        expect(await loadNudgeHistory('u2', NOW)).toEqual({ shown: [], tapped: [] });
    });

    it('a corrupt record reads as empty instead of throwing', async () => {
        await AsyncStorage.setItem(NUDGE_HISTORY_KEY + 'u1', '{not json');
        expect(await loadNudgeHistory('u1', NOW)).toEqual({ shown: [], tapped: [] });
    });
});
