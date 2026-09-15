import React, { useEffect, useId } from 'react';
import {
    InputAccessoryView,
    Keyboard,
    Platform,
    StyleSheet,
    TextInput as RNTextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';

function dismissKeyboard() {
    // Blur first: Keyboard.dismiss() alone often no-ops on Fabric when the
    // accessory lives in a different UIWindow from the focused field.
    const focused = (RNTextInput.State as { currentlyFocusedInput?: () => { blur?: () => void } | null } | undefined)
        ?.currentlyFocusedInput?.();
    focused?.blur?.();
    Keyboard.dismiss();
}

interface KeyboardDoneBarProps {
    /** The nativeID to link this accessory to a TextInput via inputAccessoryViewID */
    nativeID: string;
}

/**
 * A "Done" button bar that appears above the keyboard on iOS. On Android this
 * renders nothing (Android keyboards have their own dismiss mechanisms).
 *
 * You almost never need to render this yourself: `components/TextInput` and
 * `components/BottomSheetTextInput` mount one per input automatically (see
 * `useKeyboardDoneAccessory` below). It is exported for the rare input that
 * cannot go through those wrappers.
 *
 * ONE BAR PER INPUT — never share a nativeID between several inputs. On the New
 * Architecture (Fabric) an <InputAccessoryView> resolves its target once, in
 * didMoveToWindow, by walking the window for the FIRST text input carrying its
 * nativeID, and then holds that one input forever (see
 * RCTInputAccessoryComponentView.mm). A bar shared across a screen therefore
 * only ever works for one field; every other field with that ID gets nothing —
 * not even the native number-pad toolbar, which RN skips whenever an
 * inputAccessoryViewID is present.
 */
export function KeyboardDoneBar({ nativeID }: KeyboardDoneBarProps) {
    if (Platform.OS !== 'ios') return null;

    return (
        <InputAccessoryView nativeID={nativeID}>
            <View style={styles.bar}>
                <View style={styles.spacer} />
                {/* Native TouchableOpacity, not the app Pressable. The app
                    wrapper stores `pressed` in React state, and that re-render
                    mid-touch tears down the accessory's gesture on Fabric —
                    Done looks tappable but never fires, so people mash it. */}
                <TouchableOpacity
                    onPress={dismissKeyboard}
                    delayPressIn={0}
                    activeOpacity={0.6}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Done')}
                    accessibilityHint={translateUiString('Hides the keyboard')}
                    style={styles.button}
                >
                    <Text style={styles.buttonText}>Done</Text>
                </TouchableOpacity>
            </View>
        </InputAccessoryView>
    );
}

export interface KeyboardDoneAccessoryOptions {
    /** `false` opts the input out entirely (required under app/(auth)). */
    doneAccessory?: boolean;
    /** A caller-provided accessory always wins — we never override it. */
    inputAccessoryViewID?: string;
    /** Likewise for a caller-provided native toolbar label. */
    inputAccessoryViewButtonLabel?: string;
    autoFocus?: boolean;
}

export interface KeyboardDoneAccessoryResult {
    /** Spread onto the native TextInput AFTER the caller's props. */
    inputProps: {
        inputAccessoryViewID?: string;
        inputAccessoryViewButtonLabel?: string;
        autoFocus?: boolean;
    };
    /** Render as the input's next sibling. `null` when no bar is wanted. */
    accessory: React.ReactElement | null;
}

/**
 * Gives one text input its own iOS "Done" bar.
 *
 * Returns the props that link the input to the bar plus the bar element, which
 * MUST be rendered as the input's next sibling (input first, bar second): Fabric
 * inserts siblings in index order, so by the time the bar's didMoveToWindow runs
 * the input it is looking for is already in the window — whether the pair mounts
 * as part of a fresh subtree or is added to a parent that is already on screen.
 *
 * `autoFocus` is handled here rather than natively when a bar is attached:
 * native autoFocus calls becomeFirstResponder from the input's own
 * didMoveToWindow, i.e. BEFORE the sibling bar has bound itself, and UIKit reads
 * inputAccessoryView at that moment — so the first keyboard would come up
 * without the bar. Focusing from a mount effect instead runs after the whole
 * mounting transaction, once the bar is attached.
 */
export function useKeyboardDoneAccessory(
    options: KeyboardDoneAccessoryOptions,
    inputRef: React.RefObject<{ focus: () => void } | null>,
): KeyboardDoneAccessoryResult {
    const { doneAccessory, inputAccessoryViewID, inputAccessoryViewButtonLabel, autoFocus } = options;
    const reactId = useId();

    const ownsBar = Platform.OS === 'ios'
        && doneAccessory !== false
        && inputAccessoryViewID === undefined
        && inputAccessoryViewButtonLabel === undefined;

    useEffect(() => {
        if (ownsBar && autoFocus) inputRef.current?.focus();
        // Mount-only, mirroring native autoFocus semantics.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (!ownsBar) {
        return {
            inputProps: { inputAccessoryViewID, inputAccessoryViewButtonLabel, autoFocus },
            accessory: null,
        };
    }

    // useId yields ":r1:"-style tokens; prefix so the ID reads clearly in view debuggers.
    const nativeID = `keyboardDone${reactId}`;
    return {
        inputProps: { inputAccessoryViewID: nativeID, autoFocus: undefined },
        accessory: <KeyboardDoneBar nativeID={nativeID} />,
    };
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        backgroundColor: '#1A1A1A',
        borderTopWidth: 1,
        borderTopColor: '#333333',
        paddingHorizontal: 8,
        minHeight: 44,
    },
    spacer: {
        flex: 1,
    },
    button: {
        minHeight: 44,
        minWidth: 64,
        paddingHorizontal: 12,
        justifyContent: 'center',
        alignItems: 'flex-end',
    },
    buttonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
});
