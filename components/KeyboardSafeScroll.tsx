// components/KeyboardSafeScroll.tsx
//
// Screen-level scroll canvas that keeps the focused text field above the
// keyboard. Pair with components/TextInput — on focus it asks this scroller
// to reveal the caret.
//
// Why this exists: KeyboardAvoidingView padding and automaticallyAdjustKeyboardInsets
// only shrink the viewport. They do not scroll a mid-form field (sort code,
// IBAN, the last participant amount) out from under the keyboard, and they
// miss the iOS "Done" accessory bar that sits on top of it.

import React, {
    createContext,
    forwardRef,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput as RNTextInput,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewProps,
} from 'react-native';
import { revealFocusedInput, type MeasureInWindow } from '../lib/keyboardSafeScroll';

/** iOS Done bar (~45) plus a little air so the caret isn't flush with "Done". */
export const KEYBOARD_INPUT_GAP = Platform.OS === 'ios' ? 56 : 24;

export type KeyboardSafeNode = {
    measureInWindow?: MeasureInWindow;
};

export type KeyboardSafeScrollApi = {
    onInputFocus: (node: KeyboardSafeNode | null) => void;
};

export const KeyboardSafeScrollContext = createContext<KeyboardSafeScrollApi | null>(null);

export function useKeyboardSafeScroll(): KeyboardSafeScrollApi | null {
    return useContext(KeyboardSafeScrollContext);
}

type FocusedInput = KeyboardSafeNode & {
    measureInWindow?: MeasureInWindow;
};

function focusedInputFallback(): FocusedInput | null {
    const state = RNTextInput.State as { currentlyFocusedInput?: () => FocusedInput | null } | undefined;
    return state?.currentlyFocusedInput?.() ?? null;
}

export const KeyboardSafeScroll = forwardRef<ScrollView, ScrollViewProps>(function KeyboardSafeScroll(
    {
        children,
        contentContainerStyle,
        keyboardShouldPersistTaps = 'handled',
        keyboardDismissMode,
        automaticallyAdjustKeyboardInsets,
        onScroll,
        scrollEventThrottle,
        style,
        ...rest
    },
    ref,
) {
    const scrollRef = useRef<ScrollView>(null);
    const offsetRef = useRef(0);
    const keyboardTopRef = useRef<number | null>(null);
    const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [lift, setLift] = useState(0);

    const setScrollRef = useCallback((node: ScrollView | null) => {
        scrollRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
    }, [ref]);

    const reveal = useCallback((node?: KeyboardSafeNode | null) => {
        const input = node ?? focusedInputFallback();
        const scroll = scrollRef.current;
        const keyboardTop = keyboardTopRef.current ?? Keyboard.metrics?.()?.screenY ?? null;
        if (!input || !scroll || keyboardTop == null) return;
        const measure = input.measureInWindow;
        revealFocusedInput({
            measureInWindow: typeof measure === 'function' ? measure.bind(input) : undefined,
            keyboardTop,
            extraGap: KEYBOARD_INPUT_GAP,
            currentOffset: offsetRef.current,
            scrollTo: (y) => {
                offsetRef.current = y;
                scroll.scrollTo({ y, animated: true });
            },
        });
    }, []);

    const scheduleReveal = useCallback((node?: KeyboardSafeNode | null) => {
        if (revealTimer.current) clearTimeout(revealTimer.current);
        requestAnimationFrame(() => reveal(node));
        revealTimer.current = setTimeout(() => reveal(node), Platform.OS === 'ios' ? 280 : 120);
    }, [reveal]);

    const onInputFocus = useCallback((node: KeyboardSafeNode | null) => {
        scheduleReveal(node);
    }, [scheduleReveal]);

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const show = Keyboard.addListener(showEvent, (e) => {
            keyboardTopRef.current = e.endCoordinates.screenY;
            setLift(Math.max(0, e.endCoordinates.height) + KEYBOARD_INPUT_GAP);
            scheduleReveal();
        });
        const hide = Keyboard.addListener(hideEvent, () => {
            keyboardTopRef.current = null;
            if (revealTimer.current) clearTimeout(revealTimer.current);
            setLift(0);
        });
        return () => {
            show.remove();
            hide.remove();
            if (revealTimer.current) clearTimeout(revealTimer.current);
        };
    }, [scheduleReveal]);

    const api = useMemo<KeyboardSafeScrollApi>(() => ({ onInputFocus }), [onInputFocus]);

    const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offsetRef.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
    }, [onScroll]);

    return (
        <KeyboardSafeScrollContext.Provider value={api}>
            <KeyboardAvoidingView
                style={styles.avoider}
                behavior={Platform.OS === 'android' ? 'height' : undefined}
            >
                <ScrollView
                    ref={setScrollRef}
                    style={style}
                    contentContainerStyle={contentContainerStyle}
                    keyboardShouldPersistTaps={keyboardShouldPersistTaps}
                    keyboardDismissMode={keyboardDismissMode ?? (Platform.OS === 'ios' ? 'interactive' : 'on-drag')}
                    nestedScrollEnabled
                    automaticallyAdjustKeyboardInsets={automaticallyAdjustKeyboardInsets ?? false}
                    onScroll={handleScroll}
                    scrollEventThrottle={scrollEventThrottle ?? 16}
                    {...rest}
                    onContentSizeChange={(width, height) => {
                        rest.onContentSizeChange?.(width, height);
                        if (keyboardTopRef.current != null) scheduleReveal();
                    }}
                >
                    {children}
                    {lift > 0 ? <View style={{ height: lift }} pointerEvents="none" /> : null}
                </ScrollView>
            </KeyboardAvoidingView>
        </KeyboardSafeScrollContext.Provider>
    );
});

KeyboardSafeScroll.displayName = 'KeyboardSafeScroll';

const styles = StyleSheet.create({
    avoider: { flex: 1 },
});

export default KeyboardSafeScroll;
