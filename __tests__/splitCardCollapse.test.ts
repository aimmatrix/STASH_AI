// The fold rule for participant cards on the bill detail screen.
//
// The failure this guards against is not cosmetic: fold the wrong row and the
// viewer's own "Settle up" button — the one thing they opened the bill to do —
// disappears behind a tap they have no reason to make.

import fs from 'fs';
import path from 'path';

import { COLLAPSE_ABOVE_PARTICIPANTS, cardStartsExpanded } from '../lib/splitCardCollapse';

const base = {
    participantCount: 8,
    isMine: false,
    isCreator: false,
    status: 'pending',
    hideActions: false,
    pendingProof: false,
};

describe('cardStartsExpanded', () => {
    it('leaves small bills exactly as they were', () => {
        for (let n = 1; n <= COLLAPSE_ABOVE_PARTICIPANTS; n++) {
            expect(cardStartsExpanded({ ...base, participantCount: n })).toBe(true);
            // Even a settled stranger's row — nothing regresses below the line.
            expect(cardStartsExpanded({
                ...base, participantCount: n, status: 'paid',
            })).toBe(true);
        }
        expect(cardStartsExpanded({
            ...base, participantCount: COLLAPSE_ABOVE_PARTICIPANTS + 1, status: 'paid',
        })).toBe(false);
    });

    it('never folds your own unsettled row — Settle up stays in reach', () => {
        for (const status of ['pending', 'accepted']) {
            expect(cardStartsExpanded({ ...base, isMine: true, status })).toBe(true);
        }
    });

    it('folds your own row once it is settled', () => {
        expect(cardStartsExpanded({ ...base, isMine: true, status: 'paid' })).toBe(false);
        expect(cardStartsExpanded({ ...base, isMine: true, status: 'declined' })).toBe(false);
    });

    it('keeps a proof you have to rule on open — someone is blocked on you', () => {
        expect(cardStartsExpanded({
            ...base, isCreator: true, pendingProof: true,
        })).toBe(true);
    });

    it('folds routine chasing, which is what makes a long bill readable', () => {
        // Creator, big bill, nobody waiting on them: reminder and
        // mark-paid-in-cash are one tap away instead of on screen ten times.
        expect(cardStartsExpanded({ ...base, isCreator: true })).toBe(false);
        expect(cardStartsExpanded({ ...base, isCreator: true, status: 'paid' })).toBe(false);
    });

    it('folds a row that has no actions at all, whoever owns it', () => {
        // The organiser's own share on an owed_to_me bill: informational only.
        expect(cardStartsExpanded({ ...base, isMine: true, hideActions: true })).toBe(false);
        expect(cardStartsExpanded({
            ...base, isCreator: true, pendingProof: true, hideActions: true,
        })).toBe(false);
    });
});

describe('the bill detail screen actually folds on that rule', () => {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'app/split-bill/[id].tsx'),
        'utf8',
    );

    it('derives each card from cardStartsExpanded, not an ad-hoc condition', () => {
        expect(src).toContain('cardStartsExpanded({');
        expect(src).toMatch(/const expanded = cardFolds\[p\.id\] \?\? cardStartsExpanded/);
    });

    it('gates every action block and the item list on the fold', () => {
        // Each `styles.actions` block is a row of buttons inside a card; an
        // ungated one would keep showing while the card reads as folded.
        const actionBlocks = src.split('<View style={styles.actions}>').length - 1;
        expect(actionBlocks).toBeGreaterThan(0);
        expect(src.split('{showDetail && shows').length - 1).toBe(actionBlocks);
        expect(src).toContain('{showDetail && hasReceiptItems && (');
    });

    it('leaves the name a route to the per-person screen, not a fold toggle', () => {
        // Folding is the second half of the same problem the per-person screen
        // solves; it must not eat the way in. See app/split-bill/person/.
        expect(src).toContain('router.push(`/split-bill/person/${p.id}?bill=${bill.id}`');
    });

    it('shows no chevron on a card with nothing behind it', () => {
        expect(src).toContain('{hasFoldableDetail ? (');
    });
});
