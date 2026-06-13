/**
 * Regression guard for the iOS keyboard-plane reset bug (sign-in screen, 2026-06-12).
 *
 * Root cause: Fabric's RCTTextInputComponentView.updateProps ended with an
 * UNCONDITIONAL [self setDefaultInputAccessoryView]. For inputs that set
 * `inputAccessoryViewID` (everything using <KeyboardDoneBar/>), that method calls
 * `reloadInputViews` on the focused field — and `mostRecentEventCount` is a prop
 * that updates on every keystroke, so every typed character reloaded the keyboard
 * and snapped it from the numeric "123" plane back to the alphabetic plane.
 *
 * The fix lives in patches/react-native+*.patch (applied by patch-package on
 * postinstall): the call is now gated on the four props the method actually reads.
 * This test fails if node_modules ever holds an unpatched react-native (e.g. a
 * reinstall without postinstall, or an RN upgrade that drops the patch).
 */
import * as fs from 'fs';
import * as path from 'path';

const NATIVE_FILE = path.join(
    __dirname,
    '..',
    'node_modules/react-native/React/Fabric/Mounting/ComponentViews/TextInput/RCTTextInputComponentView.mm',
);

describe('react-native TextInput keyboard-plane patch', () => {
    const source = fs.readFileSync(NATIVE_FILE, 'utf8');

    it('patch file exists for the installed react-native version', () => {
        const rnVersion: string = require('react-native/package.json').version;
        const patchPath = path.join(__dirname, '..', 'patches', `react-native+${rnVersion}.patch`);
        expect(fs.existsSync(patchPath)).toBe(true);
    });

    it('updateProps does not call setDefaultInputAccessoryView unconditionally', () => {
        // The buggy form: the super call directly followed by the unconditional call.
        const unconditional =
            /\[super updateProps:props oldProps:oldProps\];\s*\n\s*\[self setDefaultInputAccessoryView\];/;
        expect(source).not.toMatch(unconditional);
    });

    it('setDefaultInputAccessoryView is gated on the props it reads', () => {
        const guard = source.match(/if \((?:[^)]|\n)*?\) \{\s*\n\s*\[self setDefaultInputAccessoryView\];/);
        expect(guard).not.toBeNull();
        const condition = guard![0];
        for (const dependency of [
            'traits.keyboardType',
            'traits.returnKeyType',
            'inputAccessoryViewID',
            'inputAccessoryViewButtonLabel',
        ]) {
            expect(condition).toContain(dependency);
        }
    });
});
