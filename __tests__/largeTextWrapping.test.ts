/**
 * Large-text walk (2.3.6): rows that cut names to "…" at the largest iOS text size now
 * wrap to a second line, and Home's Activity card stacks name over amount, so nothing
 * reads "Stash…", "Summer with…", "Oakmoor Clo…", "purcha…" or breaks mid-word.
 * Source-level guards: these screens are too heavy to render here.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('large-text wrapping', () => {
    it('Profile rows: the label never shrinks to "Stash…"; label and value wrap to two lines', () => {
        const profile = read('app/(tabs)/profile.tsx');
        expect(profile).toContain('<Text style={styles.rowLabel} numberOfLines={2}>{label}</Text>');
        expect(profile).toMatch(/styles\.rowValue, mono && styles\.rowValueMono\]\} numberOfLines=\{2\}/);
        expect(profile).toMatch(/rowLabel: \{ flexShrink: 0, maxWidth: '45%'/);
        expect(profile).toMatch(/<Text style=\{styles\.identityMeta\} numberOfLines=\{2\}/);
    });

    it('Goals: the goal name gets two lines and the Atlas sentence three at large text', () => {
        const card = read('components/GoalProgressCard.tsx');
        expect(card).toContain('<Text style={styles.name} numberOfLines={2} translate={false}>{goal.name}</Text>');
        expect(card).toContain('const atlasLines = fontScale > 1.2 ? 3 : 2;');
        expect(card).not.toMatch(/atlasText\} numberOfLines=\{2\}/);
    });

    it('Calendar: subscription names and dates wrap to two lines', () => {
        const card = read('components/calendar/SubscriptionsCard.tsx');
        expect(card).toContain('<Text style={styles.subName} numberOfLines={2} translate={false}>');
        expect(card).toContain('<Text style={styles.subDate} numberOfLines={2} translate={false}>');
    });

    it('Chat: the What-if line wraps instead of "purcha…"', () => {
        const chat = read('app/(tabs)/chat.tsx');
        expect(chat).toMatch(/statusLabelDelivered\]\} numberOfLines=\{2\}>\s*\{translateUiString\('See your balance after a purchase'\)\}/);
    });

    it('Home Activity: name stacks over amount above the large-text threshold', () => {
        const home = read('app/(tabs)/index.tsx');
        expect(home).toContain('const ACTIVITY_STACK_ABOVE = 1.15;');
        expect(home).toContain('useWindowDimensions().fontScale > ACTIVITY_STACK_ABOVE');
        expect(home).toContain('style={[styles.transaction, stackActivityRows && styles.transactionStacked]}');
    });
});
