// lib/keyboardSafeScroll.ts
//
// Window-space math for keeping a focused field above the keyboard.
// RN's automaticallyAdjustKeyboardInsets only adds room to scroll — it does
// not move the caret. The iOS "Done" accessory also sits above the keyboard
// and is often missing from insets, so callers pass extraGap to cover it.

export type MeasureInWindow = (
    callback: (x: number, y: number, width: number, height: number) => void,
) => void;

export function scrollDeltaToClearKeyboard(
    inputY: number,
    inputHeight: number,
    keyboardTop: number,
    extraGap: number,
): number {
    if (![inputY, inputHeight, keyboardTop, extraGap].every(Number.isFinite)) return 0;
    return Math.max(0, inputY + inputHeight - (keyboardTop - extraGap));
}

export function revealFocusedInput(opts: {
    measureInWindow?: MeasureInWindow;
    keyboardTop: number;
    extraGap: number;
    currentOffset: number;
    scrollTo: (y: number) => void;
}): void {
    const { measureInWindow, keyboardTop, extraGap, currentOffset, scrollTo } = opts;
    if (typeof measureInWindow !== 'function' || !Number.isFinite(keyboardTop)) return;
    measureInWindow((_x, y, _w, h) => {
        const delta = scrollDeltaToClearKeyboard(y, h, keyboardTop, extraGap);
        if (delta > 0) scrollTo(Math.max(0, currentOffset + delta));
    });
}
