// App-wide wrapper over @gorhom/bottom-sheet's BottomSheetTextInput.
//
// Gorhom's input bypasses components/TextInput (it needs its own focus/blur
// hooks to drive the sheet's keyboard handling), so it would otherwise miss the
// per-input iOS "Done" bar every other input in the app gets. This mirrors that
// contract — see components/TextInput.tsx and useKeyboardDoneAccessory in
// components/KeyboardDoneBar.tsx. Import this instead of the gorhom export.

import { BottomSheetTextInput as GorhomBottomSheetTextInput } from '@gorhom/bottom-sheet';
import React, { forwardRef, useCallback, useRef } from 'react';
import type { TextInput as RNTextInput } from 'react-native';
import { useKeyboardDoneAccessory } from './KeyboardDoneBar';
import { MAX_FONT_SCALE } from './fontScaleCap';

type GorhomProps = Omit<React.ComponentProps<typeof GorhomBottomSheetTextInput>, 'ref'>;

export type AppBottomSheetTextInputProps = GorhomProps & {
    /** Set false to suppress the iOS "Done" bar. */
    doneAccessory?: boolean;
};

export const BottomSheetTextInput = forwardRef<RNTextInput, AppBottomSheetTextInputProps>(
    ({
        doneAccessory,
        autoFocus,
        multiline,
        returnKeyType,
        inputAccessoryViewID,
        inputAccessoryViewButtonLabel,
        maxFontSizeMultiplier,
        ...props
    }, ref) => {
        const innerRef = useRef<RNTextInput | null>(null);
        // Gorhom types its ref as `TextInput | undefined`; normalise to RN's `| null`.
        const setRefs = useCallback((node: RNTextInput | null | undefined) => {
            const resolved = node ?? null;
            innerRef.current = resolved;
            if (typeof ref === 'function') ref(resolved);
            else if (ref) ref.current = resolved;
        }, [ref]);

        const { inputProps: accessoryProps, accessory } = useKeyboardDoneAccessory(
            { doneAccessory, inputAccessoryViewID, inputAccessoryViewButtonLabel, autoFocus },
            innerRef,
        );

        return (
            <>
                <GorhomBottomSheetTextInput
                    ref={setRefs}
                    multiline={multiline}
                    // The app-wide text-size cap (components/Text.tsx); a caller's own cap wins.
                    maxFontSizeMultiplier={maxFontSizeMultiplier ?? MAX_FONT_SCALE}
                    returnKeyType={returnKeyType ?? (multiline ? undefined : 'done')}
                    {...props}
                    {...accessoryProps}
                />
                {accessory}
            </>
        );
    },
);

BottomSheetTextInput.displayName = 'BottomSheetTextInput';

export default BottomSheetTextInput;
