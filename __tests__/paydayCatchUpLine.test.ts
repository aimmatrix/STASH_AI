/**
 * lib/paydayCatchUp.ts paydayCatchUpLine: the payday modal's line for a credit
 * that is not "today's pay". Live, 1 Oct 2026: the missed 25 Sep payday was
 * credited at 00:36 and announced as if it had just arrived.
 */
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { stripIsolates } from '../lib/currencyBidi';
import { paydayCatchUpLine } from '../lib/paydayCatchUp';

const now = new Date(2026, 9, 1, 0, 36); // 1 Oct 2026, 00:36
const line = (info: Parameters<typeof paydayCatchUpLine>[0], at: Date = now) => paydayCatchUpLine(info, at);
const catchUp = { amount: 800, currencySymbol: '£', paidOn: '2026-09-25', catchUp: true, cycles: 1 };

afterEach(() => setActiveTranslationLanguage('en'));

describe('a single missed payday names its day', () => {
    it('says which pay was added: "Your £800 from 25 Sep has been added"', () => {
        const text = stripIsolates(line(catchUp)!);
        expect(text).toMatch(/^Your £800 from 25 Sep\w* has been added$/);
    });

    it('reads the stored day as that calendar day (never the UTC-midnight day before)', () => {
        // 2026-09-25 parsed with new Date('2026-09-25') is 24 Sep in every UTC-negative zone.
        expect(stripIsolates(line({ ...catchUp, paidOn: '2026-09-01' })!)).toMatch(/from 1 Sep\w* has/);
        expect(stripIsolates(line({ ...catchUp, paidOn: '2026-09-30' })!)).toMatch(/from 30 Sep\w* has/);
    });

    it("adds the year only when it is not this year's", () => {
        expect(stripIsolates(line({ ...catchUp, paidOn: '2025-12-25' })!)).toMatch(/from 25 Dec 2025 has/);
        expect(stripIsolates(line(catchUp)!)).not.toMatch(/2026/);
    });

    it('keeps pence, drops trailing zeros, groups thousands', () => {
        expect(stripIsolates(line({ ...catchUp, amount: 800.5 })!)).toContain('£800.5 from');
        expect(stripIsolates(line({ ...catchUp, amount: 1234.56 })!)).toContain('£1,234.56 from');
        expect(stripIsolates(line({ ...catchUp, amount: 2400 })!)).toContain('£2,400 from');
    });

    it('isolates the amount so an Arabic-script symbol cannot reorder it', () => {
        const text = line({ ...catchUp, currencySymbol: 'د.إ', amount: 2400 })!;
        expect(text).toContain('⁦د.إ‎2,400⁩');
    });
});

describe('several paydays at once do not pretend to be one dated payday', () => {
    it('"Your £2,400 of earlier pay has been added", no day', () => {
        const text = stripIsolates(line({ ...catchUp, amount: 2400, cycles: 3 })!);
        expect(text).toBe('Your £2,400 of earlier pay has been added');
    });

    it('a catch-up whose day is unknown or unreadable falls back to the same wording', () => {
        expect(stripIsolates(line({ ...catchUp, paidOn: undefined })!)).toBe('Your £800 of earlier pay has been added');
        expect(stripIsolates(line({ ...catchUp, paidOn: 'yesterday' })!)).toBe('Your £800 of earlier pay has been added');
    });
});

describe("pay that is due today keeps the modal's own line", () => {
    it('null for a same-day payday, and for a result from before this field existed', () => {
        expect(line({ amount: 800, currencySymbol: '£', paidOn: '2026-10-01', catchUp: false, cycles: 1 })).toBeNull();
        expect(line({ amount: 800, currencySymbol: '£' })).toBeNull();
    });
});

describe('in the app language', () => {
    it('German: translated, informal, tokens filled, never left as {amount} / {date}', () => {
        setActiveTranslationLanguage('de');
        const text = stripIsolates(line(catchUp)!);
        expect(text).toMatch(/^Deine £800 vom 25\. Sep\w*\.? wurden hinzugefügt$/);
        expect(text).not.toMatch(/[{}]/);
    });

    it('every language fills both tokens', () => {
        for (const lang of ['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr'] as const) {
            setActiveTranslationLanguage(lang);
            for (const info of [catchUp, { ...catchUp, cycles: 2 }]) {
                const text = line(info)!;
                expect(text).not.toMatch(/[{}]/);
                expect(text).not.toMatch(/^Your /);
                expect(stripIsolates(text)).toContain('800');
            }
        }
    });
});
