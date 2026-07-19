import {
    buildAllGoalMemberIds,
    computeMessageReceipt,
    countEngagedOthers,
    extractUniqueMemberIdsFromGoalDetail,
    formatReceipt,
    normalizeUserId,
    resolveRecipientIds,
    resolveTotalOthers,
} from '../lib/goalChatReceipts';

describe('goal chat read receipts', () => {
    const sender = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const other = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    const third = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

    it('normalizes uuid casing for comparisons', () => {
        expect(normalizeUserId('ABC-DEF')).toBe('abc-def');
    });

    it('deduplicates owner and contributors when building member ids', () => {
        expect(buildAllGoalMemberIds(sender, [other, sender])).toEqual([sender, other]);
    });

    it('deduplicates duplicate creator rows from goal detail RPC', () => {
        const ids = extractUniqueMemberIdsFromGoalDetail({
            contributors: [
                { user_id: sender },
                { user_id: other },
                { user_id: sender },
            ],
        });
        expect(ids).toEqual([sender, other]);
    });

    it('counts engaged others from messages and views', () => {
        expect(countEngagedOthers([sender, other], [other], sender)).toBe(1);
        expect(countEngagedOthers([sender], [other], sender)).toBe(1);
        expect(countEngagedOthers([sender, other, third], [], sender)).toBe(2);
    });

    it('resolves totalOthers as 1 for a 2-person group', () => {
        expect(resolveTotalOthers([sender, other], [sender, other], [], sender)).toBe(1);
    });

    it('resolves totalOthers as 1 when DB is inflated but only one other person engaged', () => {
        expect(resolveTotalOthers([sender, other, third], [sender], [other], sender)).toBe(1);
    });

    it('resolves totalOthers as 2 for a real 3-person group with multiple engaged others', () => {
        expect(resolveTotalOthers([sender, other, third], [sender, other, third], [], sender)).toBe(2);
    });

    it('shows Read when the only other member has read (2-person group)', () => {
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other],
            [sender, other],
            [{ user_id: other, last_viewed_at: '2026-05-23T12:00:01.000Z' }],
            sender,
        );
        expect(receipt.totalOthers).toBe(1);
        expect(receipt.readByCount).toBe(1);
        expect(receipt.state).toBe('read');
        expect(formatReceipt(receipt)).toBe('Read');
    });

    it('shows Read when other only viewed (never sent) in a 2-person chat', () => {
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other],
            [sender],
            [{ user_id: other, last_viewed_at: '2026-05-23T12:00:01.000Z' }],
            sender,
        );
        expect(receipt.totalOthers).toBe(1);
        expect(receipt.state).toBe('read');
        expect(formatReceipt(receipt)).toBe('Read');
    });

    it('shows Read when DB has ghost member but only one other person engaged', () => {
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other, third],
            [sender, other],
            [{ user_id: other, last_viewed_at: '2026-05-23T12:00:01.000Z' }],
            sender,
        );
        expect(receipt.totalOthers).toBe(1);
        expect(receipt.state).toBe('read');
        expect(formatReceipt(receipt)).toBe('Read');
    });

    it('does not count the sender opening the chat as a read receipt', () => {
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other],
            [sender],
            [{ user_id: sender, last_viewed_at: '2026-05-23T12:00:01.000Z' }],
            sender,
        );
        expect(receipt.totalOthers).toBe(1);
        expect(receipt.readByCount).toBe(0);
        expect(formatReceipt(receipt)).toBe('Delivered');
    });

    it('shows Read by 1 of 2 when one of two other members has read (3-person group)', () => {
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other, third],
            [sender, other, third],
            [{ user_id: other, last_viewed_at: '2026-05-23T12:00:01.000Z' }],
            sender,
        );
        expect(receipt.totalOthers).toBe(2);
        expect(receipt.readByCount).toBe(1);
        expect(receipt.state).toBe('partial');
        expect(formatReceipt(receipt)).toBe('Read by 1 of 2');
    });

    it('filters silent observer (member who viewed but never typed) from denominator', () => {
        // 3 DB members: sender + activeTyper + silentObserver.
        // silentObserver has a view row but never sent a message.
        // When activeTyper reads sender's message, receipt should show "Read"
        // (silentObserver is filtered — sender isn't really chatting with them).
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other, third], // 3 db members
            [sender, other],         // only sender + `other` have ever typed
            [
                { user_id: other, last_viewed_at: '2026-05-23T12:00:01.000Z' },
                { user_id: third, last_viewed_at: '2026-05-22T00:00:00.000Z' }, // silent observer
            ],
            sender,
        );
        expect(receipt.totalOthers).toBe(1);
        expect(receipt.readByCount).toBe(1);
        expect(receipt.state).toBe('read');
        expect(formatReceipt(receipt)).toBe('Read');
    });

    it('Tokyo-Trip-style 3-member group with silent owner shows Read', () => {
        // Mirrors the production case: owner joined, opened the chat once
        // weeks ago, never sent anything; two contributors actively chat.
        const owner = 'oooooooo-oooo-oooo-oooo-oooooooooooo';
        const activeFriend = other;
        const me = third;
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: me },
            [owner, activeFriend, me],     // db roster
            [activeFriend, me],            // who has actually typed
            [
                { user_id: owner, last_viewed_at: '2026-05-18T00:00:00.000Z' }, // stale
                { user_id: activeFriend, last_viewed_at: '2026-05-23T12:00:30.000Z' },
                { user_id: me, last_viewed_at: '2026-05-23T12:00:00.000Z' },
            ],
            me,
        );
        expect(receipt.totalOthers).toBe(1);
        expect(receipt.readByCount).toBe(1);
        expect(formatReceipt(receipt)).toBe('Read');
    });

    it('D2 regression — a departed member\'s stale view row cannot fake "Read"', () => {
        // `fourth` has since left the goal (no longer in dbMemberIds), but their
        // old view row is still present in `views` with a last_viewed_at AFTER
        // the message time. The real current recipient (`other`) has typed
        // before but has NOT viewed this particular message. Before the D2 fix,
        // readByUserIds counted every row in `views` regardless of current
        // membership, so `fourth`'s stale row alone satisfied
        // readByCount >= totalOthers and the bubble showed "Read" even though
        // the real other member never saw it.
        const fourth = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other], // current DB roster — fourth has left
            [sender, other], // other has typed before → counted in the denominator
            [
                { user_id: fourth, last_viewed_at: '2026-05-23T12:00:05.000Z' }, // departed member's stale row
            ],
            sender,
        );
        expect(receipt.totalOthers).toBe(1);
        expect(receipt.readByCount).toBe(0);
        expect(receipt.state).toBe('delivered');
        expect(formatReceipt(receipt)).toBe('Delivered');
    });

    it('resolveRecipientIds excludes a departed member from the recipient set', () => {
        const fourth = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
        // fourth typed in the past but has since left the goal (not in dbMemberIds).
        expect(resolveRecipientIds([sender, other], [sender, other, fourth], [], sender)).toEqual([
            normalizeUserId(other),
        ]);
    });

    it('shows Read when every other member has read in a larger group', () => {
        const receipt = computeMessageReceipt(
            { id: 'm1', created_at: '2026-05-23T12:00:00.000Z', sender_id: sender },
            [sender, other, third],
            [sender, other, third],
            [
                { user_id: other, last_viewed_at: '2026-05-23T12:00:01.000Z' },
                { user_id: third, last_viewed_at: '2026-05-23T12:00:02.000Z' },
            ],
            sender,
        );
        expect(receipt.state).toBe('read');
        expect(formatReceipt(receipt)).toBe('Read');
    });
});
