/**
 * Regression guard for the keyboard "Done" affordance (2026-09-02).
 *
 * Every text input in the app must give the user a way to put the keyboard
 * away. On iOS that is a "Done" bar above the keyboard, mounted ONE PER INPUT by
 * components/TextInput (and components/BottomSheetTextInput for gorhom sheets).
 *
 * Why per-input: on the New Architecture an <InputAccessoryView> binds to the
 * FIRST text input in the window carrying its nativeID, once, in
 * didMoveToWindow (RCTInputAccessoryComponentView.mm). The old pattern — one
 * <KeyboardDoneBar nativeID="x"/> per screen shared by several
 * inputAccessoryViewID="x" fields — therefore only ever worked for one field,
 * and every other field with that ID lost even the native number-pad toolbar
 * (RN skips it whenever an inputAccessoryViewID is set). Onboarding was the
 * worst case: 14 fields, one bar.
 *
 * Supersedes numericKeyboardDoneBar.test.tsx (number pads used the native
 * `inputAccessoryViewButtonLabel` toolbar; they now share the app bar so every
 * keyboard looks the same).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Keyboard, Platform } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import { TextInput } from '../components/TextInput';

const ROOT = path.join(__dirname, '..');

const renderField = (props: React.ComponentProps<typeof TextInput> = {}) => {
    const utils = render(<TextInput testID="field" {...props} />);
    return { ...utils, field: utils.getByTestId('field') };
};

const withPlatform = (os: typeof Platform.OS, run: () => void) => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    try {
        run();
    } finally {
        Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    }
};

/** Walk a directory for .ts/.tsx sources, skipping tests and build output. */
function sourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '__tests__') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...sourceFiles(full));
        else if (/\.tsx?$/.test(entry.name)) out.push(full);
    }
    return out;
}

describe('per-input keyboard Done bar', () => {
    // RN's jest TextInput mock shares one `focus` jest.fn across instances.
    beforeEach(() => jest.clearAllMocks());

    it('gives every iOS input its own bar, whatever the keyboard type', () => {
        for (const keyboardType of ['default', 'email-address', 'numeric', 'number-pad', 'decimal-pad', 'phone-pad'] as const) {
            const { field, getByText, unmount } = renderField({ keyboardType });
            expect(field.props.inputAccessoryViewID).toEqual(expect.stringMatching(/^keyboardDone/));
            // The bar is linked to THIS input, not a screen-wide ID.
            expect(getByText('Done').parent).toBeTruthy();
            unmount();
        }
    });

    it('covers multiline inputs, whose return key inserts a newline', () => {
        const { field, getByText } = renderField({ multiline: true });
        expect(field.props.inputAccessoryViewID).toEqual(expect.stringMatching(/^keyboardDone/));
        expect(getByText('Done')).toBeTruthy();
    });

    it('never lets two inputs share an accessory ID', () => {
        const { getByTestId } = render(
            <>
                <TextInput testID="a" />
                <TextInput testID="b" keyboardType="decimal-pad" />
            </>,
        );
        const a = getByTestId('a').props.inputAccessoryViewID;
        const b = getByTestId('b').props.inputAccessoryViewID;
        expect(a).toBeTruthy();
        expect(b).toBeTruthy();
        expect(a).not.toBe(b);
    });

    it('can be opted out of, which is how app/(auth) stays accessory-free', () => {
        const { field, queryByText } = renderField({ doneAccessory: false, keyboardType: 'number-pad' });
        expect(field.props.inputAccessoryViewID).toBeUndefined();
        expect(field.props.inputAccessoryViewButtonLabel).toBeUndefined();
        expect(queryByText('Done')).toBeNull();
    });

    it('never overrides an accessory the caller set up itself', () => {
        const own = renderField({ inputAccessoryViewID: 'ownBar' });
        expect(own.field.props.inputAccessoryViewID).toBe('ownBar');
        expect(own.queryByText('Done')).toBeNull();
        own.unmount();

        const labelled = renderField({ keyboardType: 'decimal-pad', inputAccessoryViewButtonLabel: 'Next' });
        expect(labelled.field.props.inputAccessoryViewID).toBeUndefined();
        expect(labelled.field.props.inputAccessoryViewButtonLabel).toBe('Next');
        expect(labelled.queryByText('Done')).toBeNull();
    });

    it('adds nothing on Android, which has its own dismiss affordances', () => {
        withPlatform('android', () => {
            const { field, queryByText } = renderField({ keyboardType: 'decimal-pad' });
            expect(field.props.inputAccessoryViewID).toBeUndefined();
            expect(queryByText('Done')).toBeNull();
        });
    });

    it('labels the return key "Done" on single-line inputs that did not choose one', () => {
        expect(renderField().field.props.returnKeyType).toBe('done');
        expect(renderField({ returnKeyType: 'next' }).field.props.returnKeyType).toBe('next');
        // Multiline keeps the platform default so return still inserts a newline.
        expect(renderField({ multiline: true }).field.props.returnKeyType).toBeUndefined();
    });

    it('takes over autoFocus so the first keyboard already carries the bar', () => {
        // Native autoFocus calls becomeFirstResponder from the input's own
        // didMoveToWindow — before the sibling bar has bound to it — so the
        // wrapper focuses from a mount effect instead.
        const ref = React.createRef<TextInput>();
        const { getByTestId } = render(<TextInput ref={ref} testID="field" autoFocus />);
        expect(getByTestId('field').props.autoFocus).toBeUndefined();
        // The forwarded ref still reaches the native instance, and that is what got focused.
        expect(ref.current).toBeTruthy();
        expect(ref.current!.focus).toHaveBeenCalledTimes(1);
    });

    it('leaves autoFocus native when no bar is attached', () => {
        const { field } = renderField({ autoFocus: true, doneAccessory: false });
        expect(field.props.autoFocus).toBe(true);
    });

    it('dismisses the keyboard from a press on Done', () => {
        const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
        const { getByLabelText } = renderField({ keyboardType: 'decimal-pad' });
        fireEvent.press(getByLabelText('Done'));
        expect(dismiss).toHaveBeenCalled();
        dismiss.mockRestore();
    });
});

describe('source contract', () => {
    const wrappers = new Set([
        path.join(ROOT, 'components/TextInput.tsx'),
        path.join(ROOT, 'components/BottomSheetTextInput.tsx'),
        path.join(ROOT, 'components/KeyboardDoneBar.tsx'),
    ]);
    const sources = [...sourceFiles(path.join(ROOT, 'app')), ...sourceFiles(path.join(ROOT, 'components'))]
        .filter((f) => !wrappers.has(f));

    it('no screen wires its own shared inputAccessoryViewID / KeyboardDoneBar any more', () => {
        const offenders = sources.filter((f) => {
            const src = fs.readFileSync(f, 'utf8');
            return /\binputAccessoryViewID=/.test(src) || /<KeyboardDoneBar\b/.test(src) || /<InputAccessoryView\b/.test(src);
        });
        expect(offenders.map((f) => path.relative(ROOT, f))).toEqual([]);
    });

    it('bottom sheets import BottomSheetTextInput from the app wrapper, not gorhom', () => {
        const offenders = sources.filter((f) => {
            const src = fs.readFileSync(f, 'utf8');
            return /import[^;]*\bBottomSheetTextInput\b[^;]*from '@gorhom\/bottom-sheet'/s.test(src);
        });
        expect(offenders.map((f) => path.relative(ROOT, f))).toEqual([]);
    });

    // Auth inputs must never carry an accessory of ours — see the header of
    // authScreensKeyboard.test.tsx for why. AuthField opts out internally; every
    // raw <TextInput> under app/(auth) has to do it explicitly.
    it('has every raw TextInput under app/(auth) opted out', () => {
        const authDir = path.join(ROOT, 'app', '(auth)');
        const offenders: string[] = [];
        for (const file of fs.readdirSync(authDir).filter((f) => f.endsWith('.tsx'))) {
            const source = fs.readFileSync(path.join(authDir, file), 'utf8');
            // Each chunk after a split is one JSX element's prop list (the
            // lookahead skips `useRef<TextInput>` type arguments).
            source.split(/<TextInput(?=\s)/).slice(1).forEach((element, index) => {
                const props = element.split('/>')[0];
                if (!/doneAccessory=\{false\}/.test(props)) offenders.push(`${file} (TextInput #${index + 1})`);
            });
        }
        expect(offenders).toEqual([]);
    });
});
