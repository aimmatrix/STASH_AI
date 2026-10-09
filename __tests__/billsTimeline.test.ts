import { dueWithin, groupBillsTimeline, makeTimelineItem } from '../lib/billsTimeline';

const today = new Date(2026, 9, 10); // 10 Oct 2026

const mk = (key: string, y: number, m: number, d: number, amount = 10) =>
    makeTimelineItem({ key, kind: 'bill', name: key, amount, currencyCode: 'GBP', date: new Date(y, m, d), source: null }, today);

describe('billsTimeline', () => {
    it('merges, sorts by date and buckets into week / later / month groups', () => {
        const groups = groupBillsTimeline([
            mk('gym', 2026, 10, 3),
            mk('rent', 2026, 9, 12),
            mk('prime', 2026, 9, 25),
            mk('spotify', 2026, 9, 13),
        ], today);
        expect(groups.map(g => g.id)).toEqual(['week', 'later-this-month', '2026-11']);
        expect(groups[0].items.map(i => i.key)).toEqual(['rent', 'spotify']);
    });

    it('treats overdue items as this week', () => {
        const groups = groupBillsTimeline([mk('late', 2026, 9, 8)], today);
        expect(groups[0].id).toBe('week');
        expect(groups[0].items[0].days).toBe(-2);
    });

    it('counts calendar days across the October clock change', () => {
        const before = new Date(2026, 9, 24);
        const after = makeTimelineItem(
            { key: 'x', kind: 'bill', name: 'x', amount: 1, currencyCode: 'GBP', date: new Date(2026, 9, 26), source: null },
            before,
        );
        expect(after.days).toBe(2);
    });

    it('sums only same-currency items inside the window', () => {
        const items = [mk('a', 2026, 9, 12, 520), mk('b', 2026, 9, 25, 4.49)];
        expect(dueWithin(items, 6, 'GBP')).toBe(520);
        expect(dueWithin(items, 6, 'USD')).toBe(0);
        expect(dueWithin([...items, mk('stale', 2026, 6, 21, 176.94)], 6, 'GBP')).toBe(520);
    });
});
