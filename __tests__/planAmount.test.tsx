/**
 * PlanAmount: the journey's one hero-number component (BUILD-SPEC Wave 0, item 2).
 *
 *  (a) the split: whole units big, pence small, driven by formatMoney so every
 *      language and symbol the flow supports splits the same way it formats.
 *  (b) the draw: preset sizes, colours, the unit, one accessible element whose
 *      label is the full amount, and right-to-left.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { stripIsolates } from '../lib/currencyBidi';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import {
    PLAN_AMOUNT_MAX_FONT_MULTIPLIER,
    PLAN_AMOUNT_PRESETS,
    PlanAmount,
    splitMoney,
} from '../components/onboarding/plan/ui/PlanAmount';
import { moneyFont, text as textToken } from '../constants/designTokens';

afterEach(() => setActiveTranslationLanguage('en'));

describe('splitMoney', () => {
    it('splits whole units from pence and keeps formatMoney as the label', () => {
        const parts = splitMoney(33.28, '£');
        expect(stripIsolates(parts.whole)).toBe('£33');
        expect(stripIsolates(parts.fraction)).toBe('.28');
        expect(parts.label).toBe(formatMoney(33.28, '£'));
        // The isolate formatMoney opens in `whole` is closed in `fraction`.
        expect(parts.whole + parts.fraction).toBe(parts.label);
    });

    it('draws a whole number with no pence, as formatMoney does', () => {
        const parts = splitMoney(34, '£');
        expect(stripIsolates(parts.whole)).toBe('£34');
        expect(parts.fraction).toBe('');
        expect(parts.label).toBe(formatMoney(34, '£'));
    });

    it('keeps thousands separators in the whole part', () => {
        const parts = splitMoney(1234.5, '£');
        expect(stripIsolates(parts.whole)).toBe('£1,234');
        expect(stripIsolates(parts.fraction)).toBe('.50');
    });

    it('splits on the decimal comma for comma-decimal languages', () => {
        const de = splitMoney(1234.5, '€', 'de');
        expect(stripIsolates(de.whole)).toBe('€1.234');
        expect(stripIsolates(de.fraction)).toBe(',50');
        const fr = splitMoney(1234.5, '€', 'fr');
        expect(stripIsolates(fr.whole)).toBe('€1 234');
        expect(stripIsolates(fr.fraction)).toBe(',50');
    });

    it('keeps the minus sign with the symbol in the whole part', () => {
        const parts = splitMoney(-12.5, '£');
        expect(stripIsolates(parts.whole)).toBe('−£12');
        expect(stripIsolates(parts.fraction)).toBe('.50');
        expect(parts.label).toBe(formatMoney(-12.5, '£'));
    });

    it('splits an amount whose symbol is Arabic script', () => {
        const parts = splitMoney(122.5, 'د.إ');
        expect(stripIsolates(parts.whole)).toBe('د.إ122');
        expect(stripIsolates(parts.fraction)).toBe('.50');
        expect(parts.whole + parts.fraction).toBe(parts.label);
    });

    it('rounds to whole units and never draws pence for a zero-decimal currency', () => {
        const parts = splitMoney(1234.56, '¥', undefined, true);
        expect(stripIsolates(parts.whole)).toBe('¥1,235');
        expect(parts.fraction).toBe('');
        expect(parts.label).toBe(formatMoney(1235, '¥'));
    });

    it('draws formatMoney\'s em dash, unsplit, for a missing or non-finite amount', () => {
        for (const missing of [null, undefined, NaN, Infinity]) {
            const parts = splitMoney(missing as number | null | undefined, '£');
            expect(parts).toEqual({ whole: '—', fraction: '', label: '—' });
        }
    });

    it('always reassembles to exactly the formatted amount', () => {
        for (const amount of [0, 0.5, 0.05, 9.99, 33.28, 100, 733.99, 12345.67, -0.5, -680]) {
            for (const language of [undefined, 'en', 'de', 'fr', 'es', 'nl', 'it', 'tr']) {
                const parts = splitMoney(amount, '£', language);
                expect(parts.whole + parts.fraction).toBe(parts.label);
                expect(parts.label).toBe(formatMoney(amount, '£', language));
            }
        }
    });
});

function flat(node: { props: { style?: unknown } }) {
    return StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
}

describe('PlanAmount', () => {
    it('draws the hero preset: 64/70 whole, 36 pence in the same run, 20/26 unit', () => {
        const { getByTestId, getByText, toJSON } = render(
            <PlanAmount amount={33.28} symbol="£" unit="a day" testID="amount" />,
        );
        const parts = splitMoney(33.28, '£');
        const whole = getByText(parts.whole, { exact: false });
        const wholeStyle = flat(whole);
        expect(wholeStyle).toMatchObject({
            fontFamily: moneyFont,
            fontSize: 64,
            lineHeight: 70,
            letterSpacing: -1,
            color: textToken.bright,
        });
        // The pence are NESTED in the same text run: one baseline, never split by a wrap.
        const fraction = getByText(parts.fraction);
        expect(flat(fraction)).toMatchObject({ fontFamily: moneyFont, fontSize: 36, color: textToken.primary });
        const tree = toJSON() as { children: { type: string; children: unknown[] }[] };
        const figure = tree.children[0];
        expect(figure.type).toBe('Text');
        expect((figure.children[1] as { type: string }).type).toBe('Text');
        expect(figure.children[0]).toBe(parts.whole);
        expect(flat(getByText('a day'))).toMatchObject({ fontSize: 20, lineHeight: 26, color: textToken.secondary });
        expect(getByTestId('amount')).toBeTruthy();
    });

    it.each([
        ['large', 44, 50, 26],
        ['medium', 28, 34, 17],
    ] as const)('draws the %s preset', (size, wholeSize, wholeLine, fractionSize) => {
        const { getByText } = render(<PlanAmount amount={12.34} symbol="£" size={size} />);
        const parts = splitMoney(12.34, '£');
        expect(flat(getByText(parts.whole, { exact: false }))).toMatchObject({ fontSize: wholeSize, lineHeight: wholeLine });
        expect(flat(getByText(parts.fraction))).toMatchObject({ fontSize: fractionSize });
        expect(PLAN_AMOUNT_PRESETS[size].whole.fontSize).toBe(wholeSize);
    });

    it('defaults to the hero size', () => {
        const { getByText } = render(<PlanAmount amount={5.5} symbol="£" />);
        expect(flat(getByText(splitMoney(5.5, '£').whole, { exact: false }))).toMatchObject({ fontSize: 64 });
    });

    it('is one accessible element labelled with the full amount', () => {
        const { getByLabelText, queryAllByLabelText } = render(<PlanAmount amount={33.28} symbol="£" />);
        const label = formatMoney(33.28, '£');
        const element = getByLabelText(label);
        expect(element.props.accessible).toBe(true);
        // Exactly one element carries a label: no separate "33" and "28" to read out.
        expect(queryAllByLabelText(/./)).toHaveLength(1);
    });

    it('adds the unit to the spoken label', () => {
        const { getByLabelText } = render(<PlanAmount amount={33.28} symbol="£" unit="a day" />);
        expect(getByLabelText(formatMoney(33.28, '£') + ' a day')).toBeTruthy();
    });

    it('lets a caller replace the spoken label', () => {
        const { getByLabelText } = render(
            <PlanAmount amount={33.28} symbol="£" unit="a day" accessibilityLabel="About £33 a day until 6 Nov" />,
        );
        expect(getByLabelText('About £33 a day until 6 Nov')).toBeTruthy();
    });

    it('draws a whole number as the whole part only', () => {
        const { queryByText, getByText } = render(<PlanAmount amount={34} symbol="£" />);
        expect(getByText(formatMoney(34, '£'))).toBeTruthy();
        expect(queryByText('.00', { exact: false })).toBeNull();
    });

    it('draws no pence for a zero-decimal currency', () => {
        const { getByLabelText, queryByText } = render(<PlanAmount amount={1234.56} symbol="¥" zeroDecimal />);
        expect(getByLabelText(formatMoney(1235, '¥'))).toBeTruthy();
        expect(queryByText('.56', { exact: false })).toBeNull();
    });

    it('draws an em dash for a missing amount', () => {
        const { getByText } = render(<PlanAmount amount={null} symbol="£" />);
        expect(getByText('—')).toBeTruthy();
    });

    it('can recolour the figure without touching the unit', () => {
        const { getByText } = render(<PlanAmount amount={12.5} symbol="£" color="#f59e0b" unit="short" />);
        const parts = splitMoney(12.5, '£');
        expect(flat(getByText(parts.whole, { exact: false })).color).toBe('#f59e0b');
        expect(flat(getByText(parts.fraction)).color).toBe('#f59e0b');
        expect(flat(getByText('short')).color).toBe(textToken.secondary);
    });

    it('caps every run at 1.6x the system text size and never lets the figure wrap', () => {
        const { getByText } = render(<PlanAmount amount={33.28} symbol="£" unit="a day" />);
        const parts = splitMoney(33.28, '£');
        for (const node of [getByText(parts.whole, { exact: false }), getByText(parts.fraction), getByText('a day')]) {
            expect(node.props.maxFontSizeMultiplier).toBe(PLAN_AMOUNT_MAX_FONT_MULTIPLIER);
        }
        expect(PLAN_AMOUNT_MAX_FONT_MULTIPLIER).toBe(1.6);
        const figure = getByText(parts.whole, { exact: false });
        expect(figure.props.numberOfLines).toBe(1);
        expect(figure.props.adjustsFontSizeToFit).toBe(true);
    });

    it('sits on a baseline row that wraps, and reverses for right-to-left', () => {
        const ltr = render(<PlanAmount amount={33.28} symbol="£" unit="a day" testID="row" />);
        expect(flat(ltr.getByTestId('row'))).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' });
        ltr.unmount();

        setActiveTranslationLanguage('ar');
        const rtl = render(<PlanAmount amount={33.28} symbol="£" unit="a day" testID="row" />);
        expect(flat(rtl.getByTestId('row')).flexDirection).toBe('row-reverse');
    });

    it('keeps the figure left-to-right inside its isolate in Arabic', () => {
        setActiveTranslationLanguage('ar');
        const { getByLabelText } = render(<PlanAmount amount={33.28} symbol="£" />);
        const label = getByLabelText(formatMoney(33.28, '£')).props.accessibilityLabel as string;
        expect(label.startsWith('⁦')).toBe(true);
        expect(label.endsWith('⁩')).toBe(true);
    });

    it('translates a fixed English unit and lets other text through unchanged', () => {
        setActiveTranslationLanguage('de');
        const translated = translateUiString('Today');
        // 'Today' is a generic source string with a German entry; the unit goes through the translator.
        expect(translated).not.toBe('Today');
        const { getByText, getByLabelText, rerender } = render(<PlanAmount amount={5.5} symbol="€" language="de" unit="Today" />);
        expect(getByText(translated)).toBeTruthy();
        expect(getByLabelText(formatMoney(5.5, '€', 'de') + ' ' + translated)).toBeTruthy();
        // Text that is not a source key (a tf() result, a name) is untouched.
        rerender(<PlanAmount amount={5.5} symbol="€" language="de" unit="until 6 Nov" />);
        expect(getByText('until 6 Nov')).toBeTruthy();
    });
});
