/**
 * Regression for split-bill / payment-method fields hiding under the keyboard.
 *
 * Insets and KeyboardAvoidingView only shrink the viewport. The focused field
 * (sort code, IBAN, the last amount) still sits under the keyboard unless we
 * measure it in window space and scroll by the overlap — including the iOS
 * Done accessory, which insets often miss.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { scrollDeltaToClearKeyboard, revealFocusedInput } from '../lib/keyboardSafeScroll';
import { KeyboardSafeScrollContext } from '../components/KeyboardSafeScroll';
import { TextInput } from '../components/TextInput';

const ROOT = path.join(__dirname, '..');

describe('scrollDeltaToClearKeyboard', () => {
    it('is 0 when the field is already above the keyboard', () => {
        expect(scrollDeltaToClearKeyboard(100, 48, 500, 56)).toBe(0);
    });

    it('is 0 when the field sits exactly on the padded keyboard edge', () => {
        // visible bottom = 500 - 56 = 444; input bottom = 396 + 48 = 444
        expect(scrollDeltaToClearKeyboard(396, 48, 500, 56)).toBe(0);
    });

    it('returns the overlap plus extra gap when the field is covered', () => {
        // input bottom = 480 + 48 = 528; visible bottom = 500 - 56 = 444; delta = 84
        expect(scrollDeltaToClearKeyboard(480, 48, 500, 56)).toBe(84);
    });

    it('ignores non-finite measurements instead of scrolling to NaN', () => {
        expect(scrollDeltaToClearKeyboard(Number.NaN, 48, 500, 56)).toBe(0);
        expect(scrollDeltaToClearKeyboard(100, 48, Number.POSITIVE_INFINITY, 56)).toBe(0);
    });
});

describe('revealFocusedInput', () => {
    it('does not scroll when the caret is already visible', () => {
        const scrollTo = jest.fn();
        revealFocusedInput({
            measureInWindow: (cb) => cb(0, 100, 320, 48),
            keyboardTop: 500,
            extraGap: 56,
            currentOffset: 0,
            scrollTo,
        });
        expect(scrollTo).not.toHaveBeenCalled();
    });

    it('scrolls from the current offset by the covered amount', () => {
        const scrollTo = jest.fn();
        revealFocusedInput({
            measureInWindow: (cb) => cb(0, 480, 320, 48),
            keyboardTop: 500,
            extraGap: 56,
            currentOffset: 20,
            scrollTo,
        });
        expect(scrollTo).toHaveBeenCalledWith(104);
    });

    it('no-ops when the node cannot be measured', () => {
        const scrollTo = jest.fn();
        revealFocusedInput({
            keyboardTop: 500,
            extraGap: 56,
            currentOffset: 0,
            scrollTo,
        });
        expect(scrollTo).not.toHaveBeenCalled();
    });
});

describe('TextInput', () => {
    it('asks the nearest KeyboardSafeScroll to reveal the field on focus', () => {
        const onInputFocus = jest.fn();
        const ui = render(
            <KeyboardSafeScrollContext.Provider value={{ onInputFocus }}>
                <TextInput testID="field" />
            </KeyboardSafeScrollContext.Provider>,
        );
        fireEvent(ui.getByTestId('field'), 'focus');
        expect(onInputFocus).toHaveBeenCalled();
    });
});

describe('split-bill money forms', () => {
    it('wrap their fields in KeyboardSafeScroll so the caret cannot hide under the keyboard', () => {
        const files = [
            'app/payment-methods.tsx',
            'app/split-bill/iou.tsx',
            'app/split-bill/create.tsx',
            'app/split-bill/edit/[id].tsx',
            'app/join-split/[code].tsx',
            'components/ManualBankAccountForm.tsx',
        ];
        const missing = files.filter((rel) => {
            const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
            return !src.includes('KeyboardSafeScroll');
        });
        expect(missing).toEqual([]);
    });

    it('keeps the Quick IOU friend list collapsed so amount + save stay on screen', () => {
        const src = fs.readFileSync(path.join(ROOT, 'app/split-bill/iou.tsx'), 'utf8');
        expect(src).toMatch(/collapsible/);
        expect(src).toMatch(/defaultExpanded=\{false\}/);
        expect(src).toMatch(/collapseOnSelect/);
    });
});
